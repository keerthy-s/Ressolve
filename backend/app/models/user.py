from sqlalchemy import Column, Integer, String, Boolean, ForeignKey
from app.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)

    name = Column(String, nullable=False)

    username = Column(
        String,
        unique=True,
        nullable=False,
        index=True
    )

    email = Column(
        String,
        unique=True,
        nullable=False,
        index=True
    )

    password_hash = Column(
        String,
        nullable=False
    )

    # System Role
    # Controls what the user can do in Ressolve
    role = Column(
        String,
        nullable=False
    )

    # Professional Role
    # Describes the user's professional position
    # and does not control permissions
    professional_role_id = Column(
        Integer,
        ForeignKey("professional_roles.id"),
        nullable=True
    )

    is_active = Column(
        Boolean,
        default=True
    )