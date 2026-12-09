"""Paths and plant constants shared by training and serving."""
import os
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
MODELS_DIR = Path(os.getenv("ML_MODELS_DIR") or BACKEND_DIR / "models")
DATA_DIR = BACKEND_DIR / "data"
RAW_DIR = DATA_DIR / "raw"
REPORTS_DIR = BACKEND_DIR.parent / "docs"

FAILURE_MODEL = MODELS_DIR / "failure_xgb.joblib"
RUL_MODEL = MODELS_DIR / "rul_rf.joblib"
FORECAST_MODEL = MODELS_DIR / "energy_prophet.json"
METRICS_FILE = MODELS_DIR / "metrics.json"

# Machines covered by predictive maintenance (pipelines are covered by Pavani's
# pipeline flow engine, not by failure prediction).
MACHINES = ["P-101", "P-102", "C-201", "H-301", "M-401"]
ASSET_TYPES = ["pump", "compressor", "heat_exchanger", "motor"]

# Normal operating values: same numbers as app/db/seed.py (kept here so the ML code
# runs without the backend). tests/test_ml.py checks they match.
BASELINES = {
    "P-101": {"type": "pump", "temperature": 62.0, "pressure": 18.0, "flow_rate": 320.0, "vibration": 2.1, "power_kw": 185.0},
    "P-102": {"type": "pump", "temperature": 60.0, "pressure": 17.5, "flow_rate": 310.0, "vibration": 2.0, "power_kw": 180.0},
    "C-201": {"type": "compressor", "temperature": 95.0, "pressure": 42.0, "flow_rate": 1500.0, "vibration": 3.2, "power_kw": 950.0},
    "H-301": {"type": "heat_exchanger", "temperature": 285.0, "pressure": 12.0, "flow_rate": 410.0, "vibration": 1.2, "power_kw": 620.0},
    "M-401": {"type": "motor", "temperature": 72.0, "pressure": None, "flow_rate": None, "vibration": 2.6, "power_kw": 450.0},
}

UNITS = {"temperature": "°C", "pressure": "bar", "flow_rate": "m³/h", "vibration": "mm/s", "power_kw": "kW"}
METRIC_NAMES = {"temperature": "temperature", "pressure": "pressure", "flow_rate": "flow",
                "vibration": "vibration", "power_kw": "power"}

FAILURE_HORIZON_H = 24   # classifier: "will this machine fail in the next 24 h?"
RUL_CAP_H = 240          # RUL above 10 days is reported as "> 240 h" (healthy)

# Risk bands from SOP-MT-02 (failure probability, %)
RISK_BANDS = [(85, "critical"), (60, "high"), (30, "medium"), (0, "low")]

# Plant electricity tariff for ₹ estimates (industrial, per kWh)
TARIFF_INR_PER_KWH = float(os.getenv("TARIFF_INR_PER_KWH") or 8.5)
