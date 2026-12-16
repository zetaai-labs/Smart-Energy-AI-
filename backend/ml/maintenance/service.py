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
from ml.maintenance import limits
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
    """(feature row, model values, newest raw values, latest reading time) or None.

    The model sees the 5-minute mean (it was trained on hourly means; one noisy reading
    must not raise an alarm). The safety limits check the newest raw reading, so a
    sudden fault still shows at once."""
    from app.db.models import Reading

    latest = db.scalar(select(Reading).where(Reading.asset_id == asset_id)
                       .order_by(Reading.ts.desc(), Reading.id.desc()).limit(1))
    if latest is None:
        return None
    raw = _values(latest)
    smooth = _window_mean(db, asset_id, latest.ts) or raw
    past = {}
    for lag, hours in LAGS_H.items():
        values = _window_mean(db, asset_id, latest.ts - timedelta(hours=hours))
        if values:
            past[lag] = values
    return feature_row(asset_id, smooth, past), smooth, raw, latest.ts


def _aware(ts: datetime) -> datetime:
    return ts if ts.tzinfo else ts.replace(tzinfo=timezone.utc)


def predict_asset(db, asset_id: str, forecast_points: list[dict] | None = None) -> dict | None:
    models = load_models()
    built = live_features(db, asset_id)
    if built is None:
        return None
    row, now_values, raw_values, data_ts = built
    x = to_frame([row])
    model_prob = float(models["failure"].predict_proba(x)[0, 1])
    model_rul = float(np.clip(models["rul"].predict(x)[0], 0, config.RUL_CAP_H))
    # hard safety limits run alongside the model (a sudden fault has no trend to learn from)
    prob, rul, breached = limits.apply(asset_id, model_prob, model_rul, raw_values)
    risk = risk_level(prob, rul, models["threshold"])
    reasons = top_reasons(models["failure"], row, now_values, asset_id) if model_prob >= 0.05 else []
    if breached:  # limit reasons first; feature name keeps the recommendation mapping
        # shown as the strongest push on the "Why?" chart (SHAP impacts are log-odds)
        top = max([r["impact"] for r in reasons] + [0.5]) + 0.5
        limit_reasons = [{"feature": f"{b['metric']}_dev", "impact": round(top, 3), "text": b["text"],
                          "kind": "safety limit"} for b in breached]
        seen = {b["metric"] for b in breached}
        reasons = limit_reasons + [r for r in reasons if r["feature"].rsplit("_", 1)[0] not in seen]
        reasons = reasons[:3]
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
        "decided_by": "safety limit" if breached and prob > model_prob else "model",
        "model_failure_prob": round(model_prob, 4),
        "limit_breaches": [{k: b[k] for k in ("metric", "level", "value", "limit")} for b in breached],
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
