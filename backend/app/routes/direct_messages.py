from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_

from app.database import SessionLocal
from app.models.user import User
from app.models.direct_message import DirectMessage
from app.schemas.direct_message import (
    DirectMessageCreate,
    DirectMessageResponse
)
from app.utils.dependencies import get_current_user
from app.utils.notifications import create_notification


router = APIRouter(
    prefix="/direct-messages",
    tags=["Direct Messages"]
)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def check_chat_access(
    current_user: User,
    other_user: User
):
    allowed_roles = ["Manager", "Support Staff"]

    if current_user.role not in allowed_roles:
        raise HTTPException(
            status_code=403,
            detail="Only Manager and Support Staff can use team chat"
        )

    if other_user.role not in allowed_roles:
        raise HTTPException(
            status_code=403,
            detail="You can only chat with Manager or Support Staff"
        )

    if current_user.id == other_user.id:
        raise HTTPException(
            status_code=400,
            detail="You cannot chat with yourself"
        )


@router.get(
    "/{user_id}",
    response_model=list[DirectMessageResponse]
)
def get_direct_messages(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    other_user = (
        db.query(User)
        .filter(User.id == user_id)
        .first()
    )

    if not other_user:
        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    check_chat_access(current_user, other_user)

    messages = (
        db.query(DirectMessage)
        .filter(
            or_(
                and_(
                    DirectMessage.sender_id == current_user.id,
                    DirectMessage.recipient_id == other_user.id
                ),
                and_(
                    DirectMessage.sender_id == other_user.id,
                    DirectMessage.recipient_id == current_user.id
                )
            )
        )
        .order_by(DirectMessage.created_at.asc())
        .all()
    )

    return messages


@router.post(
    "/{user_id}",
    response_model=DirectMessageResponse
)
def send_direct_message(
    user_id: int,
    message_data: DirectMessageCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    other_user = (
        db.query(User)
        .filter(
            User.id == user_id,
            User.is_active == True
        )
        .first()
    )

    if not other_user:
        raise HTTPException(
            status_code=404,
            detail="Active user not found"
        )

    check_chat_access(current_user, other_user)

    content = message_data.content.strip()

    if not content:
        raise HTTPException(
            status_code=400,
            detail="Message cannot be empty"
        )

    message = DirectMessage(
        sender_id=current_user.id,
        recipient_id=other_user.id,
        content=content
    )

    db.add(message)
    db.commit()
    db.refresh(message)

    create_notification(
        db=db,
        user_id=other_user.id,
        title="New Team Message",
        message=f"New message from {current_user.name}",
        notification_type="direct_message"
    )

    return message