"""GET /api/audit: who did what, newest first. Managers only."""
from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import current_manager
from app.db.models import AuditLog
from app.db.session import get_db
from app.services import plant

router = APIRouter(prefix="/api/audit", tags=["audit"], dependencies=[Depends(current_manager)])


@router.get("")
def list_audit(limit: int = Query(100, ge=1, le=500), db: Session = Depends(get_db)):
    rows = db.scalars(select(AuditLog).order_by(AuditLog.id.desc()).limit(limit))
    return [{"id": r.id, "ts": plant.aware(r.ts).isoformat(), "user": r.user_email, "action": r.action,
             "target": r.target, "details": r.details} for r in rows]
