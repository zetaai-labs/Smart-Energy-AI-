"""Run-to-failure training data for predictive maintenance.

Why not only data/history.csv? The team simulator's history is 7 days with ~11 fault
events that develop in ~3 hours. A "fail in the next 24 h" model needs many failures that
build up over days, like real bearing wear. This generator uses the SAME baselines and
fault signatures as the simulator, but simulates a year per machine:

    healthy (5-25 days) -> degradation (2-7 days, accelerating) -> FAILURE -> repair (4-12 h)

Healthy periods also contain harmless "nuisance" events (short load bumps, sensor noise
bursts) so the model learns not to alarm on every blip. data/history.csv is then used as
an independent check (ml/maintenance/train.py).

Every hour has labels: rul_hours (hours to the next failure) and fail_24h.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from ml import config
from ml.features import METRICS

# Effect of each fault at full degradation (h = 1), as a fraction of the normal value.
FAULT_SIGNATURES = {
    "pump": {
        "bearing_wear": {"vibration": 2.5, "temperature": 0.22, "power_kw": 0.08},
        "cavitation": {"pressure": -0.20, "flow_rate": -0.25, "vibration": 1.2, "temperature": 0.12, "power_kw": 0.05},
        "overheating": {"temperature": 0.40, "power_kw": 0.06},
    },
    "compressor": {
        "bearing_wear": {"vibration": 2.0, "temperature": 0.15, "power_kw": 0.08},
        "surge": {"pressure": -0.15, "flow_rate": -0.25, "vibration": 1.5, "temperature": 0.12, "power_kw": 0.06},
        "overheating": {"temperature": 0.30, "power_kw": 0.05},
    },
    "heat_exchanger": {
        "fouling": {"temperature": 0.045, "pressure": -0.10, "flow_rate": -0.08, "power_kw": 0.06},
        "overheating": {"temperature": 0.09, "power_kw": 0.12},
    },
    "motor": {
        "bearing_wear": {"vibration": 2.5, "temperature": 0.30, "power_kw": 0.10},
        "overheating": {"temperature": 0.40, "power_kw": 0.08},
    },
}

# How early each sensor reacts as health h goes 0 -> 1 (effect ~ h ** onset). As on real
# machines, vibration and pressure/flow change early; temperature is a LATE indicator, so
# a machine with high vibration but normal temperature is already at risk.
ONSET = {"vibration": 0.6, "pressure": 0.8, "flow_rate": 0.8, "power_kw": 1.2, "temperature": 2.0}

NOISE = {"temperature": 0.006, "pressure": 0.006, "flow_rate": 0.008, "vibration": 0.03, "power_kw": 0.01}


def simulate_machine(asset_id: str, days: int = 365, seed: int = 0,
                     start: str = "2025-01-01") -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    base = config.BASELINES[asset_id]
    kind = base["type"]
    hours = days * 24
    index = pd.date_range(start, periods=hours, freq="h", tz="UTC")

    health = np.zeros(hours)          # 0 = healthy, 1 = failed
    rul = np.full(hours, np.nan)      # hours to next failure
    fault = np.array(["normal"] * hours, dtype=object)
    running = np.ones(hours, dtype=bool)
    effect = {m: np.zeros(hours) for m in METRICS}

    t = 0
    while t < hours:
        healthy_h = int(rng.uniform(5, 25) * 24)
        degrade_h = int(rng.uniform(2, 7) * 24)
        repair_h = int(rng.uniform(4, 12))
        mode = rng.choice(list(FAULT_SIGNATURES[kind]))
        strength = rng.uniform(0.6, 1.4)     # not every failure looks equally strong
        shape = rng.uniform(1.5, 3.0)        # degradation accelerates towards failure
        fail_at = t + healthy_h + degrade_h

        for h in range(t, min(fail_at, hours)):
            rul[h] = fail_at - h
            if h >= t + healthy_h:
                progress = (h - t - healthy_h) / degrade_h
                health[h] = progress ** shape
                fault[h] = mode
                for metric, size in FAULT_SIGNATURES[kind][mode].items():
                    effect[metric][h] += size * strength * health[h] ** ONSET[metric]
        for h in range(fail_at, min(fail_at + repair_h, hours)):
            running[h] = False   # machine stopped for repair: no readings
        t = fail_at + repair_h

    # Nuisance events: 1-4 h bumps that are NOT failures (load changes, sensor noise)
    for _ in range(int(days / 4)):
        at = int(rng.integers(0, hours - 5))
        metric = rng.choice(["temperature", "power_kw", "vibration", "pressure"])
        length = int(rng.integers(1, 5))
        effect[metric][at:at + length] += rng.uniform(0.04, 0.12) * rng.choice([-1, 1])

    daily = np.sin(2 * np.pi * (np.arange(hours) % 24 - 9) / 24)   # load peaks mid-afternoon
    weekly = np.where(index.dayofweek >= 5, -0.03, 0.0)              # quieter weekends
    data = {}
    for m in METRICS:
        normal = base.get(m)
        if normal is None:
            data[m] = np.full(hours, np.nan)
            continue
        load = 1 + 0.012 * daily + (weekly if m in ("power_kw", "flow_rate") else 0)
        noise = rng.normal(0, NOISE[m], hours)
        data[m] = normal * (load + effect[m] + noise)

    df = pd.DataFrame(data, index=index)
    df["asset_id"] = asset_id
    df["fault_mode"] = fault
    df["health"] = health
    df["rul_hours"] = rul
    df["fail_24h"] = (rul <= config.FAILURE_HORIZON_H).astype(int)
    return df[running].dropna(subset=["rul_hours"])  # drop repair hours + tail after last failure


def simulate_plant(days: int = 365, seed: int = 42) -> pd.DataFrame:
    frames = [simulate_machine(a, days, seed + i) for i, a in enumerate(config.MACHINES)]
    return pd.concat(frames)
