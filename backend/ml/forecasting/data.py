"""Hourly plant power (kW) history for the energy forecast.

Uses real readings from the database when there are at least MIN_DAYS of them;
otherwise a simulated history built from the same asset baselines (daily load cycle,
quieter weekends, slow drift, noise and occasional spikes). The source is reported in
the API (`data_source`) so nobody mistakes simulated history for plant data.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

import numpy as np
import pandas as pd

from ml import config

MIN_DAYS = 14


def plant_base_kw() -> float:
    return sum(config.BASELINES[a]["power_kw"] for a in config.MACHINES)


def simulated_history(days: int = 90, seed: int = 11, end: datetime | None = None) -> pd.Series:
    rng = np.random.default_rng(seed)
    end = (end or datetime.now(timezone.utc)).replace(minute=0, second=0, microsecond=0)
    index = pd.date_range(end=end, periods=days * 24, freq="h")
    hour = index.hour.to_numpy()
    daily = 0.06 * np.sin(2 * np.pi * (hour - 9) / 24) + 0.025 * np.sin(4 * np.pi * (hour - 6) / 24)
    weekly = np.where(index.dayofweek >= 5, -0.07, 0.0) + np.where(index.dayofweek == 0, 0.02, 0.0)
    drift = np.linspace(-0.02, 0.02, len(index))
    noise = rng.normal(0, 0.012, len(index))
    load = plant_base_kw() * (1 + daily + weekly + drift + noise)
    for at in rng.integers(0, len(index) - 3, size=days // 10):   # energy spikes
        load[at:at + rng.integers(1, 4)] *= 1 + rng.uniform(0.05, 0.12)
    return pd.Series(load, index=index, name="y")


def history_from_db(days: int = 60) -> pd.Series | None:
    """Sum of per-machine hourly mean power. None if the DB has too little history."""
    try:
        from sqlalchemy import select

        from app.db.models import Reading
        from app.db.session import SessionLocal
    except Exception:
        return None
    since = datetime.now(timezone.utc) - timedelta(days=days)
    with SessionLocal() as db:
        rows = db.execute(
            select(Reading.asset_id, Reading.ts, Reading.power_kw)
            .where(Reading.asset_id.in_(config.MACHINES), Reading.ts >= since, Reading.power_kw.is_not(None))
        ).all()
    if not rows:
        return None
    df = pd.DataFrame(rows, columns=["asset_id", "ts", "power_kw"])
    df["ts"] = pd.to_datetime(df["ts"], utc=True)
    hourly = df.groupby(["asset_id", pd.Grouper(key="ts", freq="h")])["power_kw"].mean().unstack(0)
    hourly = hourly.dropna(how="any")   # only hours where every machine reported
    if len(hourly) < MIN_DAYS * 24:
        return None
    return hourly.sum(axis=1).rename("y")


def load_history() -> tuple[pd.Series, str]:
    series = history_from_db()
    if series is not None:
        return series, "database readings"
    return simulated_history(), "simulated history (database has < 14 days of readings)"
