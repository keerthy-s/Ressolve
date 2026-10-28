from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from datetime import datetime, timedelta

from app.database import SessionLocal
from app.models.ticket import Ticket
from app.models.user import User
from app.schemas.ticket import TicketCreate, TicketResponse
from app.utils.dependencies import get_current_user
from app.utils.notifications import create_notification


router = APIRouter(
    prefix="/tickets",
    tags=["Tickets"]
)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# =====================================================
# SLA CONFIGURATION
# =====================================================

SLA_RULES = {
    "Low": {
        "response_hours": 4,
        "resolution_hours": 48
    },
    "Medium": {
        "response_hours": 2,
        "resolution_hours": 24
    },
    "High": {
        "response_minutes": 30,
        "resolution_hours": 8
    },
    "Critical": {
        "response_minutes": 15,
        "resolution_hours": 4
    }
}


def calculate_sla_deadlines(priority: str, created_at: datetime):
    """
    Calculate response and resolution deadlines
    based on ticket priority.
    """

    rule = SLA_RULES.get(
        priority,
        SLA_RULES["Medium"]
    )

    if "response_minutes" in rule:
        response_deadline = (
            created_at
            + timedelta(
                minutes=rule["response_minutes"]
            )
        )
    else:
        response_deadline = (
            created_at
            + timedelta(
                hours=rule["response_hours"]
            )
        )

    resolution_deadline = (
        created_at
        + timedelta(
            hours=rule["resolution_hours"]
        )
    )

    return response_deadline, resolution_deadline


# =====================================================
# CREATE TICKET
# =====================================================

@router.post(
    "/",
    response_model=TicketResponse
)
def create_ticket(
    ticket_data: TicketCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if current_user.role != "Employee":
        raise HTTPException(
            status_code=403,
            detail="Only employees can create tickets"
        )

    # Find an active Support Staff member
    support_staff = (
        db.query(User)
        .filter(
            User.role == "Support Staff",
            User.is_active == True
        )
        .first()
    )

    # =================================================
    # SLA INITIALIZATION
    # =================================================

    created_at = datetime.utcnow()

    priority = "Medium"

    response_deadline, resolution_deadline = (
        calculate_sla_deadlines(
            priority,
            created_at
        )
    )

    # =================================================
    # CREATE TICKET
    # =================================================

    ticket = Ticket(
        employee_id=current_user.id,

        support_staff_id=(
            support_staff.id
            if support_staff
            else None
        ),

        title=ticket_data.title,
        description=ticket_data.description,

        priority=priority,
        status="Open",

        created_at=created_at,

        response_deadline=response_deadline,

        resolution_deadline=resolution_deadline
    )

    db.add(ticket)
    db.commit()
    db.refresh(ticket)

    # =================================================
    # NOTIFY ASSIGNED SUPPORT STAFF
    # =================================================

    if support_staff:
        create_notification(
            db=db,
            user_id=support_staff.id,
            title="New Support Ticket",
            message=(
                f"{current_user.name} created a new ticket: "
                f"{ticket.title}"
            ),
            notification_type="new_ticket"
        )

    return ticket


# =====================================================
# GET TICKETS
# =====================================================

@router.get(
    "/",
    response_model=list[TicketResponse]
)
def get_tickets(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Employee -> only their own tickets
    if current_user.role == "Employee":
        return (
            db.query(Ticket)
            .filter(
                Ticket.employee_id == current_user.id
            )
            .all()
        )

    # Support Staff -> only tickets assigned to them
    if current_user.role == "Support Staff":
        return (
            db.query(Ticket)
            .filter(
                Ticket.support_staff_id == current_user.id
            )
            .all()
        )

    # Manager/Admin -> all tickets
    if current_user.role in [
        "Manager",
        "Admin"
    ]:
        return db.query(Ticket).all()

    return []


# =====================================================
# HELPER: MANAGER / ADMIN
# =====================================================

def check_manager_or_admin(
    current_user: User
):
    if current_user.role not in [
        "Manager",
        "Admin"
    ]:
        raise HTTPException(
            status_code=403,
            detail="Manager or Admin access required"
        )


# =====================================================
# ASSIGN / REASSIGN TICKET
# Manager + Admin
# =====================================================

@router.put(
    "/{ticket_id}/assign",
    response_model=TicketResponse
)
def assign_ticket(
    ticket_id: int,
    support_staff_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    check_manager_or_admin(current_user)

    ticket = (
        db.query(Ticket)
        .filter(
            Ticket.id == ticket_id
        )
        .first()
    )

    if not ticket:
        raise HTTPException(
            status_code=404,
            detail="Ticket not found"
        )

    support_staff = (
        db.query(User)
        .filter(
            User.id == support_staff_id,
            User.role == "Support Staff",
            User.is_active == True
        )
        .first()
    )

    if not support_staff:
        raise HTTPException(
            status_code=404,
            detail="Active Support Staff member not found"
        )

    ticket.support_staff_id = support_staff.id

    db.commit()
    db.refresh(ticket)

    # Notify Support Staff
    create_notification(
        db=db,
        user_id=support_staff.id,
        title="Ticket Assigned",
        message=(
            f"Ticket #{ticket.id} has been assigned to you: "
            f"{ticket.title}"
        ),
        notification_type="ticket_assigned"
    )

    return ticket


# =====================================================
# UPDATE STATUS
# Admin + Manager + Assigned Support Staff
# =====================================================

@router.put(
    "/{ticket_id}/status",
    response_model=TicketResponse
)
def update_ticket_status(
    ticket_id: int,
    status: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    allowed_statuses = [
        "Open",
        "In Progress",
        "Resolved",
        "Closed"
    ]

    if status not in allowed_statuses:
        raise HTTPException(
            status_code=400,
            detail="Invalid ticket status"
        )

    ticket = (
        db.query(Ticket)
        .filter(
            Ticket.id == ticket_id
        )
        .first()
    )

    if not ticket:
        raise HTTPException(
            status_code=404,
            detail="Ticket not found"
        )

    # Admin can update any ticket
    if current_user.role == "Admin":
        pass

    # Manager can update any ticket
    elif current_user.role == "Manager":
        pass

    # Support Staff can update only assigned tickets
    elif (
        current_user.role == "Support Staff"
        and ticket.support_staff_id == current_user.id
    ):
        pass

    else:
        raise HTTPException(
            status_code=403,
            detail=(
                "You do not have permission "
                "to update this ticket"
            )
        )

    # =================================================
    # FIRST RESPONSE TRACKING
    # =================================================

    if (
        status in [
            "In Progress",
            "Resolved",
            "Closed"
        ]
        and ticket.first_response_at is None
    ):
        ticket.first_response_at = datetime.utcnow()

    # =================================================
    # RESOLUTION TRACKING
    # =================================================

    if (
        status in [
            "Resolved",
            "Closed"
        ]
        and ticket.resolved_at is None
    ):
        ticket.resolved_at = datetime.utcnow()

    ticket.status = status

    db.commit()
    db.refresh(ticket)

    # Notify Employee
    if ticket.employee_id != current_user.id:
        create_notification(
            db=db,
            user_id=ticket.employee_id,
            title="Ticket Status Updated",
            message=(
                f"Ticket #{ticket.id} status changed to "
                f"{ticket.status}"
            ),
            notification_type="ticket_status"
        )

    return ticket


# =====================================================
# UPDATE PRIORITY
# Admin + Manager
# =====================================================

@router.put(
    "/{ticket_id}/priority",
    response_model=TicketResponse
)
def update_ticket_priority(
    ticket_id: int,
    priority: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if current_user.role not in [
        "Admin",
        "Manager"
    ]:
        raise HTTPException(
            status_code=403,
            detail=(
                "Only Admin or Manager can "
                "change ticket priority"
            )
        )

    allowed_priorities = [
        "Low",
        "Medium",
        "High",
        "Critical"
    ]

    if priority not in allowed_priorities:
        raise HTTPException(
            status_code=400,
            detail="Invalid ticket priority"
        )

    ticket = (
        db.query(Ticket)
        .filter(
            Ticket.id == ticket_id
        )
        .first()
    )

    if not ticket:
        raise HTTPException(
            status_code=404,
            detail="Ticket not found"
        )

    ticket.priority = priority

    # =================================================
    # RECALCULATE SLA
    # =================================================

    base_time = ticket.created_at or datetime.utcnow()

    (
        ticket.response_deadline,
        ticket.resolution_deadline
    ) = calculate_sla_deadlines(
        priority,
        base_time
    )

    db.commit()
    db.refresh(ticket)

    # Notify Employee
    if ticket.employee_id != current_user.id:
        create_notification(
            db=db,
            user_id=ticket.employee_id,
            title="Ticket Priority Updated",
            message=(
                f"Ticket #{ticket.id} priority changed to "
                f"{ticket.priority}"
            ),
            notification_type="ticket_priority"
        )

    # Notify assigned Support Staff
    if (
        ticket.support_staff_id
        and ticket.support_staff_id != current_user.id
    ):
        create_notification(
            db=db,
            user_id=ticket.support_staff_id,
            title="Ticket Priority Updated",
            message=(
                f"Ticket #{ticket.id} priority changed to "
                f"{ticket.priority}"
            ),
            notification_type="ticket_priority"
        )

    return ticket