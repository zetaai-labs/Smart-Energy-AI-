"""Audit log: add a row to the caller's transaction, so the action and its record
are saved together. Never put passwords or tokens in `details`."""
from sqlalchemy.orm import Session

from app.db.models import AuditLog, User


def record(db: Session, user: User, action: str, target: object = None, **details) -> None:
    db.add(AuditLog(
        user_id=user.id,
        user_email=user.email,
        action=action,
        target=None if target is None else str(target),
        details=details or None,
    ))
