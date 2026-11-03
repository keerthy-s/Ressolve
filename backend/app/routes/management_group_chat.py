from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Body,
    File,
    Form,
    UploadFile,
)
from fastapi.encoders import jsonable_encoder
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.database import SessionLocal
from app.models.user import User
from app.models.ticket import Ticket
from app.models.management_group_chat import (
    ManagementGroupMessage,
    ManagementGroupReadState,
)
from app.utils.dependencies import get_current_user
from app.utils.notifications import create_notification
from app.services.management_chat_manager import management_chat_manager


router = APIRouter(
    prefix="/management-group-chat",
    tags=["Management Group Chat"],
)


# =====================================================
# IMAGE UPLOAD SETTINGS
# =====================================================

MAX_IMAGE_SIZE = 5 * 1024 * 1024  # 5 MB
ALLOWED_IMAGE_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}
UPLOAD_DIRECTORY = Path("uploads") / "management_group_chat"


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def check_management_access(current_user: User):
    allowed_roles = ["Admin", "Manager"]

    if current_user.role not in allowed_roles:
        raise HTTPException(
            status_code=403,
            detail="Only Admin and Manager can access Management Group Chat",
        )

    if not current_user.is_active:
        raise HTTPException(
            status_code=403,
            detail="Your account is inactive",
        )


def get_ticket_or_404(ticket_id: int | None, db: Session):
    if ticket_id is None:
        return None

    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")

    return ticket


def format_message(message: ManagementGroupMessage, db: Session):
    sender = (
        db.query(User)
        .filter(User.id == message.sender_id)
        .first()
    )

    ticket = None
    if message.ticket_id is not None:
        ticket = (
            db.query(Ticket)
            .filter(Ticket.id == message.ticket_id)
            .first()
        )

    return {
        "id": message.id,
        "sender_id": message.sender_id,
        "sender_name": sender.name if sender else "Unknown User",
        "sender_role": sender.role if sender else "Unknown",
        "content": "[Message deleted]" if message.is_deleted else (message.content or ""),
        "ticket_id": message.ticket_id,
        # Send the title with the ID so the UI can display a readable ticket card,
        # rather than exposing a raw URL.
        "ticket_title": ticket.title if ticket else None,
        "ticket_number": message.ticket_id,
        "attachment_url": (
            None if message.is_deleted else message.attachment_url
        ),
        "attachment_type": (
            None if message.is_deleted else message.attachment_type
        ),
        "attachment_name": (
            None if message.is_deleted else message.attachment_name
        ),
        "is_edited": message.is_edited,
        "edited_at": message.edited_at,
        "is_deleted": message.is_deleted,
        "deleted_at": message.deleted_at,
        "deleted_by_id": message.deleted_by_id,
        "created_at": message.created_at,
    }


def notify_management_members(db: Session, current_user: User):
    recipients = (
        db.query(User)
        .filter(
            User.role.in_(["Admin", "Manager"]),
            User.is_active == True,
            User.id != current_user.id,
        )
        .all()
    )

    for recipient in recipients:
        create_notification(
            db=db,
            user_id=recipient.id,
            title="New Management Group Message",
            message=f"{current_user.name} sent a message in Management Group Chat",
            notification_type="management_group_message",
        )


def validate_image_signature(content_type: str, data: bytes) -> bool:
    """Check the file signature as well as the browser-provided MIME type."""
    if content_type == "image/jpeg":
        return data.startswith(b"\xff\xd8\xff")

    if content_type == "image/png":
        return data.startswith(b"\x89PNG\r\n\x1a\n")

    if content_type == "image/webp":
        return (
            len(data) >= 12
            and data.startswith(b"RIFF")
            and data[8:12] == b"WEBP"
        )

    return False


async def save_image_upload(attachment: UploadFile) -> tuple[str, str, str]:
    content_type = (attachment.content_type or "").lower().strip()

    if content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Only JPG, JPEG, PNG and WEBP images are allowed",
        )

    data = await attachment.read(MAX_IMAGE_SIZE + 1)

    if not data:
        raise HTTPException(status_code=400, detail="Uploaded image is empty")

    if len(data) > MAX_IMAGE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="Image size must not exceed 5 MB",
        )

    if not validate_image_signature(content_type, data):
        raise HTTPException(
            status_code=400,
            detail="The uploaded file does not match its image type",
        )

    extension = ALLOWED_IMAGE_TYPES[content_type]
    stored_name = f"{uuid4().hex}{extension}"

    try:
        UPLOAD_DIRECTORY.mkdir(parents=True, exist_ok=True)
        (UPLOAD_DIRECTORY / stored_name).write_bytes(data)
    except OSError as exc:
        raise HTTPException(
            status_code=500,
            detail="Unable to save the uploaded image",
        ) from exc

    original_name = (attachment.filename or f"image{extension}")
    original_name = original_name.replace("\\", "/").split("/")[-1]
    original_name = "".join(ch for ch in original_name if ch.isprintable())[:255]

    image_url = f"/uploads/management_group_chat/{stored_name}"
    return image_url, content_type, original_name or f"image{extension}"


async def broadcast_new_message(message_response: dict):
    await management_chat_manager.broadcast({
        "type": "new_message",
        "message": jsonable_encoder(message_response),
    })


# =====================================================
# GET GROUP CHAT MEMBERS
# =====================================================

@router.get("/members")
def get_management_members(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    check_management_access(current_user)

    members = (
        db.query(User)
        .filter(
            User.role.in_(["Admin", "Manager"]),
            User.is_active == True,
        )
        .order_by(User.name.asc())
        .all()
    )

    return [
        {"id": member.id, "name": member.name, "role": member.role}
        for member in members
    ]


# =====================================================
# GET GROUP CHAT MESSAGE HISTORY
# =====================================================

@router.get("/messages")
def get_group_messages(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    check_management_access(current_user)

    messages = (
        db.query(ManagementGroupMessage)
        .order_by(ManagementGroupMessage.created_at.desc())
        .limit(100)
        .all()
    )
    messages.reverse()

    return [format_message(message, db) for message in messages]


# =====================================================
# SEND TEXT MESSAGE OR TICKET REFERENCE
# =====================================================

@router.post("/messages")
async def send_group_message(
    message_data: dict = Body(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    check_management_access(current_user)

    content = message_data.get("content", "")
    if not isinstance(content, str):
        raise HTTPException(status_code=400, detail="Message content must be text")

    content = content.strip()
    if len(content) > 10000:
        raise HTTPException(status_code=400, detail="Message is too long")

    ticket_id = message_data.get("ticket_id")
    if ticket_id is not None:
        try:
            ticket_id = int(ticket_id)
        except (TypeError, ValueError):
            raise HTTPException(status_code=400, detail="Invalid ticket ID")

    ticket = get_ticket_or_404(ticket_id, db)

    if not content and ticket is None:
        raise HTTPException(
            status_code=400,
            detail="Enter a message or attach a ticket reference",
        )

    message = ManagementGroupMessage(
        sender_id=current_user.id,
        content=content,
        ticket_id=ticket.id if ticket else None,
    )

    db.add(message)
    db.commit()
    db.refresh(message)

    message_response = format_message(message, db)
    await broadcast_new_message(message_response)
    notify_management_members(db, current_user)

    return message_response


# =====================================================
# SEND IMAGE WITH OPTIONAL TEXT AND TICKET REFERENCE
# =====================================================

@router.post("/messages/attachment")
async def send_group_message_with_attachment(
    attachment: UploadFile = File(...),
    content: str = Form(""),
    ticket_id: int | None = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    check_management_access(current_user)

    content = (content or "").strip()
    if len(content) > 10000:
        raise HTTPException(status_code=400, detail="Message is too long")

    ticket = get_ticket_or_404(ticket_id, db)
    attachment_url, attachment_type, attachment_name = await save_image_upload(attachment)

    message = ManagementGroupMessage(
        sender_id=current_user.id,
        content=content,
        ticket_id=ticket.id if ticket else None,
        attachment_url=attachment_url,
        attachment_type=attachment_type,
        attachment_name=attachment_name,
    )

    try:
        db.add(message)
        db.commit()
        db.refresh(message)
    except Exception:
        db.rollback()
        # Avoid leaving an orphaned file if the database insert fails.
        try:
            (UPLOAD_DIRECTORY / Path(attachment_url).name).unlink(missing_ok=True)
        except OSError:
            pass
        raise

    message_response = format_message(message, db)
    await broadcast_new_message(message_response)
    notify_management_members(db, current_user)

    return message_response


# =====================================================
# EDIT OWN GROUP MESSAGE
# =====================================================

@router.put("/messages/{message_id}")
async def edit_group_message(
    message_id: int,
    message_data: dict = Body(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    check_management_access(current_user)

    message = (
        db.query(ManagementGroupMessage)
        .filter(ManagementGroupMessage.id == message_id)
        .first()
    )
    if not message:
        raise HTTPException(status_code=404, detail="Message not found")

    if message.sender_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only edit your own messages")

    if message.is_deleted:
        raise HTTPException(status_code=400, detail="Deleted messages cannot be edited")

    content = message_data.get("content", "")
    if not isinstance(content, str) or not content.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty")

    content = content.strip()
    if len(content) > 10000:
        raise HTTPException(status_code=400, detail="Message is too long")

    message.content = content
    message.is_edited = True
    message.edited_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(message)

    message_response = format_message(message, db)
    await management_chat_manager.broadcast({
        "type": "message_updated",
        "message": jsonable_encoder(message_response),
    })

    return message_response


# =====================================================
# DELETE OWN GROUP MESSAGE
# =====================================================

@router.delete("/messages/{message_id}")
async def delete_own_group_message(
    message_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    check_management_access(current_user)

    message = (
        db.query(ManagementGroupMessage)
        .filter(ManagementGroupMessage.id == message_id)
        .first()
    )
    if not message:
        raise HTTPException(status_code=404, detail="Message not found")

    if message.sender_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only delete your own messages")

    if message.is_deleted:
        return {"message": "Message is already deleted"}

    message.is_deleted = True
    message.deleted_at = datetime.now(timezone.utc)
    message.deleted_by_id = current_user.id

    db.commit()

    await management_chat_manager.broadcast({
        "type": "message_deleted",
        "message_id": message_id,
        "deleted_by_id": current_user.id,
    })

    return {"message": "Message deleted successfully", "message_id": message_id}


# =====================================================
# ADMIN MODERATION
# =====================================================

@router.delete("/messages/{message_id}/moderate")
async def admin_delete_group_message(
    message_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    check_management_access(current_user)

    if current_user.role != "Admin":
        raise HTTPException(
            status_code=403,
            detail="Only Admin can moderate other users' messages",
        )

    message = (
        db.query(ManagementGroupMessage)
        .filter(ManagementGroupMessage.id == message_id)
        .first()
    )
    if not message:
        raise HTTPException(status_code=404, detail="Message not found")

    if message.is_deleted:
        return {"message": "Message is already deleted"}

    message.is_deleted = True
    message.deleted_at = datetime.now(timezone.utc)
    message.deleted_by_id = current_user.id

    db.commit()

    await management_chat_manager.broadcast({
        "type": "message_deleted",
        "message_id": message_id,
        "deleted_by_id": current_user.id,
    })

    return {"message": "Message deleted by Admin moderation", "message_id": message_id}


# =====================================================
# GET UNREAD MESSAGE COUNT
# =====================================================

@router.get("/unread-count")
def get_unread_count(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    check_management_access(current_user)

    read_state = (
        db.query(ManagementGroupReadState)
        .filter(ManagementGroupReadState.user_id == current_user.id)
        .first()
    )
    last_read_id = read_state.last_read_message_id if read_state else 0

    unread_count = (
        db.query(func.count(ManagementGroupMessage.id))
        .filter(
            ManagementGroupMessage.id > last_read_id,
            ManagementGroupMessage.sender_id != current_user.id,
            ManagementGroupMessage.is_deleted == False,
        )
        .scalar()
    )

    return {"unread_count": unread_count}


# =====================================================
# MARK GROUP MESSAGES AS READ
# =====================================================

@router.post("/read")
def mark_group_messages_read(
    read_data: dict = Body(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    check_management_access(current_user)

    try:
        last_read_id = int(read_data.get("last_read_message_id", 0))
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail="Invalid message ID")

    if last_read_id < 0:
        raise HTTPException(status_code=400, detail="Invalid message ID")

    if last_read_id > 0:
        message = (
            db.query(ManagementGroupMessage)
            .filter(ManagementGroupMessage.id == last_read_id)
            .first()
        )
        if not message:
            raise HTTPException(status_code=404, detail="Message not found")

    read_state = (
        db.query(ManagementGroupReadState)
        .filter(ManagementGroupReadState.user_id == current_user.id)
        .first()
    )

    if read_state:
        read_state.last_read_message_id = max(
            read_state.last_read_message_id,
            last_read_id,
        )
        read_state.updated_at = datetime.now(timezone.utc)
    else:
        read_state = ManagementGroupReadState(
            user_id=current_user.id,
            last_read_message_id=last_read_id,
        )
        db.add(read_state)

    db.commit()

    return {
        "message": "Messages marked as read",
        "last_read_message_id": read_state.last_read_message_id,
    }
