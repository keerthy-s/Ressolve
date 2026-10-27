from pydantic import BaseModel, EmailStr


class UserCreate(BaseModel):
    name: str
    username: str
    email: EmailStr
    password: str
    role: str
    professional_role_id: int | None = None


class UserResponse(BaseModel):
    id: int
    name: str
    username: str
    email: EmailStr
    role: str

    professional_role_id: int | None = None
    professional_role: str | None = None

    is_active: bool

    class Config:
        from_attributes = True