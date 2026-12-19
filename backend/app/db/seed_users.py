"""First accounts, created on startup when missing. Existing users are never changed.

- MANAGER_EMAIL + MANAGER_PASSWORD: the first manager (use this in production).
- SEED_DEMO_USER=true: demo@petrosense.ai, for local databases only.
"""
import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.core.security import hash_password
from app.db.create_demo_user import DEMO_EMAIL, DEMO_PASSWORD
from app.db.models import User

logger = logging.getLogger(__name__)


def seed_users(db: Session) -> int:
    wanted = []
    if settings.manager_email and settings.manager_password:
        wanted.append((settings.manager_email.strip().lower(), settings.manager_password, "Plant Manager"))
    if settings.seed_demo_user:
        wanted.append((DEMO_EMAIL, DEMO_PASSWORD, "PetroSense Demo User"))

    created = 0
    for email, password, name in wanted:
        if db.scalar(select(User.id).where(User.email == email)) is None:
            db.add(User(email=email, full_name=name, hashed_password=hash_password(password), role="manager"))
            created += 1
    if created:
        db.commit()
        logger.info("Created %d manager account(s)", created)
    return created
