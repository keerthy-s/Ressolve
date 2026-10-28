from sqlalchemy import Column, Integer, String, Text, ForeignKey, DateTime
from datetime import datetime

from app.database import Base


class Ticket(Base):
    __tablename__ = "tickets"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    employee_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False
    )

    support_staff_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=True
    )

    title = Column(
        String,
        nullable=False
    )

    description = Column(
        Text,
        nullable=False
    )

    category = Column(
        String,
        nullable=True
    )

    priority = Column(
        String,
        default="Medium"
    )

    status = Column(
        String,
        default="Open"
    )

    resolution = Column(
        Text,
        nullable=True
    )

    # =====================================================
    # SLA MANAGEMENT
    # =====================================================

    # When the ticket was created
    created_at = Column(
        DateTime,
        default=datetime.utcnow,
        nullable=False
    )

    # When Support Staff first responded to the ticket
    first_response_at = Column(
        DateTime,
        nullable=True
    )

    # Deadline for the first response
    response_deadline = Column(
        DateTime,
        nullable=True
    )

    # Deadline for resolving the ticket
    resolution_deadline = Column(
        DateTime,
        nullable=True
    )

    # When the ticket was resolved
    resolved_at = Column(
        DateTime,
        nullable=True
    )