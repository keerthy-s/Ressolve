from app.database import SessionLocal
from app.models.user import User
from app.auth.password import hash_password


db = SessionLocal()

try:
    existing_user = db.query(User).filter(
        User.username == "admin"
    ).first()

    if existing_user:
        existing_user.name = "Admin"
        existing_user.email = "admin@ressolve.com"
        existing_user.password_hash = hash_password("***REMOVED***")
        existing_user.role = "Admin"
        existing_user.is_active = True

        db.commit()

        print("Admin account updated successfully.")

    else:
        admin = User(
            name="Admin",
            username="admin",
            email="admin@ressolve.com",
            password_hash=hash_password("***REMOVED***"),
            role="Admin",
            is_active=True
        )

        db.add(admin)
        db.commit()

        print("Admin account created successfully.")

finally:
    db.close()