from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field

from app.database import SessionLocal
from app.models.user import User
from app.models.professional_role import ProfessionalRole

from app.schemas.user import UserResponse, UserCreate

from app.auth.password import hash_password, verify_password

from app.utils.dependencies import get_current_user
from app.utils.audit import create_audit_log


router = APIRouter(
    prefix="/users",
    tags=["Users"]
)


# =====================================================
# REQUEST SCHEMAS
# =====================================================

class ChangePasswordRequest(BaseModel):

    current_password: str

    new_password: str = Field(
        min_length=8,
        max_length=128
    )

    confirm_password: str


# =====================================================
# DATABASE CONNECTION
# =====================================================

def get_db():

    db = SessionLocal()

    try:
        yield db

    finally:
        db.close()


# =====================================================
# ADMIN CHECK
# =====================================================

def check_admin(current_user: User):

    if current_user.role != "Admin":

        raise HTTPException(
            status_code=403,
            detail="Admin access required"
        )


# =====================================================
# PROFESSIONAL ROLE NAME
# =====================================================

def add_professional_role_name(users, db: Session):

    result = []

    for user in users:

        professional_role = None

        if user.professional_role_id is not None:

            professional_role = (
                db.query(ProfessionalRole)
                .filter(
                    ProfessionalRole.id ==
                    user.professional_role_id
                )
                .first()
            )

        result.append({

            "id": user.id,

            "name": user.name,

            "username": user.username,

            "email": user.email,

            "role": user.role,

            "professional_role_id": user.professional_role_id,

            "professional_role": (
                professional_role.name
                if professional_role
                else None
            ),

            "is_active": user.is_active

        })

    return result


# =====================================================
# GET PROFESSIONAL ROLES
# =====================================================

@router.get("/professional-roles")
def get_professional_roles(

    db: Session = Depends(get_db),

    current_user: User = Depends(get_current_user)

):

    check_admin(current_user)

    roles = (
        db.query(ProfessionalRole)
        .filter(
            ProfessionalRole.is_active == True
        )
        .order_by(
            ProfessionalRole.name.asc()
        )
        .all()
    )

    return roles


# =====================================================
# CREATE PROFESSIONAL ROLE
# =====================================================

@router.post("/professional-roles")
def create_professional_role(

    name: str,

    description: str | None = None,

    db: Session = Depends(get_db),

    current_user: User = Depends(get_current_user)

):

    check_admin(current_user)

    name = name.strip()

    if not name:

        raise HTTPException(
            status_code=400,
            detail="Professional role name is required"
        )

    existing_role = (
        db.query(ProfessionalRole)
        .filter(
            ProfessionalRole.name == name
        )
        .first()
    )

    if existing_role:

        raise HTTPException(
            status_code=400,
            detail="Professional role already exists"
        )

    new_role = ProfessionalRole(
        name=name,
        description=description
    )

    db.add(new_role)

    db.commit()

    db.refresh(new_role)

    return new_role


# =====================================================
# GET SUPPORT STAFF TEAM
# MANAGER / ADMIN
# =====================================================

@router.get(
    "/support-team",
    response_model=list[UserResponse]
)
def get_support_team(

    db: Session = Depends(get_db),

    current_user: User = Depends(get_current_user)

):

    if current_user.role not in ["Admin", "Manager"]:

        raise HTTPException(
            status_code=403,
            detail="Admin or Manager access required"
        )

    users = (
        db.query(User)
        .filter(
            User.role == "Support Staff"
        )
        .order_by(
            User.name.asc()
        )
        .all()
    )

    return add_professional_role_name(
        users,
        db
    )


# =====================================================
# GET MANAGERS
# SUPPORT STAFF
# =====================================================

@router.get(
    "/managers",
    response_model=list[UserResponse]
)
def get_managers(

    db: Session = Depends(get_db),

    current_user: User = Depends(get_current_user)

):

    if current_user.role != "Support Staff":

        raise HTTPException(
            status_code=403,
            detail="Support Staff access required"
        )

    users = (
        db.query(User)
        .filter(
            User.role == "Manager",
            User.is_active == True
        )
        .order_by(
            User.name.asc()
        )
        .all()
    )

    return add_professional_role_name(
        users,
        db
    )


# =====================================================
# GET ALL USERS
# ADMIN
# =====================================================

@router.get(
    "/",
    response_model=list[UserResponse]
)
def get_users(

    db: Session = Depends(get_db),

    current_user: User = Depends(get_current_user)

):

    check_admin(current_user)

    users = (
        db.query(User)
        .order_by(
            User.name.asc()
        )
        .all()
    )

    return add_professional_role_name(
        users,
        db
    )


# =====================================================
# CREATE USER ACCOUNT
# ADMIN ONLY
# =====================================================

@router.post(
    "/",
    response_model=UserResponse
)
def create_user(

    user_data: UserCreate,

    db: Session = Depends(get_db),

    current_user: User = Depends(get_current_user)

):

    check_admin(current_user)

    allowed_roles = [
        "Employee",
        "Support Staff",
        "Manager",
        "Admin"
    ]

    if user_data.role not in allowed_roles:

        raise HTTPException(
            status_code=400,
            detail="Invalid system role"
        )

    # Check duplicate username or email

    existing_user = (
        db.query(User)
        .filter(
            (User.username == user_data.username) |
            (User.email == user_data.email)
        )
        .first()
    )

    if existing_user:

        raise HTTPException(
            status_code=400,
            detail="Username or email already exists"
        )

    # Validate professional role

    if user_data.professional_role_id is not None:

        professional_role = (
            db.query(ProfessionalRole)
            .filter(
                ProfessionalRole.id ==
                user_data.professional_role_id,

                ProfessionalRole.is_active == True
            )
            .first()
        )

        if not professional_role:

            raise HTTPException(
                status_code=400,
                detail="Invalid professional role"
            )

    # Create new user

    new_user = User(

        name=user_data.name,

        username=user_data.username,

        email=user_data.email,

        password_hash=hash_password(
            user_data.password
        ),

        role=user_data.role,

        professional_role_id=(
            user_data.professional_role_id
        ),

        is_active=True

    )

    db.add(new_user)

    db.commit()

    db.refresh(new_user)

    # Audit log

    create_audit_log(
        db=db,
        user_id=current_user.id,
        action="USER_CREATED_BY_ADMIN",
        details=(
            f"Admin created account for "
            f"'{new_user.username}' "
            f"with role '{new_user.role}'"
        )
    )

    return add_professional_role_name(
        [new_user],
        db
    )[0]


# =====================================================
# CHANGE PASSWORD
# ALL AUTHENTICATED USERS
# =====================================================

@router.put("/change-password")
def change_password(

    password_data: ChangePasswordRequest,

    db: Session = Depends(get_db),

    current_user: User = Depends(get_current_user)

):

    if not current_user.is_active:

        raise HTTPException(
            status_code=403,
            detail="Your account is inactive"
        )

    # Verify current password

    if not verify_password(
        password_data.current_password,
        current_user.password_hash
    ):

        raise HTTPException(
            status_code=400,
            detail="Current password is incorrect"
        )

    # Confirm new password

    if (
        password_data.new_password !=
        password_data.confirm_password
    ):

        raise HTTPException(
            status_code=400,
            detail="New passwords do not match"
        )

    # Prevent reusing current password

    if (
        password_data.new_password ==
        password_data.current_password
    ):

        raise HTTPException(
            status_code=400,
            detail="New password must be different"
        )

    # Hash new password

    current_user.password_hash = hash_password(
        password_data.new_password
    )

    db.commit()

    create_audit_log(
        db=db,
        user_id=current_user.id,
        action="PASSWORD_CHANGED",
        details="User changed their password"
    )

    return {
        "message": "Password changed successfully"
    }


# =====================================================
# ACTIVATE / DEACTIVATE USER
# =====================================================

@router.put(
    "/{user_id}/status",
    response_model=UserResponse
)
def update_user_status(

    user_id: int,

    is_active: bool,

    db: Session = Depends(get_db),

    current_user: User = Depends(get_current_user)

):

    check_admin(current_user)

    user = (
        db.query(User)
        .filter(
            User.id == user_id
        )
        .first()
    )

    if not user:

        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    if user.id == current_user.id:

        raise HTTPException(
            status_code=400,
            detail="Admin cannot change their own account status"
        )

    user.is_active = is_active

    db.commit()

    db.refresh(user)

    return add_professional_role_name(
        [user],
        db
    )[0]


# =====================================================
# CHANGE SYSTEM ROLE
# =====================================================

@router.put(
    "/{user_id}/role",
    response_model=UserResponse
)
def update_user_role(

    user_id: int,

    role: str,

    db: Session = Depends(get_db),

    current_user: User = Depends(get_current_user)

):

    check_admin(current_user)

    allowed_roles = [
        "Employee",
        "Support Staff",
        "Manager",
        "Admin"
    ]

    if role not in allowed_roles:

        raise HTTPException(
            status_code=400,
            detail="Invalid system role"
        )

    user = (
        db.query(User)
        .filter(
            User.id == user_id
        )
        .first()
    )

    if not user:

        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    if user.id == current_user.id and role != "Admin":

        raise HTTPException(
            status_code=400,
            detail="Admin cannot remove their own Admin role"
        )

    user.role = role

    db.commit()

    db.refresh(user)

    return add_professional_role_name(
        [user],
        db
    )[0]


# =====================================================
# CHANGE PROFESSIONAL ROLE
# =====================================================

@router.put(
    "/{user_id}/professional-role",
    response_model=UserResponse
)
def update_professional_role(

    user_id: int,

    professional_role_id: int | None = None,

    db: Session = Depends(get_db),

    current_user: User = Depends(get_current_user)

):

    check_admin(current_user)

    user = (
        db.query(User)
        .filter(
            User.id == user_id
        )
        .first()
    )

    if not user:

        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    professional_role = None

    if professional_role_id is not None:

        professional_role = (
            db.query(ProfessionalRole)
            .filter(
                ProfessionalRole.id == professional_role_id,
                ProfessionalRole.is_active == True
            )
            .first()
        )

        if not professional_role:

            raise HTTPException(
                status_code=404,
                detail="Professional role not found"
            )

    user.professional_role_id = professional_role_id

    db.commit()

    db.refresh(user)

    return add_professional_role_name(
        [user],
        db
    )[0]