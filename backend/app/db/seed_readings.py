
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Asset, Reading


def seed_initial_readings(db: Session) -> int:
    created = 0

    assets = db.scalars(select(Asset)).all()

    for asset in assets:
        existing = db.scalar(
            select(Reading.id)
            .where(Reading.asset_id == asset.id)
            .limit(1)
        )

        if existing is not None:
            continue

        metadata = asset.metadata_json or {}
        baseline = metadata.get("baseline", {})

        reading = Reading(
            asset_id=asset.id,
            ts=datetime.now(timezone.utc),
            temperature=baseline.get("temperature"),
            pressure=baseline.get("pressure"),
            flow_rate=baseline.get("flow_rate"),
            vibration=baseline.get("vibration"),
            power_kw=baseline.get("power_kw"),
            inlet_pressure=baseline.get("inlet_pressure"),
            outlet_pressure=baseline.get("outlet_pressure"),
            inlet_flow=baseline.get("inlet_flow"),
            outlet_flow=baseline.get("outlet_flow"),
            fault_label="normal",
            extra_metrics={},
        )

        db.add(reading)
        created += 1

    if created:
        db.commit()

    return created
