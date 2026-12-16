
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Asset, Reading
from app.db.session import get_db
from app.services import plant
from app.services.pipeline_detector import pipeline_detector


def _to_contract(asset: Asset, reading: Reading, result: dict) -> dict:
    """Add the docs/api.md 4.8 fields the frontend reads to the detector result.

    state becomes normal/warning/leak/blockage (from the detector's issue types),
    and inlet/outlet pressure, flow_loss_pct and leak_position come from the
    plant mass-balance helper. The detector's own fields (severity, issues, ...)
    are kept as they are.
    """
    base = plant.pipeline_segment(asset, reading)
    issue_types = {issue.get("type") for issue in result.get("issues", [])}

    if "pipeline_leak" in issue_types or base["state"] == "leak":
        state = "leak"
    elif "pipeline_blockage" in issue_types or base["state"] == "blockage":
        state = "blockage"
    elif result.get("state") in ("critical", "warning") or base["state"] == "warning":
        state = "warning"
    else:
        state = result.get("state", base["state"])

    leak_position = base["leak_position"]
    if state == "leak" and leak_position is None:
        leak_position = 0.5

    return {
        **result,
        "name": base["name"],
        "inlet_pressure": base["inlet_pressure"],
        "outlet_pressure": base["outlet_pressure"],
        "flow_loss_pct": base["flow_loss_pct"],
        "state": state,
        "leak_position": leak_position if state == "leak" else None,
        "ts": base["ts"],
    }


router = APIRouter(
    prefix="/api/pipeline",
    tags=["pipeline"],
)


@router.get("/status")
def get_pipeline_status(db: Session = Depends(get_db)):
    """
    Get the latest status of all pipeline segments.
    """

    assets = db.scalars(
        select(Asset)
        .where(Asset.asset_type == "pipeline")
        .order_by(Asset.id)
    ).all()

    segments = []

    current_time = datetime.now(timezone.utc)
    leak_window_start = current_time - timedelta(seconds=10)

    for asset in assets:

        latest_reading = db.scalar(
            select(Reading)
            .where(Reading.asset_id == asset.id)
            .order_by(Reading.ts.desc(), Reading.id.desc())
            .limit(1)
        )

        if latest_reading is None:
            continue

        # Retrieve readings from the last 10 seconds.
        recent_readings = db.scalars(
            select(Reading)
            .where(
                Reading.asset_id == asset.id,
                Reading.ts >= leak_window_start,
            )
            .order_by(Reading.ts.asc(), Reading.id.asc())
        ).all()

        # Include the latest reading for the current status.
        if not recent_readings:
            recent_readings = [latest_reading]

        result = pipeline_detector.analyze_segment(
            asset.id,
            recent_readings,
        )

        segments.append(_to_contract(asset, latest_reading, result))

    return {
        "segments": segments,
        "checked_at": current_time.isoformat(),
    }
