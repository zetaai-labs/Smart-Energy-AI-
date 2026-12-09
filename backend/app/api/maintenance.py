"""Predictive maintenance and energy forecast (contract 4.9, 4.10), served from Nehal's
ML services in backend/ml. 503 when the models have not been trained yet
(python -m ml.maintenance.train / python -m ml.forecasting.train).
"""
from __future__ import annotations

import logging
import threading
import time

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.db.session import get_db

router = APIRouter(tags=["predictive maintenance"])
logger = logging.getLogger("petrosense.maintenance")

CACHE_SECONDS = 15
_cache: dict = {}
_lock = threading.Lock()


def _hours(horizon: str) -> int:
    text = horizon.strip().lower()
    if text.endswith("d"):
        return int(text[:-1]) * 24
    if text.endswith("h"):
        return int(text[:-1])
    return int(text)


@router.get("/api/maintenance/predictions")
def maintenance_predictions(db: Session = Depends(get_db)):
    with _lock:
        hit = _cache.get("predictions")
        if hit and time.time() - hit[0] < CACHE_SECONDS:
            return hit[1]
    try:
        from ml.maintenance import service
        predictions = service.predict_all(db)
    except Exception as exc:  # models missing, ML deps not installed...
        logger.warning("maintenance predictions unavailable: %s", exc)
        raise HTTPException(503, f"Maintenance model not available: {type(exc).__name__}") from exc
    body = {"predictions": predictions,
            "model_version": predictions[0].get("model_version") if predictions else None}
    with _lock:
        _cache["predictions"] = (time.time(), body)
    return body


@router.get("/api/forecast/energy")
def energy_forecast(horizon: str = Query("7d", description="e.g. 24h, 3d, 7d")):
    try:
        hours = _hours(horizon)
    except ValueError as exc:
        raise HTTPException(422, "horizon must look like 24h, 3d or 7d") from exc
    try:
        from ml.forecasting.service import get_energy_forecast
        return get_energy_forecast(hours)
    except Exception as exc:
        logger.warning("energy forecast unavailable: %s", exc)
        raise HTTPException(503, f"Energy forecast not available: {type(exc).__name__}") from exc
