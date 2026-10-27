from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models.user import User
from app.models.professional_role import ProfessionalRole
from app.schemas.user import UserResponse
from app.utils.dependencies import get_current_user


router = APIRouter(
    prefix="/users",
    tags=["Users"]
)


def get_db():
    db = SessionLocal()

    try:
        yield db
    finally:
        db.close()


def check_admin(current_user: User):
    if current_user.role != "Admin":
        raise HTTPException(
            status_code=403,
            detail="Admin access required"
        )


# -------------------------------------------------
# HELPER - ADD PROFESSIONAL ROLE NAME
# -------------------------------------------------

def add_professional_role_name(
    users,
    db: Session
):
    result = []

    for user in users:

        professional_role = None

        if user.professional_role_id is not None:
            professional_role = (
                db.query(ProfessionalRole)
                .filter(
                    ProfessionalRole.id == user.professional_role_id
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


# -------------------------------------------------
# GET PROFESSIONAL ROLES
# -------------------------------------------------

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


# -------------------------------------------------
# CREATE PROFESSIONAL ROLE
# -------------------------------------------------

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


# -------------------------------------------------
# GET SUPPORT STAFF TEAM - MANAGER / ADMIN
# -------------------------------------------------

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


# -------------------------------------------------
# GET MANAGERS - SUPPORT STAFF
# -------------------------------------------------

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


# -------------------------------------------------
# GET ALL USERS
# -------------------------------------------------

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


# -------------------------------------------------
# ACTIVATE / DEACTIVATE USER
# -------------------------------------------------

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

    return {
        "id": user.id,
        "name": user.name,
        "username": user.username,
        "email": user.email,
        "role": user.role,
        "professional_role_id": user.professional_role_id,
        "professional_role": (
            db.query(ProfessionalRole)
            .filter(
                ProfessionalRole.id == user.professional_role_id
            )
            .first().name
            if user.professional_role_id
            and db.query(ProfessionalRole)
            .filter(
                ProfessionalRole.id == user.professional_role_id
            )
            .first()
            else None
        ),
        "is_active": user.is_active
    }


# -------------------------------------------------
# CHANGE SYSTEM ROLE
# -------------------------------------------------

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

    professional_role = None

    if user.professional_role_id is not None:
        professional_role = (
            db.query(ProfessionalRole)
            .filter(
                ProfessionalRole.id == user.professional_role_id
            )
            .first()
        )

    return {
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
    }


# -------------------------------------------------
# CHANGE PROFESSIONAL ROLE
# -------------------------------------------------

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

    return {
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
    }