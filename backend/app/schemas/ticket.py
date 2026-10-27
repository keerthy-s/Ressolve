from pydantic import BaseModel
from typing import Optional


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

    class Config:
        from_attributes = True