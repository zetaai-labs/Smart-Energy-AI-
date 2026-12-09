"""Serve the energy forecast: GET /api/forecast/energy and the Copilot's get_forecast tool.

The Prophet model is loaded once; forecasts are cached for 10 minutes (the scheduler
refreshes them hourly, Day 7).
"""
from __future__ import annotations

import json
import threading
import time
from datetime import datetime, timedelta, timezone

import pandas as pd

from ml import config

CACHE_SECONDS = 600
_lock = threading.Lock()
_model = None
_cache: dict[int, tuple[float, dict]] = {}


class ForecastNotReady(RuntimeError):
    pass


def _load_model():
    global _model
    if _model is None:
        if not config.FORECAST_MODEL.exists():
            raise ForecastNotReady("Energy model not trained. Run: python -m ml.forecasting.train")
        from prophet.serialize import model_from_json

        from ml.forecasting.train import quiet_prophet

        quiet_prophet()
        _model = model_from_json(config.FORECAST_MODEL.read_text())
    return _model


def reload() -> None:
    """Drop the loaded model + cache (after retraining)."""
    global _model
    with _lock:
        _model = None
        _cache.clear()


def _metrics() -> dict:
    if config.METRICS_FILE.exists():
        return json.loads(config.METRICS_FILE.read_text()).get("forecast", {})
    return {}


def _peak_windows(points: list[dict], threshold: float) -> list[dict]:
    windows, current = [], None
    for p in points:
        if p["yhat_upper"] > threshold:
            if current is None:
                current = {"start": p["ds"], "end": p["ds"], "max_kw": p["yhat_upper"]}
            else:
                current["end"], current["max_kw"] = p["ds"], max(current["max_kw"], p["yhat_upper"])
        elif current is not None:
            windows.append(current)
            current = None
    if current is not None:
        windows.append(current)
    for w in windows:
        w["max_kw"] = round(w["max_kw"], 1)
        w["message"] = (f"Peak load up to {w['max_kw']:.0f} kW expected "
                        f"{w['start'][5:16].replace('T', ' ')}–{w['end'][11:16]} UTC. "
                        "Shift flexible loads (SOP-EN-01).")
    return windows


def _actuals(hours: int = 48) -> tuple[list[dict], str]:
    from ml.forecasting.data import history_from_db

    series = history_from_db(days=7)
    if series is not None:
        tail = series.iloc[-hours:]
        return [{"ds": t.isoformat(), "y": round(float(v), 1)} for t, v in tail.items()], "database"
    recent = config.MODELS_DIR / "energy_recent.json"
    data = json.loads(recent.read_text())[-hours:] if recent.exists() else []
    return data, "simulated history"


def get_energy_forecast(horizon_hours: int = 168) -> dict:
    horizon_hours = max(1, min(int(horizon_hours), 24 * 14))
    with _lock:
        hit = _cache.get(horizon_hours)
        if hit and time.time() - hit[0] < CACHE_SECONDS:
            return hit[1]

    model = _load_model()
    start = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0) + timedelta(hours=1)
    future = pd.DataFrame({"ds": pd.date_range(start, periods=horizon_hours, freq="h").tz_convert(None)})
    fc = model.predict(future)
    points = [
        {"ds": ds.strftime("%Y-%m-%dT%H:%M:%SZ"), "yhat": round(float(y), 1),
         "yhat_lower": round(float(lo), 1), "yhat_upper": round(float(hi), 1)}
        for ds, y, lo, hi in zip(fc["ds"], fc["yhat"], fc["yhat_lower"], fc["yhat_upper"])
    ]
    metrics = _metrics()
    threshold = metrics.get("peak_threshold_kw") or max(p["yhat"] for p in points)
    peak = max(points, key=lambda p: p["yhat"])
    energy_kwh = sum(p["yhat"] for p in points)   # 1-hour steps: kW x 1 h
    actual, actual_source = _actuals()
    result = {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "horizon_hours": horizon_hours,
        "unit": "kW",
        "points": points,
        "actual": actual,
        "actual_source": actual_source,
        "peak_threshold_kw": threshold,
        "peak_warnings": _peak_windows(points, threshold),
        "summary": {
            "avg_kw": round(energy_kwh / len(points), 1),
            "peak_kw": peak["yhat"],
            "peak_at": peak["ds"],
            "energy_kwh": round(energy_kwh),
            "cost_inr": round(energy_kwh * config.TARIFF_INR_PER_KWH),
            "tariff_inr_per_kwh": config.TARIFF_INR_PER_KWH,
        },
        "mape": metrics.get("mape_7d_holdout_pct"),
        "mape_note": "MAPE on a 7-day holdout at training time",
        "model_version": metrics.get("version"),
        "data_source": metrics.get("data_source"),
    }
    with _lock:
        _cache[horizon_hours] = (time.time(), result)
    return result
