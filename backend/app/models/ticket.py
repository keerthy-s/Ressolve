from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    ForeignKey,
    DateTime,
    Boolean
)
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

    # SLA MANAGEMENT

    created_at = Column(
        DateTime,
        default=datetime.utcnow,
        nullable=False
    )

    first_response_at = Column(
        DateTime,
        nullable=True
    )

    response_deadline = Column(
        DateTime,
        nullable=True
    )

    resolution_deadline = Column(
        DateTime,
        nullable=True
    )

    resolved_at = Column(
        DateTime,
        nullable=True
    )

    # ARCHIVE MANAGEMENT

    is_archived = Column(
        Boolean,
        default=False,
        nullable=False
    )

    archived_at = Column(
        DateTime,
        nullable=True
    )

    archived_by = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=True
    )

    # SLA NOTIFICATION TRACKING

    response_warning_sent = Column(
        Boolean,
        default=False,
        nullable=False
    )

    response_breach_sent = Column(
        Boolean,
        default=False,
        nullable=False
    )

    resolution_warning_sent = Column(
        Boolean,
        default=False,
        nullable=False
    )

    resolution_breach_sent = Column(
        Boolean,
        default=False,
        nullable=False
    )

    # AUTOMATIC TICKET ESCALATION

    escalation_level = Column(
        Integer,
        default=0,
        nullable=False
    )

    is_escalated = Column(
        Boolean,
        default=False,
        nullable=False
    )

    escalated_at = Column(
        DateTime,
        nullable=True
    )

    # SLA BREACH DETECTION

    @property
    def response_sla_breached(self):

        if self.first_response_at is not None:
            return False

        if self.response_deadline is None:
            return False

        return datetime.utcnow() > self.response_deadline

    @property
    def resolution_sla_breached(self):

        if self.resolved_at is not None:
            return False

        if self.status in ["Resolved", "Closed"]:
            return False

        if self.resolution_deadline is None:
            return False

        return datetime.utcnow() > self.resolution_deadline
