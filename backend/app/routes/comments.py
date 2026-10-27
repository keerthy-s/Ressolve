import os
import uuid

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    UploadFile,
    File,
    Form
)
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models.comment import Comment
from app.models.ticket import Ticket
from app.models.user import User
from app.schemas.comment import CommentResponse
from app.utils.dependencies import get_current_user
from app.utils.notifications import create_notification


router = APIRouter(
    prefix="/tickets",
    tags=["Ticket Chat"]
)


UPLOAD_DIR = "uploads/chat"

os.makedirs(UPLOAD_DIR, exist_ok=True)


def get_db():
    db = SessionLocal()

    try:
        yield db
    finally:
        db.close()


# -------------------------------------------------
# CHECK TICKET CHAT ACCESS
# -------------------------------------------------

def check_ticket_access(
    ticket: Ticket,
    current_user: User
):
    # Employee -> only their own tickets
    if current_user.role == "Employee":
        if ticket.employee_id != current_user.id:
            raise HTTPException(
                status_code=403,
                detail="You can only access your own ticket"
            )

    # Support Staff -> only tickets assigned to them
    elif current_user.role == "Support Staff":
        if ticket.support_staff_id != current_user.id:
            raise HTTPException(
                status_code=403,
                detail="You can only access tickets assigned to you"
            )

    # Manager -> can access any ticket
    elif current_user.role == "Manager":
        pass

    # Admin -> can access any ticket
    elif current_user.role == "Admin":
        pass

    else:
        raise HTTPException(
            status_code=403,
            detail="You do not have permission to access this chat"
        )


# -------------------------------------------------
# GET MESSAGES
# -------------------------------------------------

@router.get(
    "/{ticket_id}/messages",
    response_model=list[CommentResponse]
)
def get_messages(
    ticket_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    ticket = db.query(Ticket).filter(
        Ticket.id == ticket_id
    ).first()

    if not ticket:
        raise HTTPException(
            status_code=404,
            detail="Ticket not found"
        )

    check_ticket_access(
        ticket,
        current_user
    )

    messages = (
        db.query(Comment)
        .filter(
            Comment.ticket_id == ticket_id
        )
        .order_by(Comment.id.asc())
        .all()
    )

    result = []

    for message in messages:
        sender = db.query(User).filter(
            User.id == message.user_id
        ).first()

        result.append(
            {
                "id": message.id,
                "ticket_id": message.ticket_id,
                "user_id": message.user_id,
                "sender_name": (
                    sender.name
                    if sender
                    else "Unknown User"
                ),
                "content": message.content,
                "attachment_url": message.attachment_url,
                "attachment_type": message.attachment_type
            }
        )

    return result


# -------------------------------------------------
# SEND MESSAGE
# -------------------------------------------------

@router.post(
    "/{ticket_id}/messages",
    response_model=CommentResponse
)
async def send_message(
    ticket_id: int,
    content: str = Form(""),
    attachment: UploadFile | None = File(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    ticket = db.query(Ticket).filter(
        Ticket.id == ticket_id
    ).first()

    if not ticket:
        raise HTTPException(
            status_code=404,
            detail="Ticket not found"
        )

    check_ticket_access(
        ticket,
        current_user
    )

    if not content.strip() and not attachment:
        raise HTTPException(
            status_code=400,
            detail="Message or attachment is required"
        )

    attachment_url = None
    attachment_type = None

    # -------------------------------------------------
    # HANDLE ATTACHMENT
    # -------------------------------------------------

    if attachment:
        content_type = attachment.content_type or ""

        if content_type.startswith("image/"):
            attachment_type = "image"

        elif content_type.startswith("video/"):
            attachment_type = "video"

        else:
            raise HTTPException(
                status_code=400,
                detail="Only image and video files are allowed"
            )

        extension = ""

        if attachment.filename and "." in attachment.filename:
            extension = os.path.splitext(
                attachment.filename
            )[1].lower()

        filename = (
            f"{uuid.uuid4().hex}"
            f"{extension}"
        )

        file_path = os.path.join(
            UPLOAD_DIR,
            filename
        )

        with open(file_path, "wb") as file:
            while True:
                chunk = await attachment.read(
                    1024 * 1024
                )

                if not chunk:
                    break

                file.write(chunk)

        attachment_url = (
            f"/uploads/chat/{filename}"
        )

    # -------------------------------------------------
    # CREATE MESSAGE
    # -------------------------------------------------

    message = Comment(
        ticket_id=ticket_id,
        user_id=current_user.id,
        content=content.strip() or None,
        attachment_url=attachment_url,
        attachment_type=attachment_type
    )

    db.add(message)
    db.commit()
    db.refresh(message)

    # -------------------------------------------------
    # NOTIFICATIONS
    # -------------------------------------------------

    recipient_ids = []

    # Employee -> Support Staff + Manager
    if current_user.id == ticket.employee_id:

        if ticket.support_staff_id:
            recipient_ids.append(
                ticket.support_staff_id
            )

        manager_ids = (
            db.query(User.id)
            .filter(
                User.role == "Manager",
                User.is_active == True
            )
            .all()
        )

        recipient_ids.extend(
            manager_id[0]
            for manager_id in manager_ids
        )

    # Support Staff -> Employee + Manager
    elif current_user.id == ticket.support_staff_id:

        if ticket.employee_id:
            recipient_ids.append(
                ticket.employee_id
            )

        manager_ids = (
            db.query(User.id)
            .filter(
                User.role == "Manager",
                User.is_active == True
            )
            .all()
        )

        recipient_ids.extend(
            manager_id[0]
            for manager_id in manager_ids
        )

    # Manager -> Employee + assigned Support Staff
    elif current_user.role == "Manager":

        if ticket.employee_id:
            recipient_ids.append(
                ticket.employee_id
            )

        if ticket.support_staff_id:
            recipient_ids.append(
                ticket.support_staff_id
            )

    # Admin -> Employee + assigned Support Staff
    elif current_user.role == "Admin":

        if ticket.employee_id:
            recipient_ids.append(
                ticket.employee_id
            )

        if ticket.support_staff_id:
            recipient_ids.append(
                ticket.support_staff_id
            )

    # Remove duplicates and current user
    recipient_ids = list(
        set(
            recipient_id
            for recipient_id in recipient_ids
            if recipient_id != current_user.id
        )
    )

    for recipient_id in recipient_ids:
        create_notification(
            db=db,
            user_id=recipient_id,
            title="New Ticket Message",
            message=(
                f"{current_user.name} sent a new message "
                f"in ticket: {ticket.title}"
            ),
            notification_type="chat_message"
        )

    return {
        "id": message.id,
        "ticket_id": message.ticket_id,
        "user_id": message.user_id,
        "sender_name": current_user.name,
        "content": message.content,
        "attachment_url": message.attachment_url,
        "attachment_type": message.attachment_type
    }