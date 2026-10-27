from sqlalchemy import Column, Integer, Text, ForeignKey, String
from app.database import Base


class Comment(Base):
    __tablename__ = "comments"

    id = Column(Integer, primary_key=True, index=True)

    ticket_id = Column(
        Integer,
        ForeignKey("tickets.id"),
        nullable=False
    )

    user_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False
    )

    content = Column(
        Text,
        nullable=True
    )

    attachment_url = Column(
        String(500),
        nullable=True
    )

    attachment_type = Column(
        String(20),
        nullable=True
    )