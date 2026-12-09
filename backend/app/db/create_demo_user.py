
from sqlalchemy import select

from app.db.models import User
from app.db.session import SessionLocal
from app.core.security import hash_password


DEMO_EMAIL = "demo@petrosense.ai"
DEMO_PASSWORD = "Demo@12345"


def create_demo_user():
    with SessionLocal() as db:
        existing_user = db.scalar(
            select(User).where(User.email == DEMO_EMAIL)
        )

        if existing_user:
            print("Demo user already exists!")
            return

        demo_user = User(
            email=DEMO_EMAIL,
            full_name="PetroSense Demo User",
            hashed_password=hash_password(DEMO_PASSWORD),
            role="manager",
            is_active=True,
        )

        db.add(demo_user)
        db.commit()

        print("Demo user created successfully!")


if __name__ == "__main__":
    create_demo_user()
