from sqlalchemy import Column, Integer, String, Boolean, Text

from app.database import Base


class ProfessionalRole(Base):
    __tablename__ = "professional_roles"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    name = Column(
        String(100),
        unique=True,
        nullable=False
    )

    description = Column(
        Text,
        nullable=True
    )

    is_active = Column(
        Boolean,
        default=True
    )