
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.core.security import current_user
from app.db.models import Alert, Asset, Reading, User
from app.db.session import get_db
from app.services import alert_engine, anomaly_engine, audit, mailer
from app.services.anomaly_scorer import anomaly_scorer
from app.services.sensor_simulator import (
    SENSOR_FIELDS,
    asset_baseline,
    resolve_fault_type,
    sensor_simulator,
)

router = APIRouter(prefix="/api/demo", tags=["demo"])


# Demo fault -> anomaly engine type, used if the engine itself does not flag the reading
FALLBACK_TYPE = {
    "high_temperature": "overheating",
    "high_vibration": "high_vibration",
    "high_pressure": "pressure_anomaly",
    "pipeline_leak": "leak",
    "stuck_sensor": "stuck_sensor",
    "energy_spike": "energy_spike",
}


class FaultRequest(BaseModel):
    asset_id: str
    fault_type: str = "high_temperature"


def hold_fault_in_simulator(asset: Asset, fault_type: str, reading: Reading) -> None:
    """The live sensor loop writes a new reading every second. Keep it at the
    injected values, otherwise its next normal reading hides the fault."""
    baseline = asset_baseline(asset)
    effects = {
        field: value / baseline[field]
        for field in SENSOR_FIELDS
        if (value := getattr(reading, field)) is not None and baseline.get(field)
    }
    sensor_simulator.apply_fault(
        asset.id, resolve_fault_type(fault_type), effects=effects
    )


@router.post("/inject-fault")
def inject_fault(
    request: FaultRequest,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    asset = db.get(Asset, request.asset_id)

    if asset is None:
        raise HTTPException(
            status_code=404,
            detail="Asset not found",
        )

    latest = (
        db.query(Reading)
        .filter(Reading.asset_id == asset.id)
        .order_by(Reading.ts.desc(), Reading.id.desc())
        .first()
    )

    if latest is None:
        raise HTTPException(
            status_code=404,
            detail="No readings found",
        )

    fault_values = {
        "high_temperature": {
            "temperature": (latest.temperature or 60) + 50,
        },
        "high_vibration": {
            "vibration": (latest.vibration or 1) + 8,
        },
        "high_pressure": {
            "pressure": (latest.pressure or 10) + 30,
        },
    }

    if asset.asset_type == "pipeline":
        # Pipeline blockage: upstream pressure increases and flow decreases.
        fault_values["high_pressure"] = {
            "pressure": (latest.pressure or 50) * 1.15,
            "inlet_pressure": (latest.inlet_pressure or 50) * 1.15,
            "inlet_flow": (latest.inlet_flow or 0) * 0.88,
            "outlet_flow": (latest.outlet_flow or 0) * 0.88,
        }

        # Pipeline leak: outlet flow decreases and outlet pressure falls.
        fault_values["pipeline_leak"] = {
            "outlet_flow": (latest.inlet_flow or 0) * 0.88,
            "outlet_pressure": (latest.outlet_pressure or 0) - 3,
        }

    normal_power = asset_baseline(asset).get("power_kw")
    if normal_power:
        fault_values["energy_spike"] = {"power_kw": normal_power * 1.25}
    fault_values["stuck_sensor"] = {}  # the values simply stop changing

    if request.fault_type not in fault_values:
        raise HTTPException(
            status_code=400,
            detail="This fault type is not supported on this asset",
        )

    values = {field: getattr(latest, field) for field in SENSOR_FIELDS}
    values.update(fault_values[request.fault_type])

    # A frozen sensor only shows over several readings, so it needs more than one row.
    now = datetime.now(timezone.utc)
    count = anomaly_engine.STUCK_READINGS if request.fault_type == "stuck_sensor" else 1
    readings = [
        Reading(
            asset_id=asset.id,
            ts=now - timedelta(seconds=count - 1 - i),
            **values,
            fault_label=request.fault_type,
            extra_metrics={"simulated_fault": True},
        )
        for i in range(count)
    ]
    db.add_all(readings)
    db.flush()
    new_reading = readings[-1]

    # Sensor health check on the new reading, stored in the same transaction.
    anomaly_result = anomaly_scorer.score_and_store(
        new_reading,
        db,
    )

    # The fault stays until reset, so judge it as if it had already lasted 3 readings.
    newest_first = readings[::-1] if count > 1 else [new_reading] * 3
    detected = anomaly_engine.live_anomaly(asset, newest_first) or anomaly_engine.describe_row(
        asset, new_reading, FALLBACK_TYPE[request.fault_type], 85)
    new_alert, is_new = alert_engine.raise_alert(db, asset, new_reading, detected, window_s=0)
    audit.record(db, user, "demo.inject", asset.id, fault_type=request.fault_type)

    try:
        db.commit()
        db.refresh(new_reading)
        db.refresh(new_alert)
    except Exception:
        db.rollback()
        raise

    if is_new:
        mailer.notify([new_alert.id])

    if settings.simulator_enabled:
        hold_fault_in_simulator(asset, request.fault_type, new_reading)

    return {
        "message": "Fault injected and alert created" if is_new else "Fault injected; this alert was already open",
        "asset_id": asset.id,
        "fault_type": request.fault_type,
        "reading_id": new_reading.id,
        "alert_id": new_alert.id,
        "alert_status": new_alert.status,
        "severity": new_alert.severity,
        "temperature": new_reading.temperature,
        "pressure": new_reading.pressure,
        "vibration": new_reading.vibration,
        "fault_label": new_reading.fault_label,
        "anomaly_result": anomaly_result,
    }


@router.post("/reset")
def reset_asset(
    asset_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    asset = db.get(Asset, asset_id)

    if asset is None:
        raise HTTPException(
            status_code=404,
            detail="Asset not found",
        )

    metadata = asset.metadata_json or {}
    baseline = metadata.get("baseline", {})

    new_reading = Reading(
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
        extra_metrics={"simulated_fault": False},
    )

    db.add(new_reading)
    db.flush()

    # Update scorer history without saving an anomaly.
    anomaly_scorer.score_and_store(
        new_reading,
        db,
        store_anomaly=False,
    )
    resolved = db.scalars(
        select(Alert).where(Alert.asset_id == asset.id, Alert.status != "resolved")
    ).all()
    for alert in resolved:
        alert.status = "resolved"
        alert.resolved_by = user.full_name
        alert.resolved_at = datetime.now(timezone.utc)
        alert.resolution_note = "Demo Mode reset"
    audit.record(db, user, "demo.reset", asset.id)

    db.commit()
    db.refresh(new_reading)
    sensor_simulator.clear_fault(asset.id)

    return {
        "message": "Asset reset successfully",
        "asset_id": asset.id,
        "reading_id": new_reading.id,
        "fault_label": new_reading.fault_label,
        "alerts_resolved": len(resolved),
    }
