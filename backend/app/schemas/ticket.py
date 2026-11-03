from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class TicketCreate(BaseModel):
    title: str
    description: str


class TicketResponse(BaseModel):
    id: int
    employee_id: int
    support_staff_id: Optional[int] = None

    title: str
    description: str

    category: Optional[str] = None
    priority: str
    status: str
    resolution: Optional[str] = None

    # =====================================================
    # SLA MANAGEMENT
    # =====================================================

    created_at: Optional[datetime] = None
    first_response_at: Optional[datetime] = None
    response_deadline: Optional[datetime] = None
    resolution_deadline: Optional[datetime] = None
    resolved_at: Optional[datetime] = None

    # =====================================================
    # SLA BREACH STATUS
    # =====================================================

    response_sla_breached: bool = False
    resolution_sla_breached: bool = False

    # =====================================================
    # AUTOMATIC ESCALATION
    # =====================================================

    escalation_level: int = 0
    is_escalated: bool = False
    escalated_at: Optional[datetime] = None

    # =====================================================
    # ARCHIVE MANAGEMENT
    # =====================================================

    is_archived: bool = False
    archived_at: Optional[datetime] = None
    archived_by: Optional[int] = None

    class Config:
        from_attributes = True
