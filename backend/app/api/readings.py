
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Asset, Reading
from app.db.session import get_db

router = APIRouter(prefix="/api/readings", tags=["readings"])


@router.get("/latest")
def get_latest_readings(db: Session = Depends(get_db)):
    assets = db.scalars(select(Asset).order_by(Asset.id)).all()

    results = []

    for asset in assets:
        reading = db.scalar(
            select(Reading)
            .where(Reading.asset_id == asset.id)
            .order_by(Reading.ts.desc(), Reading.id.desc())
            .limit(1)
        )

        if reading is None:
            continue

        results.append({
            "asset_id": asset.id,
            "asset_name": asset.name,
            "timestamp": reading.ts,
            "temperature": reading.temperature,
            "pressure": reading.pressure,
            "flow_rate": reading.flow_rate,
            "vibration": reading.vibration,
            "power_kw": reading.power_kw,
            "inlet_pressure": reading.inlet_pressure,
            "outlet_pressure": reading.outlet_pressure,
            "inlet_flow": reading.inlet_flow,
            "outlet_flow": reading.outlet_flow,
            "fault_label": reading.fault_label,
        })

    return results


@router.get("/history")
def get_reading_history(
    asset_id: str = Query(...),
    limit: int = Query(100, ge=1, le=1000),
    db: Session = Depends(get_db),
):
    asset = db.get(Asset, asset_id)

    if asset is None:
        raise HTTPException(status_code=404, detail="Asset not found")

    readings = db.scalars(
        select(Reading)
        .where(Reading.asset_id == asset_id)
        .order_by(Reading.ts.desc(), Reading.id.desc())
        .limit(limit)
    ).all()

    return [
        {
            "id": reading.id,
            "asset_id": reading.asset_id,
            "timestamp": reading.ts,
            "temperature": reading.temperature,
            "pressure": reading.pressure,
            "flow_rate": reading.flow_rate,
            "vibration": reading.vibration,
            "power_kw": reading.power_kw,
            "inlet_pressure": reading.inlet_pressure,
            "outlet_pressure": reading.outlet_pressure,
            "inlet_flow": reading.inlet_flow,
            "outlet_flow": reading.outlet_flow,
            "fault_label": reading.fault_label,
            "extra_metrics": reading.extra_metrics,
        }
        for reading in readings
    ]
