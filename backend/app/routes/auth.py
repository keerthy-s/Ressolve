from fastapi import APIRouter, Depends, HTTPException, Form
from sqlalchemy.orm import Session
from sqlalchemy import or_

from app.database import SessionLocal
from app.models.user import User
from app.models.professional_role import ProfessionalRole
from app.schemas.user import UserCreate, UserResponse
from app.auth.password import hash_password, verify_password
from app.auth.jwt import create_access_token
from app.utils.audit import create_audit_log


router = APIRouter(
    prefix="/auth",
    tags=["Authentication"]
)


def get_db():
    db = SessionLocal()

    try:
        yield db
    finally:
        db.close()


# =====================================================
# REGISTER USER
# =====================================================

@router.post(
    "/register",
    response_model=UserResponse
)
def register(
    user_data: UserCreate,
    db: Session = Depends(get_db)
):
    existing_user = db.query(User).filter(
        (User.username == user_data.username) |
        (User.email == user_data.email)
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=400,
            detail="Username or email already exists"
        )

    if user_data.role == "Admin":
        raise HTTPException(
            status_code=403,
            detail="Admin accounts cannot be created through public registration"
        )

    if user_data.professional_role_id is not None:

        professional_role = (
            db.query(ProfessionalRole)
            .filter(
                ProfessionalRole.id == user_data.professional_role_id,
                ProfessionalRole.is_active == True
            )
            .first()
        )

        if not professional_role:
            raise HTTPException(
                status_code=400,
                detail="Invalid professional role"
            )

    user = User(
        name=user_data.name,
        username=user_data.username,
        email=user_data.email,
        password_hash=hash_password(user_data.password),
        role=user_data.role,
        professional_role_id=user_data.professional_role_id
    )

    db.add(user)
    db.commit()
    db.refresh(user)

    create_audit_log(
        db=db,
        user_id=user.id,
        action="USER_REGISTERED",
        details=(
            f"User '{user.username}' registered "
            f"with role '{user.role}'"
        )
    )

    return user


# =====================================================
# LOGIN USING USERNAME OR EMAIL
# =====================================================

@router.post("/login")
def login(
    username: str = Form(...),
    password: str = Form(...),
    db: Session = Depends(get_db)
):
    login_identifier = username.strip()

    user = (
        db.query(User)
        .filter(
            or_(
                User.username == login_identifier,
                User.email == login_identifier
            )
        )
        .first()
    )

    if not user or not verify_password(
        password,
        user.password_hash
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid username/email or password"
        )

    if not user.is_active:
        raise HTTPException(
            status_code=403,
            detail="User account is inactive"
        )

    professional_role = None

    if user.professional_role_id is not None:
        professional_role = (
            db.query(ProfessionalRole)
            .filter(
                ProfessionalRole.id == user.professional_role_id
            )
            .first()
        )

    token = create_access_token({
        "sub": str(user.id),
        "role": user.role
    })

    create_audit_log(
        db=db,
        user_id=user.id,
        action="USER_LOGIN",
        details=f"User '{user.username}' logged in"
    )

    return {
        "access_token": token,
        "token_type": "bearer",
        "role": user.role,
        "user_id": user.id,
        "username": user.username,
        "name": user.name,
        "professional_role_id": user.professional_role_id,
        "professional_role": (
            professional_role.name
            if professional_role
            else None
        )
    }