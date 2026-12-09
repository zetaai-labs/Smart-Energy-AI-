"""Predictive-maintenance features: ONE definition used by training and live serving.

For each sensor m with a normal value:
    m_dev  : (now - normal) / normal          how far from normal right now
    m_d1h  : (now - value 1 h ago) / normal   short-term change
    m_d6h  : (now - value 6 h ago) / normal   trend (bearing wear shows here)
    m_d24h : (now - value 24 h ago) / normal  slow drift
plus a one-hot asset type. Everything is relative to the asset's normal value, so one
model works for pumps, the compressor, the heater and the motor.
A sensor the machine doesn't have is 0. Unknown values (no history yet, e.g. just
after start-up or a demo injection) are NaN: XGBoost and the Random Forest handle NaN
natively, and training includes rows with hidden history so the models learn that case.
"""
from __future__ import annotations

import numpy as np

from ml import config

METRICS = ["temperature", "vibration", "power_kw", "pressure", "flow_rate"]
LAGS_H = {"d1h": 1, "d6h": 6, "d24h": 24}

FEATURES = (
    [f"{m}_dev" for m in METRICS]
    + [f"{m}_{lag}" for m in METRICS for lag in LAGS_H]
    + [f"type_{t}" for t in config.ASSET_TYPES]
)


def feature_row(asset_id: str, now: dict, past: dict[str, dict]) -> dict:
    """now: {metric: value}; past: {"d1h": {metric: value}, ...}. Returns {feature: float}."""
    base = config.BASELINES[asset_id]
    row = {}
    for m in METRICS:
        normal, value = base.get(m), now.get(m)
        if normal in (None, 0):          # sensor not fitted on this machine
            row[f"{m}_dev"] = 0.0
            for lag in LAGS_H:
                row[f"{m}_{lag}"] = 0.0
            continue
        ok = value is not None and not np.isnan(value)
        row[f"{m}_dev"] = (value - normal) / normal if ok else np.nan
        for lag in LAGS_H:
            old = past.get(lag, {}).get(m)
            known = ok and old is not None and not np.isnan(old)
            row[f"{m}_{lag}"] = (value - old) / normal if known else np.nan
    for t in config.ASSET_TYPES:
        row[f"type_{t}"] = 1.0 if base["type"] == t else 0.0
    return row


def frame_features(df, asset_id: str):
    """Vectorised version for an hourly DataFrame (one asset, index = hourly time,
    columns = METRICS). Returns a DataFrame with FEATURES columns."""
    import pandas as pd

    base = config.BASELINES[asset_id]
    out = pd.DataFrame(index=df.index)
    for m in METRICS:
        normal = base.get(m)
        if normal in (None, 0) or m not in df:
            out[f"{m}_dev"] = 0.0
            for lag in LAGS_H:
                out[f"{m}_{lag}"] = 0.0
            continue
        v = df[m]
        out[f"{m}_dev"] = (v - normal) / normal
        for lag, hours in LAGS_H.items():
            out[f"{m}_{lag}"] = (v - v.shift(hours)) / normal   # NaN = no history
    for t in config.ASSET_TYPES:
        out[f"type_{t}"] = 1.0 if base["type"] == t else 0.0
    return out[FEATURES].astype(float)


def to_frame(rows: list[dict]):
    """Rows -> DataFrame with the model's column names (avoids sklearn warnings)."""
    import pandas as pd

    return pd.DataFrame(rows, columns=FEATURES).astype(float)


def describe(feature: str, value: float, now: dict | None = None, asset_id: str | None = None) -> str:
    """Plain words for one feature, e.g. 'vibration up 22% in 6 h'."""
    metric, kind = feature.rsplit("_", 1)
    if metric.startswith("type"):
        return f"machine type ({kind})"
    name = config.METRIC_NAMES.get(metric, metric)
    pct = abs(value) * 100
    direction = "up" if value > 0 else "down"
    if kind == "dev":
        where = "above" if value > 0 else "below"
        text = f"{name} {pct:.0f}% {where} normal"
        if now and asset_id and now.get(metric) is not None:
            normal = config.BASELINES[asset_id].get(metric)
            text += f" ({now[metric]:.1f} vs {normal:g} {config.UNITS[metric]})"
        return text
    hours = {"d1h": "1 h", "d6h": "6 h", "d24h": "24 h"}[kind]
    return f"{name} {direction} {pct:.0f}% in {hours}"
