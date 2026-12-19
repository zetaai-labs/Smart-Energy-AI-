
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.config import settings
from app.core.security import current_user
from app.db.models import Alert, Anomaly, Asset, Reading, User
from app.db.session import get_db
from app.services import anomaly_engine, audit, plant
from app.services.anomaly_scorer import anomaly_scorer
from app.services.sensor_simulator import (
    SENSOR_FIELDS,
    asset_baseline,
    resolve_fault_type,
    sensor_simulator,
)

router = APIRouter(prefix="/api/demo", tags=["demo"])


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
            "vibration": latest.vibration,
        },
        "high_vibration": {
            "temperature": latest.temperature,
            "vibration": (latest.vibration or 1) + 8,
        },
        "high_pressure": {
            "temperature": latest.temperature,
            "vibration": latest.vibration,
            "pressure": (latest.pressure or 10) + 30,
        },
    }

    if asset.asset_type == "pipeline":
        # Pipeline blockage: upstream pressure increases and flow decreases.
        fault_values["high_pressure"] = {
            "temperature": latest.temperature,
            "vibration": latest.vibration,
            "pressure": (latest.pressure or 50) * 1.15,
            "inlet_pressure": (latest.inlet_pressure or 50) * 1.15,
            "inlet_flow": (latest.inlet_flow or 0) * 0.88,
            "outlet_flow": (latest.outlet_flow or 0) * 0.88,
        }

        # Pipeline leak: outlet flow decreases and outlet pressure falls.
        fault_values["pipeline_leak"] = {
            "temperature": latest.temperature,
            "vibration": latest.vibration,
            "outlet_flow": (latest.inlet_flow or 0) * 0.88,
            "outlet_pressure": (latest.outlet_pressure or 0) - 3,
        }

    if request.fault_type not in fault_values:
        raise HTTPException(
            status_code=400,
            detail="Unsupported fault type",
        )

    values = fault_values[request.fault_type]

    # Create new sensor reading with simulated fault.
    new_reading = Reading(
        asset_id=asset.id,
        ts=datetime.now(timezone.utc),
        temperature=values.get("temperature"),
        pressure=values.get("pressure", latest.pressure),
        flow_rate=latest.flow_rate,
        vibration=values.get("vibration"),
        power_kw=latest.power_kw,
        inlet_pressure=values.get("inlet_pressure", latest.inlet_pressure),
        outlet_pressure=values.get("outlet_pressure", latest.outlet_pressure),
        inlet_flow=values.get("inlet_flow", latest.inlet_flow),
        outlet_flow=values.get("outlet_flow", latest.outlet_flow),
        fault_label=request.fault_type,
        extra_metrics={"simulated_fault": True},
    )

    db.add(new_reading)
    db.flush()

    # Score the newly created reading and add any anomaly
    # to the same database transaction.
    anomaly_result = anomaly_scorer.score_and_store(
        new_reading,
        db,
    )

    # Keep a record of what the anomaly engine detected. Without it, the history is
    # empty once the asset is back to normal.
    detected = anomaly_engine.live_anomaly(asset, plant.recent(db, asset.id, 3)[::-1])
    if detected:
        db.add(Anomaly(
            asset_id=asset.id,
            ts=new_reading.ts,
            anomaly_type=detected["type"],
            score=round(detected["score"] * 100, 1),
            severity=detected["severity"],
            details={**detected["features"], "source": "anomaly_engine"},
        ))

    # Alert details based on fault type.
    alert_details = {
        "high_temperature": {
            "title": "High Temperature Detected",
            "message": "Abnormally high temperature detected in asset.",
            "recommended_action": (
                "Inspect cooling system and check operating temperature."
            ),
        },
        "high_vibration": {
            "title": "High Vibration Detected",
            "message": "Abnormally high vibration detected in asset.",
            "recommended_action": (
                "Inspect bearings, alignment, and mechanical components."
            ),
        },
        "high_pressure": {
            "title": "High Pressure Detected",
            "message": "Abnormally high pressure detected in asset.",
            "recommended_action": (
                "Inspect pressure control valves and pipeline conditions."
            ),
        },
        "pipeline_leak": {
            "title": "Possible Pipeline Leak",
            "message": "Outlet flow is about 12% lower than inlet flow.",
            "recommended_action": (
                "Isolate the segment valves and send a field crew (SOP-PL-01)."
            ),
        },
    }

    details = alert_details[request.fault_type]

    # Automatically create alert.
    new_alert = Alert(
        asset_id=asset.id,
        severity="high",
        status="open",
        alert_type=request.fault_type,
        title=details["title"],
        message=details["message"],
        recommended_action=details["recommended_action"],
        email_sent=False,
    )

    db.add(new_alert)
    audit.record(db, user, "demo.inject", asset.id, fault_type=request.fault_type)

    try:
        db.commit()
        db.refresh(new_reading)
        db.refresh(new_alert)
    except Exception:
        db.rollback()
        raise

    if settings.simulator_enabled:
        hold_fault_in_simulator(asset, request.fault_type, new_reading)

    return {
        "message": "Fault injected and alert created successfully",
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
    audit.record(db, user, "demo.reset", asset.id)

    db.commit()
    db.refresh(new_reading)
    sensor_simulator.clear_fault(asset.id)

    return {
        "message": "Asset reset successfully",
        "asset_id": asset.id,
        "reading_id": new_reading.id,
        "fault_label": new_reading.fault_label,
    }
