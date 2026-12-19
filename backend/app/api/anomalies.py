
"""GET /api/anomalies (contract 4.7) and an asset x hour heatmap.

Live anomalies are detected by the combined anomaly engine.
Rows stored in the `anomalies` table are returned too.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Anomaly, Reading
from app.db.session import get_db
from app.services import anomaly_engine, plant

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

    # Live anomaly detection using the combined anomaly engine.
    recent = plant.recent_all(db, anomaly_engine.STUCK_READINGS)
    for asset in plant.assets(db):
        if asset_id and asset.id != asset_id:
            continue

        row = anomaly_engine.live_anomaly(asset, recent.get(asset.id, []))

        if row:
            out.append(row)

    # Keep the existing stored-anomaly query unchanged.
    start = _parse(from_) or datetime.now(timezone.utc) - timedelta(hours=24)
    end = _parse(to) or datetime.now(timezone.utc)

    stmt = (
        select(Anomaly)
        .where(Anomaly.ts >= start, Anomaly.ts <= end)
        .order_by(Anomaly.ts.desc())
        .limit(200)
    )

    if asset_id:
        stmt = stmt.where(Anomaly.asset_id == asset_id)

    for row in db.scalars(stmt):
        out.append({
            "asset_id": row.asset_id,
            "score": round(row.score / 100, 3),
            "severity": row.severity,
            "type": row.anomaly_type,
            "features": row.details or {},
            "detected_at": plant.aware(row.ts).isoformat(),
            "source": "stored",
        })

    if severity:
        out = [a for a in out if a["severity"] == severity]

    out.sort(key=lambda a: -a["score"])

    return {
        "anomalies": out,
        "count": len(out),
        "detector": "Isolation Forest + baseline rules + SOP-SF-01 limits + mass balance + stuck-sensor check",
    }


@router.get("/heatmap")
def heatmap(hours: int = Query(24, ge=1, le=168), db: Session = Depends(get_db)):
    """Max anomaly score per asset per hour over the last `hours` hours of data."""
    end = plant.latest_data_time(db)
    start = (end - timedelta(hours=hours - 1)).replace(minute=0, second=0, microsecond=0)
    slots = [start + timedelta(hours=i) for i in range(hours)]
    assets = plant.assets(db)
    by_id = {a.id: a for a in assets}
    # plain columns, not objects: 24 hours can be 40,000 readings
    columns = [getattr(Reading, name) for name in ("asset_id", "ts", *plant.METRICS, "inlet_flow", "outlet_flow")]
    rows = db.execute(select(*columns).where(Reading.ts >= start)).all()
    best: dict[tuple[int, int], float] = {}
    index = {a.id: i for i, a in enumerate(assets)}

    for r in rows:
        if r.asset_id not in by_id:
            continue
        x = int((plant.aware(r.ts) - start).total_seconds() // 3600)
        if not 0 <= x < hours:
            continue
        key = (x, index[r.asset_id])
        best[key] = max(
            best.get(key, 0.0),
            plant.anomaly_score(by_id[r.asset_id], r)["score"],
        )

    return {
        "hours": [s.isoformat() for s in slots],
        "assets": [a.id for a in assets],
        "cells": [[x, y, round(v, 3)] for (x, y), v in sorted(best.items())],
        "data_until": end.isoformat(),
    }
