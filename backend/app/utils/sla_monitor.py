import asyncio
import logging

from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models.ticket import Ticket
from app.models.user import User
from app.models.notification import Notification


logger = logging.getLogger(__name__)


# =====================================================
# SLA NOTIFICATION CONFIGURATION
# =====================================================

CHECK_INTERVAL = 60

RESPONSE_WARNING_TIME = timedelta(minutes=30)

RESOLUTION_WARNING_TIME = timedelta(hours=1)


# =====================================================
# NOTIFICATION HELPER
# =====================================================

def add_sla_notification(
    db: Session,
    user_id: int,
    ticket: Ticket,
    title: str,
    message: str,
    notification_type: str
):

    notification = Notification(
        user_id=user_id,
        title=title,
        message=message,
        notification_type=notification_type,
        is_read=False
    )

    db.add(notification)


# =====================================================
# GET MANAGERS AND ADMINS
# =====================================================

def get_managers_and_admins(db: Session):

    return (
        db.query(User)
        .filter(
            User.role.in_(["Manager", "Admin"]),
            User.is_active == True
        )
        .all()
    )


# =====================================================
# GET MANAGERS ONLY
# =====================================================

def get_managers(db: Session):

    return (
        db.query(User)
        .filter(
            User.role == "Manager",
            User.is_active == True
        )
        .all()
    )


# =====================================================
# NOTIFY SUPPORT STAFF
# =====================================================

def notify_support_staff(
    db: Session,
    ticket: Ticket,
    title: str,
    message: str,
    notification_type: str
):

    if not ticket.support_staff_id:
        return

    staff = (
        db.query(User)
        .filter(
            User.id == ticket.support_staff_id,
            User.role == "Support Staff",
            User.is_active == True
        )
        .first()
    )

    if staff:

        add_sla_notification(
            db=db,
            user_id=staff.id,
            ticket=ticket,
            title=title,
            message=message,
            notification_type=notification_type
        )


# =====================================================
# NOTIFY MANAGERS AND ADMINS
# =====================================================

def notify_management(
    db: Session,
    ticket: Ticket,
    title: str,
    message: str,
    notification_type: str
):

    managers_and_admins = get_managers_and_admins(db)

    for user in managers_and_admins:

        add_sla_notification(
            db=db,
            user_id=user.id,
            ticket=ticket,
            title=title,
            message=message,
            notification_type=notification_type
        )


# =====================================================
# AUTOMATIC ESCALATION HELPERS
# =====================================================

def escalate_ticket(
    db: Session,
    ticket: Ticket,
    target_level: int,
    title: str,
    message: str,
    notification_type: str,
    notify_admins: bool = False
):
    """
    Escalate a ticket without changing its assigned Support Staff.

    Level 1: Response SLA breach -> notify active Managers.
    Level 2: Resolution SLA breach -> notify active Managers and Admins.

    The escalation level only moves upward. escalated_at records
    the first time the ticket was escalated.
    """

    if ticket.escalation_level >= target_level:
        return

    ticket.escalation_level = target_level
    ticket.is_escalated = True

    if ticket.escalated_at is None:
        ticket.escalated_at = datetime.utcnow()

    recipients = (
        get_managers_and_admins(db)
        if notify_admins
        else get_managers(db)
    )

    for recipient in recipients:

        add_sla_notification(
            db=db,
            user_id=recipient.id,
            ticket=ticket,
            title=title,
            message=message,
            notification_type=notification_type
        )

    logger.warning(
        "Ticket #%s automatically escalated to level %s.",
        ticket.id,
        target_level
    )


# =====================================================
# TICKET COMPLETION GUARD
# =====================================================

def is_ticket_finished(ticket: Ticket) -> bool:
    """
    A resolved or closed ticket must no longer receive SLA warnings,
    breach notifications, or automatic escalation.
    """
    return (
        ticket.resolved_at is not None
        or ticket.status in ["Resolved", "Closed"]
    )


# =====================================================
# CHECK RESPONSE SLA
# =====================================================

def check_response_sla(
    db: Session,
    ticket: Ticket,
    current_time: datetime
):

    # Stop all SLA processing once the ticket is resolved or closed.
    if is_ticket_finished(ticket):
        return

    if ticket.first_response_at is not None:
        return

    if ticket.response_deadline is None:
        return

    remaining_time = (
        ticket.response_deadline - current_time
    )

    # RESPONSE DEADLINE APPROACHING

    if (
        timedelta(0) < remaining_time <= RESPONSE_WARNING_TIME
        and not ticket.response_warning_sent
    ):

        notify_support_staff(
            db=db,
            ticket=ticket,
            title="Response SLA Reminder",
            message=(
                f"Ticket #{ticket.id}: "
                f"The first response deadline is approaching. "
                f"Please respond as soon as possible."
            ),
            notification_type="sla_response_warning"
        )

        ticket.response_warning_sent = True

    # RESPONSE SLA BREACHED

    if (
        remaining_time <= timedelta(0)
        and not ticket.response_breach_sent
    ):

        message = (
            f"Ticket #{ticket.id}: "
            f"The first response SLA has been breached."
        )

        # Preserve the existing SLA breach notifications.
        notify_support_staff(
            db=db,
            ticket=ticket,
            title="Response SLA Breached",
            message=message,
            notification_type="sla_response_breach"
        )

        notify_management(
            db=db,
            ticket=ticket,
            title="Response SLA Breached",
            message=message,
            notification_type="sla_response_breach"
        )

        # New escalation: Level 1, notify Managers only.
        escalate_ticket(
            db=db,
            ticket=ticket,
            target_level=1,
            title="Ticket Escalated - Level 1",
            message=(
                f"Ticket #{ticket.id} has been escalated to Level 1 "
                f"because its first response SLA was breached. "
                f"The ticket remains assigned to its current Support Staff."
            ),
            notification_type="ticket_escalated_level_1",
            notify_admins=False
        )

        ticket.response_breach_sent = True


# =====================================================
# CHECK RESOLUTION SLA
# =====================================================

def check_resolution_sla(
    db: Session,
    ticket: Ticket,
    current_time: datetime
):

    # Stop all SLA processing once the ticket is resolved or closed.
    if is_ticket_finished(ticket):
        return

    if ticket.resolution_deadline is None:
        return

    remaining_time = (
        ticket.resolution_deadline - current_time
    )

    # RESOLUTION DEADLINE APPROACHING

    if (
        timedelta(0) < remaining_time <= RESOLUTION_WARNING_TIME
        and not ticket.resolution_warning_sent
    ):

        notify_support_staff(
            db=db,
            ticket=ticket,
            title="Resolution SLA Reminder",
            message=(
                f"Ticket #{ticket.id}: "
                f"The resolution deadline is approaching. "
                f"Please resolve the ticket before the deadline."
            ),
            notification_type="sla_resolution_warning"
        )

        ticket.resolution_warning_sent = True

    # RESOLUTION SLA BREACHED

    if (
        remaining_time <= timedelta(0)
        and not ticket.resolution_breach_sent
    ):

        message = (
            f"Ticket #{ticket.id}: "
            f"The resolution SLA has been breached."
        )

        # Preserve the existing SLA breach notifications.
        notify_support_staff(
            db=db,
            ticket=ticket,
            title="Resolution SLA Breached",
            message=message,
            notification_type="sla_resolution_breach"
        )

        notify_management(
            db=db,
            ticket=ticket,
            title="Resolution SLA Breached",
            message=message,
            notification_type="sla_resolution_breach"
        )

        # New escalation: Level 2, notify Managers and Admins.
        # This can advance a ticket that was already at Level 1.
        escalate_ticket(
            db=db,
            ticket=ticket,
            target_level=2,
            title="Ticket Escalated - Level 2",
            message=(
                f"Ticket #{ticket.id} has been escalated to Level 2 "
                f"because its resolution SLA was breached. "
                f"The ticket remains assigned to its current Support Staff."
            ),
            notification_type="ticket_escalated_level_2",
            notify_admins=True
        )

        ticket.resolution_breach_sent = True


# =====================================================
# CHECK ALL ACTIVE TICKETS
# =====================================================

def check_all_sla_tickets():

    db = SessionLocal()

    try:

        current_time = datetime.utcnow()

        tickets = (
            db.query(Ticket)
            .filter(
                Ticket.is_archived == False,
                Ticket.status.notin_(["Resolved", "Closed"]),
                Ticket.resolved_at.is_(None)
            )
            .all()
        )

        for ticket in tickets:

            check_response_sla(
                db,
                ticket,
                current_time
            )

            check_resolution_sla(
                db,
                ticket,
                current_time
            )

        db.commit()

        logger.info(
            "SLA and escalation check completed. "
            "Checked %s active tickets.",
            len(tickets)
        )

    except Exception:

        db.rollback()

        logger.exception(
            "Error occurred during automatic SLA and escalation checking."
        )

    finally:

        db.close()


# =====================================================
# AUTOMATIC BACKGROUND MONITOR
# =====================================================

async def sla_monitor():

    logger.info("Automatic SLA and escalation monitor started.")

    while True:

        try:

            await asyncio.to_thread(
                check_all_sla_tickets
            )

        except Exception:

            logger.exception(
                "Unexpected SLA and escalation monitor error."
            )

        await asyncio.sleep(CHECK_INTERVAL)
