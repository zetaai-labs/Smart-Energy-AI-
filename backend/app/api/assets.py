
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Asset
from app.db.session import get_db

router = APIRouter(prefix="/api/assets", tags=["assets"])


@router.get("")
def get_assets(db: Session = Depends(get_db)):
    assets = db.scalars(
        select(Asset).order_by(Asset.id)
    ).all()

    return [
        {
            "id": asset.id,
            "name": asset.name,
            "asset_type": asset.asset_type,
            "location": asset.location,
            "status": asset.status,
            "health_score": asset.health_score,
            "metadata": asset.metadata_json,
            "updated_at": asset.updated_at,
        }
        for asset in assets
    ]
