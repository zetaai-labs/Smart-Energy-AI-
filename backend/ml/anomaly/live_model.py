"""Isolation Forest that works on LIVE database readings.

The first Isolation Forest (isolation_forest.py) used history.csv columns such as
pressure_bar and rpm, which live readings do not have. This one uses only the sensors
the database stores, as % difference from each asset's normal value, plus flow loss
for pipelines. One model per asset type, saved to models/anomaly_if.joblib.

    python -m ml.anomaly.live_model        # train + evaluate + save
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import pandas as pd

from ml.anomaly.isolation_forest import calculate_anomaly_score

BACKEND_DIR = Path(__file__).resolve().parents[2]
HISTORY_CSV = BACKEND_DIR / "data" / "history.csv"
MODEL_FILE = BACKEND_DIR / "models" / "anomaly_if.joblib"
METRICS_FILE = BACKEND_DIR / "models" / "anomaly_metrics.json"

METRICS = ["temperature", "pressure", "flow_rate", "vibration", "power_kw"]
FEATURES = [f"{m}_dev" for m in METRICS] + ["flow_loss"]
CSV_TO_DB = {
    "temperature_c": "temperature", "pressure_bar": "pressure", "flow_rate_m3h": "flow_rate",
    "vibration_mms": "vibration", "power_kw": "power_kw",
    "inlet_flow_rate_m3h": "inlet_flow", "outlet_flow_rate_m3h": "outlet_flow",
}
ALARM_SCORE = 60        # Low severity starts here
ALARM_READINGS = 3      # ...and must last 3 readings in a row (cuts false alarms)


def _num(value) -> float | None:
    return None if value is None or pd.isna(value) else float(value)


def make_features(row: dict, baseline: dict) -> dict:
    """% difference from normal for each sensor (0 when the asset has no such sensor)."""
    out = {}
    for m in METRICS:
        normal, value = baseline.get(m), _num(row.get(m))
        out[f"{m}_dev"] = (value - normal) / normal if normal and value is not None else 0.0
    inlet, outlet = _num(row.get("inlet_flow")), _num(row.get("outlet_flow"))
    out["flow_loss"] = (inlet - outlet) / inlet if inlet and outlet is not None else 0.0
    return out


def _load_history(baselines: dict) -> pd.DataFrame:
    data = pd.read_csv(HISTORY_CSV).rename(columns=CSV_TO_DB)
    feats = pd.DataFrame([make_features(r, baselines[r["asset_id"]]) for r in data.to_dict("records")])
    data = pd.concat([data.reset_index(drop=True), feats], axis=1)
    data["ts"] = pd.to_datetime(data["timestamp"], utc=True)
    return data.sort_values(["asset_id", "ts"]).reset_index(drop=True)


def train(baselines: dict) -> tuple[dict, pd.DataFrame]:
    from sklearn.ensemble import IsolationForest

    data = _load_history(baselines)
    models = {}
    for asset_type, group in data.groupby("asset_type"):
        normal = group[group["is_anomaly"] == 0][FEATURES]
        model = IsolationForest(n_estimators=200, contamination=0.02, random_state=42).fit(normal)
        model.score_scale_ = abs(model.decision_function(normal).min()) or 1.0
        models[asset_type] = model
    return models, data


def evaluate(models: dict, data: pd.DataFrame) -> dict:
    """Per-reading precision/recall, plus false alarms per hour and detection delay
    with the 3-readings-in-a-row rule."""
    from sklearn.metrics import precision_score, recall_score

    data = data.copy()
    data["score"] = 0.0
    for asset_type, group in data.groupby("asset_type"):
        data.loc[group.index, "score"] = calculate_anomaly_score(models[asset_type], group[FEATURES]).values
    flag = data["score"] >= ALARM_SCORE
    alarm = data.groupby("asset_id")["score"].transform(lambda s: s.rolling(ALARM_READINGS).min()) >= ALARM_SCORE

    per_type = {}
    for asset_type, g in data.groupby("asset_type"):
        per_type[asset_type] = {
            "precision": round(float(precision_score(g["is_anomaly"], flag[g.index])), 3),
            "recall": round(float(recall_score(g["is_anomaly"], flag[g.index])), 3),
        }

    hours = (data["ts"].max() - data["ts"].min()).total_seconds() / 3600
    starts = alarm & ~alarm.groupby(data["asset_id"]).shift(1, fill_value=False)
    false_alarms = int((starts & (data["is_anomaly"] == 0)).sum())

    faults = data[data["is_anomaly"] == 1].copy()
    new_event = faults.groupby("asset_id")["ts"].diff() != pd.Timedelta(minutes=5)
    faults["event"] = new_event.cumsum()
    faults["alarm"] = alarm[faults.index]
    delays = [(g.loc[g["alarm"], "ts"].min() - g["ts"].min()).total_seconds() / 60
              for _, g in faults.groupby("event") if g["alarm"].any()]
    return {
        "per_asset_type": per_type,
        "fault_events": int(faults["event"].nunique()),
        "fault_events_caught": len(delays),
        "median_detection_delay_min": round(float(pd.Series(delays).median()), 1) if delays else None,
        "false_alarms_per_hour_whole_plant": round(false_alarms / hours, 3),
        "alarm_rule": f"score >= {ALARM_SCORE} for {ALARM_READINGS} readings in a row",
        "data": f"data/history.csv, {len(data)} rows, {hours:.0f} h",
    }


def save(models: dict, path: Path = MODEL_FILE) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(models, path, compress=3)


def load(path: Path = MODEL_FILE) -> dict:
    return joblib.load(path) if path.exists() else {}


def score_one(model, row: dict, baseline: dict) -> float:
    """Isolation Forest score 0-100 for one reading."""
    x = pd.DataFrame([make_features(row, baseline)])[FEATURES]
    return round(float(calculate_anomaly_score(model, x).iloc[0]), 1)


def main() -> None:
    from app.db.seed import ASSET_SEED

    baselines = {a["id"]: a["baseline"] for a in ASSET_SEED}
    models, data = train(baselines)
    report = evaluate(models, data)
    report["trained_at"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    save(models)
    METRICS_FILE.write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
