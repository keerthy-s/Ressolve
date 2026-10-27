from datetime import datetime

from pydantic import BaseModel


class DirectMessageCreate(BaseModel):
    content: str


class DirectMessageResponse(BaseModel):
    id: int
    sender_id: int
    recipient_id: int
    content: str
    created_at: datetime

    class Config:
        from_attributes = True