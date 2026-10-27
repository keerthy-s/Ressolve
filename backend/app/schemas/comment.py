from pydantic import BaseModel


class CommentCreate(BaseModel):
    content: str | None = None


class CommentResponse(BaseModel):
    id: int
    ticket_id: int
    user_id: int
    sender_name: str
    content: str | None = None
    attachment_url: str | None = None
    attachment_type: str | None = None

    class Config:
        from_attributes = True