"""GET /api/pipeline/status (contract 4.8): mass balance and leak position per segment.

Interim rule-based version (app/services/plant.py). Owner: Pavani.
"""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.services import plant

router = APIRouter(prefix="/api/pipeline", tags=["pipeline"])


@router.get("/status")
def pipeline_status(db: Session = Depends(get_db)):
    newest = plant.latest_all(db)
    segments = [plant.pipeline_segment(a, newest.get(a.id))
                for a in plant.assets(db) if a.asset_type == "pipeline"]
    return {"segments": segments}
