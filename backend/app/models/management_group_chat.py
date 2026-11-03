from sqlalchemy import (
    Column,
    Integer,
    Text,
    Boolean,
    DateTime,
    ForeignKey,
    String
)

from sqlalchemy.sql import func

from app.database import Base


# =====================================================
# MANAGEMENT GROUP CHAT MESSAGES
# =====================================================

class ManagementGroupMessage(Base):

    __tablename__ = "management_group_messages"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    sender_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False
    )

    content = Column(
        Text,
        nullable=False,
        default=""
    )

    # Ticket reference
    ticket_id = Column(
        Integer,
        ForeignKey("tickets.id"),
        nullable=True
    )

    # Image attachment
    attachment_url = Column(
        String(500),
        nullable=True
    )

    attachment_type = Column(
        String(20),
        nullable=True
    )

    attachment_name = Column(
        String(255),
        nullable=True
    )

    # Message editing
    is_edited = Column(
        Boolean,
        default=False,
        nullable=False
    )

    edited_at = Column(
        DateTime(timezone=True),
        nullable=True
    )

    # Message deletion and moderation
    is_deleted = Column(
        Boolean,
        default=False,
        nullable=False
    )

    deleted_at = Column(
        DateTime(timezone=True),
        nullable=True
    )

    deleted_by_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=True
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )


# =====================================================
# MANAGEMENT GROUP CHAT READ STATUS
# =====================================================

class ManagementGroupReadState(Base):

    __tablename__ = "management_group_read_states"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    user_id = Column(
        Integer,
        ForeignKey("users.id"),
        unique=True,
        nullable=False
    )

    last_read_message_id = Column(
        Integer,
        default=0,
        nullable=False
    )

    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False
    )