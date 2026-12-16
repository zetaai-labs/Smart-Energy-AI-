"""Background ML jobs (Day 7), started from the FastAPI lifespan:

- every 60 s: predict all machines and store them in the `predictions` table
- every hour: refresh the energy forecast cache and the live forecast check

Turn off with ML_SCHEDULER=false (tests do). Jobs never run twice at once and a failing
job only logs: the API keeps serving on-demand predictions either way.
"""
from __future__ import annotations

import logging
import os
import time
from datetime import datetime, timedelta, timezone

logger = logging.getLogger("petrosense.ml.scheduler")

PREDICT_EVERY_S = int(os.getenv("ML_PREDICT_EVERY_S") or 60)
FORECAST_EVERY_S = int(os.getenv("ML_FORECAST_EVERY_S") or 3600)

_scheduler = None
status: dict = {"enabled": False, "started_at": None, "jobs": {}, "startup": {}}


def enabled() -> bool:
    return os.getenv("ML_SCHEDULER", "true").lower() not in ("0", "false", "no")


def _record(name: str, started: float, ok: bool, detail: str = "") -> None:
    job = status["jobs"].setdefault(name, {"runs": 0, "failures": 0})
    job["runs"] += 1
    job["failures"] += 0 if ok else 1
    job["last_run"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    job["last_ok"] = ok
    job["last_seconds"] = round(time.perf_counter() - started, 2)
    job["last_detail"] = detail


def predictions_job() -> None:
    started = time.perf_counter()
    try:
        from ml.maintenance.service import refresh_predictions

        preds = refresh_predictions()
        worst = preds[0] if preds else None
        _record("predictions", started, True,
                f"{len(preds)} machines" + (f", highest {worst['asset_id']} {worst['failure_prob_pct']}%" if worst else ""))
    except Exception as exc:  # noqa: BLE001
        logger.warning("prediction refresh failed: %s", exc)
        _record("predictions", started, False, f"{type(exc).__name__}: {exc}")


def forecast_job() -> None:
    started = time.perf_counter()
    try:
        from ml import evaluate
        from ml.forecasting import service as forecast

        with forecast._lock:
            forecast._cache.clear()
        forecast.get_energy_forecast(168)
        status["forecast_live_check"] = evaluate.forecast_live_check()
        _record("forecast", started, True, f"live check: {status['forecast_live_check']['status']}")
    except Exception as exc:  # noqa: BLE001
        logger.warning("forecast refresh failed: %s", exc)
        _record("forecast", started, False, f"{type(exc).__name__}: {exc}")


def load_models() -> dict:
    """Load every model once at startup and time it (Day 12 check)."""
    info = {}
    for name, loader in (("maintenance", "ml.maintenance.service:load_models"),
                         ("forecast", "ml.forecasting.service:_load_model")):
        started = time.perf_counter()
        try:
            module, func = loader.split(":")
            getattr(__import__(module, fromlist=[func]), func)()
            info[name] = {"loaded": True, "seconds": round(time.perf_counter() - started, 2)}
        except Exception as exc:  # noqa: BLE001
            info[name] = {"loaded": False, "error": f"{type(exc).__name__}: {exc}"}
    status["startup"] = info
    logger.info("ML models at startup: %s", info)
    return info


def _first_run() -> None:
    load_models()
    predictions_job()
    forecast_job()


def start() -> bool:
    global _scheduler
    if not enabled():
        logger.info("ML scheduler disabled (ML_SCHEDULER=false)")
        return False
    try:
        from apscheduler.schedulers.background import BackgroundScheduler
    except ImportError:
        logger.warning("apscheduler not installed: pip install -r requirements-ml.txt")
        return False
    _scheduler = BackgroundScheduler(timezone="UTC", job_defaults={"coalesce": True, "max_instances": 1})
    now = datetime.now(timezone.utc)
    # models load in the background, so the API (and /health) answers at once
    _scheduler.add_job(_first_run, "date", run_date=now, id="startup")
    _scheduler.add_job(predictions_job, "interval", seconds=PREDICT_EVERY_S, id="predictions",
                       next_run_time=now + timedelta(seconds=PREDICT_EVERY_S))
    _scheduler.add_job(forecast_job, "interval", seconds=FORECAST_EVERY_S, id="forecast",
                       next_run_time=now + timedelta(seconds=FORECAST_EVERY_S))
    _scheduler.start()
    status.update(enabled=True, started_at=now.isoformat(timespec="seconds"),
                  intervals_s={"predictions": PREDICT_EVERY_S, "forecast": FORECAST_EVERY_S})
    logger.info("ML scheduler started: predictions every %ss, forecast every %ss",
                PREDICT_EVERY_S, FORECAST_EVERY_S)
    return True


def stop() -> None:
    global _scheduler
    if _scheduler is not None:
        _scheduler.shutdown(wait=False)
        _scheduler = None
        status["enabled"] = False
