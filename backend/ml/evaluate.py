"""Live forecast check (Day 9): MAPE of the deployed Prophet model against the plant's
real hourly power from the database over the last 7 days.

Only hours where every machine reported count. With fewer than MIN_HOURS such hours the
check is skipped and the training-time 7-day holdout MAPE is the number to quote.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

import numpy as np
import pandas as pd

from ml import config

MIN_HOURS = 24


def db_hourly_power(days: int = 7) -> pd.Series:
    """Plant hourly power (sum of machine hourly means), complete hours only."""
    from sqlalchemy import select

    from app.db.models import Reading
    from app.db.session import SessionLocal

    since = datetime.now(timezone.utc) - timedelta(days=days)
    with SessionLocal() as db:
        rows = db.execute(
            select(Reading.asset_id, Reading.ts, Reading.power_kw)
            .where(Reading.asset_id.in_(config.MACHINES), Reading.ts >= since,
                   Reading.power_kw.is_not(None))
        ).all()
    if not rows:
        return pd.Series(dtype=float)
    df = pd.DataFrame(rows, columns=["asset_id", "ts", "power_kw"])
    df["ts"] = pd.to_datetime(df["ts"], utc=True)
    hourly = df.groupby(["asset_id", pd.Grouper(key="ts", freq="h")])["power_kw"].mean().unstack(0)
    hourly = hourly.reindex(columns=config.MACHINES).dropna(how="any")
    now_hour = pd.Timestamp.now(tz="UTC").floor("h")
    hourly = hourly[hourly.index < now_hour]          # drop the unfinished hour
    return hourly.sum(axis=1)


def forecast_live_check(days: int = 7) -> dict:
    actual = db_hourly_power(days)
    base = {"window_days": days, "hours_compared": int(len(actual)), "min_hours": MIN_HOURS,
            "checked_at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
    if len(actual) < MIN_HOURS:
        return {**base, "status": "not enough data", "mape_pct": None, "coverage_pct": None,
                "note": f"Needs {MIN_HOURS}+ complete hours of readings from all 5 machines; "
                        "quote the 7-day holdout MAPE instead."}
    from ml.forecasting.service import _load_model

    model = _load_model()
    future = pd.DataFrame({"ds": actual.index.tz_convert(None)})
    pred = model.predict(future)
    y = actual.to_numpy()
    mape = float(np.mean(np.abs((y - pred["yhat"].to_numpy()) / y)) * 100)
    inside = (y >= pred["yhat_lower"].to_numpy()) & (y <= pred["yhat_upper"].to_numpy())
    return {**base, "status": "ok", "mape_pct": round(mape, 2),
            "coverage_pct": round(float(inside.mean() * 100), 1),
            "note": "Deployed model vs database readings (live plant data or simulator)."}
