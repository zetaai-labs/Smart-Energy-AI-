
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import current_user
from app.db.models import Alert, User
from app.db.session import get_db
from app.services import audit

router = APIRouter(prefix="/api/alerts", tags=["alerts"])


class ResolveAlertRequest(BaseModel):
    resolution_note: str | None = None


@router.get("")
def get_alerts(
    status: str | None = None,
    db: Session = Depends(get_db),
):
    query = select(Alert).order_by(Alert.created_at.desc())

    if status:
        allowed_statuses = {"open", "ack", "resolved"}

        if status not in allowed_statuses:
            raise HTTPException(
                status_code=400,
                detail="Invalid alert status",
            )

        query = query.where(Alert.status == status)

    alerts = db.scalars(query).all()

    return [
        {
            "id": alert.id,
            "asset_id": alert.asset_id,
            "created_at": alert.created_at,
            "severity": alert.severity,
            "status": alert.status,
            "alert_type": alert.alert_type,
            "title": alert.title,
            "message": alert.message,
            "recommended_action": alert.recommended_action,
            "email_sent": alert.email_sent,
            "acknowledged_by": alert.acknowledged_by,
            "acknowledged_at": alert.acknowledged_at,
            "resolved_at": alert.resolved_at,
            "resolved_by": alert.resolved_by,
            "resolution_note": alert.resolution_note,
        }
        for alert in alerts
    ]


@router.post("/{alert_id}/ack")
def acknowledge_alert(
    alert_id: int,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    alert = db.get(Alert, alert_id)

    if alert is None:
        raise HTTPException(
            status_code=404,
            detail="Alert not found",
        )

    if alert.status == "resolved":
        raise HTTPException(
            status_code=400,
            detail="Resolved alert cannot be acknowledged",
        )

    if alert.status == "ack":
        return {
            "message": "Alert already acknowledged",
            "alert_id": alert.id,
            "status": alert.status,
        }

    alert.status = "ack"
    alert.acknowledged_by = user.full_name
    alert.acknowledged_at = datetime.now(timezone.utc)
    audit.record(db, user, "alert.ack", alert.id, asset_id=alert.asset_id)

    db.commit()
    db.refresh(alert)

    return {
        "message": "Alert acknowledged successfully",
        "alert_id": alert.id,
        "status": alert.status,
        "acknowledged_by": alert.acknowledged_by,
        "acknowledged_at": alert.acknowledged_at,
    }


@router.post("/{alert_id}/resolve")
def resolve_alert(
    alert_id: int,
    request: ResolveAlertRequest,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    alert = db.get(Alert, alert_id)

    if alert is None:
        raise HTTPException(
            status_code=404,
            detail="Alert not found",
        )

    if alert.status == "resolved":
        return {
            "message": "Alert already resolved",
            "alert_id": alert.id,
            "status": alert.status,
        }

    alert.status = "resolved"
    alert.resolved_by = user.full_name
    alert.resolved_at = datetime.now(timezone.utc)
    alert.resolution_note = request.resolution_note
    audit.record(db, user, "alert.resolve", alert.id, asset_id=alert.asset_id, note=request.resolution_note)

    db.commit()
    db.refresh(alert)

    return {
        "message": "Alert resolved successfully",
        "alert_id": alert.id,
        "status": alert.status,
        "resolved_by": alert.resolved_by,
        "resolved_at": alert.resolved_at,
        "resolution_note": alert.resolution_note,
    }
