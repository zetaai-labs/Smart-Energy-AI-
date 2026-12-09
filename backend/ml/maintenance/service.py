"""Live predictive maintenance: DB readings -> features -> failure probability, RUL,
SHAP reasons, recommendation. Models are loaded once (Day 7); `refresh_predictions()`
runs every 60 s from the scheduler and stores results in the `predictions` table.
"""
from __future__ import annotations

import json
import logging
import threading
from datetime import datetime, timedelta, timezone

import joblib
import numpy as np
from sqlalchemy import delete, func, select

from ml import config
from ml.features import LAGS_H, METRICS, feature_row, to_frame
from ml.maintenance.explain import top_reasons
from ml.maintenance.recommend import recommend, risk_level

logger = logging.getLogger("petrosense.ml")

STALE_AFTER = timedelta(minutes=10)
KEEP_HISTORY = timedelta(days=2)
_lock = threading.Lock()
_models: dict | None = None


class ModelsNotReady(RuntimeError):
    pass


def load_models(force: bool = False) -> dict:
    global _models
    with _lock:
        if _models is None or force:
            if not (config.FAILURE_MODEL.exists() and config.RUL_MODEL.exists()):
                raise ModelsNotReady("Maintenance models not trained. Run: python -m ml.maintenance.train")
            metrics = json.loads(config.METRICS_FILE.read_text()).get("maintenance", {}) \
                if config.METRICS_FILE.exists() else {}
            _models = {
                "failure": joblib.load(config.FAILURE_MODEL),
                "rul": joblib.load(config.RUL_MODEL),
                "threshold": metrics.get("failure_model", {}).get("threshold", 0.5),
                "version": metrics.get("version", "unknown"),
            }
            logger.info("Maintenance models loaded (%s)", _models["version"])
        return _models


def _values(reading) -> dict:
    return {m: getattr(reading, m) for m in METRICS}


def _window_mean(db, asset_id: str, end, minutes: int = 5) -> dict | None:
    """Mean of each metric over [end - minutes, end]; falls back to the last reading
    before `end` when the window is empty (sparse data, e.g. demo injections)."""
    from app.db.models import Reading

    cols = [func.avg(getattr(Reading, m)) for m in METRICS]
    row = db.execute(select(*cols).where(Reading.asset_id == asset_id, Reading.ts <= end,
                                         Reading.ts > end - timedelta(minutes=minutes))).one()
    if any(v is not None for v in row):
        return dict(zip(METRICS, row))
    last = db.scalar(select(Reading).where(Reading.asset_id == asset_id, Reading.ts <= end)
                     .order_by(Reading.ts.desc(), Reading.id.desc()).limit(1))
    return _values(last) if last else None


def live_features(db, asset_id: str):
    """(feature row, now values, latest reading time) for one machine, or None."""
    from app.db.models import Reading

    latest = db.scalar(select(Reading).where(Reading.asset_id == asset_id)
                       .order_by(Reading.ts.desc(), Reading.id.desc()).limit(1))
    if latest is None:
        return None
    now = _values(latest)   # newest reading: a fault shows up at once
    past = {}
    for lag, hours in LAGS_H.items():
        values = _window_mean(db, asset_id, latest.ts - timedelta(hours=hours))
        if values:
            past[lag] = values
    return feature_row(asset_id, now, past), now, latest.ts


def _aware(ts: datetime) -> datetime:
    return ts if ts.tzinfo else ts.replace(tzinfo=timezone.utc)


def predict_asset(db, asset_id: str, forecast_points: list[dict] | None = None) -> dict | None:
    models = load_models()
    built = live_features(db, asset_id)
    if built is None:
        return None
    row, now_values, data_ts = built
    x = to_frame([row])
    prob = float(models["failure"].predict_proba(x)[0, 1])
    rul = float(np.clip(models["rul"].predict(x)[0], 0, config.RUL_CAP_H))
    risk = risk_level(prob, rul, models["threshold"])
    reasons = top_reasons(models["failure"], row, now_values, asset_id) if prob >= 0.05 else []
    if not reasons:
        reasons = [{"feature": None, "impact": 0.0, "text": "All readings close to normal"}]
    rec = recommend(asset_id, risk, rul if rul < config.RUL_CAP_H else None,
                    [r for r in reasons if r["feature"]], forecast_points)
    data_ts = _aware(data_ts)
    return {
        "asset_id": asset_id,
        "failure_prob": round(prob, 4),
        "failure_prob_pct": round(prob * 100, 1),
        "will_fail_24h": prob >= models["threshold"],
        "rul_hours": round(rul, 1),
        "rul_capped": rul >= config.RUL_CAP_H - 0.5,
        "risk": risk,
        "top_reasons": reasons,
        "recommendation": rec,
        "model_version": models["version"],
        "ts": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "data_as_of": data_ts.isoformat(timespec="seconds"),
        "stale": datetime.now(timezone.utc) - data_ts > STALE_AFTER,
    }


def _forecast_points() -> list[dict] | None:
    try:
        from ml.forecasting.service import get_energy_forecast

        return get_energy_forecast(72)["points"]
    except Exception:
        return None


def predict_all(db) -> list[dict]:
    points = _forecast_points()
    out = [p for a in config.MACHINES if (p := predict_asset(db, a, points))]
    return sorted(out, key=lambda p: -p["failure_prob"])


def refresh_predictions() -> list[dict]:
    """Scheduler job: predict every machine, store, prune old rows."""
    from app.db.models import Prediction
    from app.db.session import SessionLocal

    with SessionLocal() as db:
        predictions = predict_all(db)
        for p in predictions:
            db.add(Prediction(asset_id=p["asset_id"], failure_prob=p["failure_prob"],
                              rul_hours=p["rul_hours"], risk_level=p["risk"],
                              top_reasons=p["top_reasons"],
                              recommendation=json.dumps(p["recommendation"]),
                              model_version=p["model_version"]))
        db.execute(delete(Prediction).where(Prediction.ts < datetime.now(timezone.utc) - KEEP_HISTORY))
        db.commit()
    return predictions
