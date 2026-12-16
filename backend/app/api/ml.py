"""Model information for the dashboard and model management (Day 8-9).

GET  /api/ml/metrics   model cards: versions, accuracy/F1/precision/recall/AUC, RUL MAE,
                       forecast MAPE (holdout + live check), AI4I public-data baseline
GET  /api/ml/status    scheduler jobs, model load times
POST /api/ml/retrain   manager only: retrain in the background, then hot-swap the models
GET  /api/ml/retrain   progress of the last retrain
"""
from __future__ import annotations

import json
import logging
import threading
import time
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.core.security import require_role

router = APIRouter(prefix="/api/ml", tags=["ml models"])
logger = logging.getLogger("petrosense.ml.api")

LIVE_CHECK_SECONDS = 600
_live: dict = {}
_retrain_lock = threading.Lock()
retrain_state: dict = {"status": "idle"}


def _read_json(path) -> dict:
    try:
        return json.loads(path.read_text())
    except (OSError, ValueError):
        return {}


def _ai4i() -> dict:
    from ml import config

    data = _read_json(config.MODELS_DIR / "ai4i_metrics.json") or \
        _read_json(config.BACKEND_DIR / "models" / "ai4i_metrics.json")
    if not data:
        return {"available": False, "how": "python -m ml.maintenance.ai4i_baseline"}
    base, eda = data.get("baseline", {}), data.get("eda", {})
    return {"available": True, "dataset": data.get("dataset"), "created_at": data.get("created_at"),
            "rows": eda.get("rows"), "failure_rate_pct": eda.get("failure_rate_pct"),
            "split": base.get("split"), "best": base.get("best"), "models": base.get("models")}


def _live_check() -> dict:
    from ml import scheduler

    if scheduler.status.get("forecast_live_check"):
        return scheduler.status["forecast_live_check"]
    hit = _live.get("check")
    if hit and time.time() - hit[0] < LIVE_CHECK_SECONDS:
        return hit[1]
    try:
        from ml.evaluate import forecast_live_check

        check = forecast_live_check()
    except Exception as exc:  # noqa: BLE001
        check = {"status": "unavailable", "mape_pct": None, "note": f"{type(exc).__name__}: {exc}"}
    _live["check"] = (time.time(), check)
    return check


def _pick(d: dict, *keys) -> dict:
    return {k: d.get(k) for k in keys}


@router.get("/metrics")
def ml_metrics():
    from ml import config
    from ml.maintenance import limits

    metrics = _read_json(config.METRICS_FILE)
    if not metrics:
        raise HTTPException(503, "Models not trained: python -m ml.maintenance.train && python -m ml.forecasting.train")
    m, f = metrics.get("maintenance", {}), metrics.get("forecast", {})
    fm = m.get("failure_model", {})
    chosen = fm.get("chosen", "xgboost")
    comparison = fm.get("comparison", {})
    keys = ("threshold", "accuracy", "precision", "recall", "f1", "roc_auc")
    return {
        "maintenance": {
            "version": m.get("version"),
            "trained_at": m.get("trained_at"),
            "training_data": m.get("training_data"),
            "feature_count": len(m.get("features", [])),
            "failure_model": {"algorithm": chosen, **_pick(comparison.get(chosen, {}), *keys),
                              "events": comparison.get(chosen, {}).get("events"),
                              "no_history": comparison.get(chosen, {}).get("no_history")},
            "compared_with": {name: _pick(v, *keys) for name, v in comparison.items() if name != chosen},
            "rul_model": {"algorithm": "random_forest", **m.get("rul_model", {})},
            "safety_limits": {"source": "SOP-SF-01", "critical": limits.CRITICAL,
                              "warning_fraction": limits.WARNING_FRACTION,
                              "floors": {k: {"min_prob": p, "max_rul_h": r} for k, (p, r) in limits.FLOORS.items()}},
            "train_seconds": m.get("train_seconds"),
        },
        "forecast": {
            **_pick(f, "version", "trained_at", "data_source", "history_hours", "interval_width_pct",
                    "interval_coverage_pct", "peak_threshold_kw", "train_seconds"),
            "algorithm": "prophet",
            "mape_7d_holdout_pct": f.get("mape_7d_holdout_pct"),
            "mape_target_pct": 10,
            "live_check": _live_check(),
        },
        "ai4i_baseline": _ai4i(),
    }


@router.get("/status")
def ml_status():
    from ml import scheduler

    return {"scheduler": {k: v for k, v in scheduler.status.items() if k != "forecast_live_check"},
            "retrain": retrain_state}


class RetrainRequest(BaseModel):
    target: Literal["all", "maintenance", "forecast"] = "all"


def _run_retrain(target: str) -> dict:
    """Train, save, then hot-swap the loaded models and drop the caches."""
    result = {}
    if target in ("all", "maintenance"):
        from ml.maintenance import service, train

        report = train.train()
        service.load_models(force=True)
        xgb = report["failure_model"]["comparison"]["xgboost"]
        result["maintenance"] = {"version": report["version"], "f1": xgb["f1"], "roc_auc": xgb["roc_auc"],
                                 "rul_mae_h": report["rul_model"]["mae_h_all"]}
    if target in ("all", "forecast"):
        from ml.forecasting import service as fservice
        from ml.forecasting import train as ftrain

        report = ftrain.train()
        fservice.reload()
        result["forecast"] = {"version": report["version"], "mape_pct": report["mape_7d_holdout_pct"],
                              "data_source": report["data_source"]}
    from app.api import maintenance as maintenance_api

    with maintenance_api._lock:
        maintenance_api._cache.clear()
    _live.clear()
    return result


def _retrain_thread(target: str, by: str) -> None:
    started = time.perf_counter()
    try:
        result = _run_retrain(target)
        retrain_state.update(status="done", result=result)
        logger.info("retrain %s done by user %s: %s", target, by, result)
    except Exception as exc:  # noqa: BLE001
        logger.exception("retrain failed")
        retrain_state.update(status="failed", error=f"{type(exc).__name__}: {exc}")
    finally:
        retrain_state.update(finished_at=datetime.now(timezone.utc).isoformat(timespec="seconds"),
                             seconds=round(time.perf_counter() - started, 1))
        _retrain_lock.release()


@router.post("/retrain", status_code=202)
def ml_retrain(body: RetrainRequest | None = None, claims: dict = Depends(require_role("manager"))):
    target = (body or RetrainRequest()).target
    if not _retrain_lock.acquire(blocking=False):
        raise HTTPException(409, "A retrain is already running")
    retrain_state.clear()
    retrain_state.update(status="running", target=target, requested_by=claims.get("sub"),
                         started_at=datetime.now(timezone.utc).isoformat(timespec="seconds"))
    threading.Thread(target=_retrain_thread, args=(target, claims.get("sub")),
                     name="ml-retrain", daemon=True).start()
    return retrain_state


@router.get("/retrain")
def ml_retrain_status():
    return retrain_state
