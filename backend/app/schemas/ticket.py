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

    class Config:
        from_attributes = True