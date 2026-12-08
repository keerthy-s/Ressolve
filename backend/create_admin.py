from getpass import getpass

from app.database import SessionLocal
from app.models.user import User
from app.auth.password import hash_password
from app.models.professional_role import ProfessionalRole


def create_admin():

    db = SessionLocal()

    try:
        print("\n===== Ressolve Admin Setup =====\n")

        new_password = getpass("Enter new admin password: ")
        confirm_password = getpass("Confirm new admin password: ")

        if not new_password:
            print("\nError: Password cannot be empty.")
            return

        if new_password != confirm_password:
            print("\nError: Passwords do not match.")
            return

        hashed_password = hash_password(new_password)

        existing_user = db.query(User).filter(
            User.username == "admin"
        ).first()

        if existing_user:

            existing_user.password_hash = hashed_password

            db.commit()

            print("\nAdmin password updated successfully.")

        else:

            admin = User(
                name="Admin",
                username="admin",
                email="admin@ressolve.com",
                password_hash=hashed_password,
                role="Admin",
                is_active=True
            )

            db.add(admin)
            db.commit()

            print("\nAdmin account created successfully.")

    except Exception as e:

        db.rollback()
        print(f"\nAn error occurred: {e}")

    finally:

        db.close()


if __name__ == "__main__":
    create_admin()