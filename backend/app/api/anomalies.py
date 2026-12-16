"""GET /api/anomalies (contract 4.7) and an asset x hour heatmap.

Interim rule-based detector (deviation from each asset's baseline + pipeline mass
balance) in app/services/plant.py. Owner: Pavani. Rows her detector stores in the
`anomalies` table are returned too.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Anomaly, Reading
from app.db.session import get_db
from app.services import plant

router = APIRouter(prefix="/api/anomalies", tags=["anomalies"])


def _parse(value: str | None) -> datetime | None:
    if not value:
        return None
    return plant.aware(datetime.fromisoformat(value.replace("Z", "+00:00")))


@router.get("")
def list_anomalies(
    asset_id: str | None = None,
    severity: str | None = None,
    from_: str | None = Query(None, alias="from"),
    to: str | None = None,
    db: Session = Depends(get_db),
):
    out = []
    newest = plant.latest_all(db)
    for asset in plant.assets(db):
        if asset_id and asset.id != asset_id:
            continue
        reading = newest.get(asset.id)
        if reading is None:
            continue
        result = plant.anomaly_score(asset, reading)
        sev = plant.severity_from_score(result["score"])
        if sev:
            out.append({"asset_id": asset.id, "score": result["score"], "severity": sev, "type": result["type"],
                        "features": result["features"], "detected_at": plant.aware(reading.ts).isoformat(),
                        "source": "live"})

    start = _parse(from_) or datetime.now(timezone.utc) - timedelta(hours=24)
    end = _parse(to) or datetime.now(timezone.utc)
    stmt = select(Anomaly).where(Anomaly.ts >= start, Anomaly.ts <= end).order_by(Anomaly.ts.desc()).limit(200)
    if asset_id:
        stmt = stmt.where(Anomaly.asset_id == asset_id)
    for row in db.scalars(stmt):
        out.append({"asset_id": row.asset_id, "score": round(row.score / 100, 3), "severity": row.severity,
                    "type": row.anomaly_type, "features": row.details or {},
                    "detected_at": plant.aware(row.ts).isoformat(), "source": "stored"})

    if severity:
        out = [a for a in out if a["severity"] == severity]
    out.sort(key=lambda a: -a["score"])
    return {"anomalies": out, "count": len(out), "detector": "rule-based baseline + mass balance (interim)"}


@router.get("/heatmap")
def heatmap(hours: int = Query(24, ge=1, le=168), db: Session = Depends(get_db)):
    """Max anomaly score per asset per hour over the last `hours` hours of data."""
    end = plant.latest_data_time(db)
    start = (end - timedelta(hours=hours - 1)).replace(minute=0, second=0, microsecond=0)
    slots = [start + timedelta(hours=i) for i in range(hours)]
    assets = plant.assets(db)
    by_id = {a.id: a for a in assets}
    rows = db.scalars(select(Reading).where(Reading.ts >= start).order_by(Reading.ts)).all()
    best: dict[tuple[int, int], float] = {}
    index = {a.id: i for i, a in enumerate(assets)}
    for r in rows:
        if r.asset_id not in by_id:
            continue
        x = int((plant.aware(r.ts) - start).total_seconds() // 3600)
        if not 0 <= x < hours:
            continue
        key = (x, index[r.asset_id])
        best[key] = max(best.get(key, 0.0), plant.anomaly_score(by_id[r.asset_id], r)["score"])
    return {
        "hours": [s.isoformat() for s in slots],
        "assets": [a.id for a in assets],
        "cells": [[x, y, round(v, 3)] for (x, y), v in sorted(best.items())],
        "data_until": end.isoformat(),
    }
