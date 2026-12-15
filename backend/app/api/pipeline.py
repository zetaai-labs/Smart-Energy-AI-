
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Asset, Reading
from app.db.session import get_db
from app.services.pipeline_detector import pipeline_detector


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

        segments.append(result)

    return {
        "segments": segments,
        "checked_at": current_time.isoformat(),
    }
