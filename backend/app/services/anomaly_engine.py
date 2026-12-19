"""Combined anomaly engine (Pavani): one score per reading from five checks.

    1. Isolation Forest (ml/anomaly/live_model.py)      -> unusual pattern, 0-100
    2. Baseline rules (app/services/plant.py)           -> how far from normal, 0-100
    3. Hard safety limits, SOP-SF-01                    -> any crossed limit = 95 (critical)
    4. Pipeline detector (app/services/pipeline_detector.py) -> leak / blockage

    5. Stuck sensor -> all values identical for 5 readings in a row = 85 (high)

The final score is the HIGHEST of them. An asset is listed when its score is >= 60 for
3 readings in a row, or at once when the newest reading is >= 90 (critical).
"""
from __future__ import annotations

import threading
from collections import OrderedDict
from datetime import timedelta

from app.services import plant
from app.services.pipeline_detector import pipeline_detector
from ml.maintenance.limits import CRITICAL

ALARM_SCORE = 60
CRITICAL_SCORE = 90
SAFETY_LIMIT_SCORE = 95
STUCK_SCORE = 85
STUCK_READINGS = 5
STUCK_MAX_SPAN = timedelta(minutes=5)  # identical hourly history rows are not a stuck sensor
PIPELINE_SEVERITY_SCORE = {"Critical": 95, "High": 85, "Medium": 75, "Low": 65}
PIPELINE_TYPE = {"pipeline_leak": "leak", "pipeline_blockage": "blockage"}

# anomaly type -> (what the operator should do, SOP in the Copilot knowledge base)
ACTIONS = {
    "overheating": ("Reduce load and check the cooling or heater firing.", "SOP-HT-01"),
    "high_vibration": ("Check bearings and alignment; plan a bearing replacement.", "SOP-MT-01"),
    "pressure_anomaly": ("Check valves and look for a restriction downstream.", "SOP-PL-02"),
    "flow_anomaly": ("Check the line for a blockage or a leak.", "SOP-PL-02"),
    "energy_spike": ("Find the load that rose without more flow and reduce it.", "SOP-EN-01"),
    "leak": ("Isolate the segment valves and send a field crew.", "SOP-PL-01"),
    "blockage": ("Check for a closed valve or deposits; reduce the pump rate.", "SOP-PL-02"),
    "stuck_sensor": ("Compare with a hand-held reading and raise an instrument work order.", "SOP-DQ-01"),
    "unusual_pattern": ("Watch this asset and compare with its recent trend.", "SOP-AL-01"),
}

_models: dict | None = None


def models() -> dict:
    """Isolation Forest models, loaded once. {} if not trained or scikit-learn is
    missing: then the rules, limits and pipeline detector still work."""
    global _models
    if _models is None:
        try:
            from ml.anomaly import live_model
            _models = live_model.load()
        except ImportError:
            _models = {}
    return _models


def _row(reading) -> dict:
    return {k: getattr(reading, k) for k in
            ("temperature", "pressure", "flow_rate", "vibration", "power_kw", "inlet_flow", "outlet_flow")}


_forest_cache: OrderedDict[tuple, float] = OrderedDict()
_forest_lock = threading.Lock()


def _forest_score(asset, reading) -> float:
    """Isolation Forest score 0-100. One call takes about 25 ms, and the alert monitor and every
    open browser ask about the same readings, so the last results are remembered."""
    model = models().get(asset.asset_type)
    if model is None:
        return 0.0
    from ml.anomaly import live_model

    row = _row(reading)
    key = (asset.id, *row.values())
    score = _forest_cache.get(key)
    if score is None:
        score = live_model.score_one(model, row, plant.baseline(asset))
        with _forest_lock:
            _forest_cache[key] = score
            while len(_forest_cache) > 256:
                _forest_cache.popitem(last=False)
    return score


def score_reading(asset, reading) -> dict:
    rules = plant.anomaly_score(asset, reading)          # {"score": 0-1, "type", "features"}
    score, kind = rules["score"] * 100, rules["type"]

    if_score = _forest_score(asset, reading)
    if if_score > score:
        score, kind = if_score, kind or "unusual_pattern"

    for metric, limit in CRITICAL.get(asset.id, {}).items():
        value = getattr(reading, metric, None)
        if value is not None and value >= limit:
            score, kind = max(score, SAFETY_LIMIT_SCORE), plant.TYPE_BY_METRIC[metric]

    if asset.asset_type == "pipeline":
        for issue in pipeline_detector.analyze_segment(asset.id, [reading]).get("issues", []):
            issue_score = PIPELINE_SEVERITY_SCORE.get(issue.get("severity"), 0)
            if issue.get("type") in PIPELINE_TYPE and issue_score > score:
                score, kind = issue_score, PIPELINE_TYPE[issue["type"]]

    return {"score": round(score, 1), "type": kind or "unusual_pattern", "if_score": if_score,
            "rule_score": round(rules["score"] * 100, 1), "features": rules["features"]}


def is_stuck(recent: list) -> bool:
    """Real sensors always move a little: five identical readings mean a frozen sensor."""
    rows = recent[:STUCK_READINGS]
    # Demo Mode's "reset" writes the exact normal values, also when pressed several times
    if len(rows) < STUCK_READINGS or any((r.extra_metrics or {}).get("simulated_fault") is False for r in rows):
        return False
    if plant.aware(rows[0].ts) - plant.aware(rows[-1].ts) > STUCK_MAX_SPAN:
        return False
    return all(_row(r) == _row(rows[0]) for r in rows[1:])


def live_anomaly(asset, recent: list) -> dict | None:
    """recent = newest readings first (5 to also find a stuck sensor). Returns the API row or None."""
    if not recent:
        return None
    newest = score_reading(asset, recent[0])
    sustained = (newest["score"] >= ALARM_SCORE and len(recent) >= 3
                 and all(score_reading(asset, r)["score"] >= ALARM_SCORE for r in recent[1:3]))
    if newest["score"] < STUCK_SCORE and is_stuck(recent):
        newest = {**newest, "score": STUCK_SCORE, "type": "stuck_sensor"}
    elif not (sustained or newest["score"] >= CRITICAL_SCORE):
        return None
    return _api_row(asset, recent[0], newest)


def describe_row(asset, reading, kind: str, score: float) -> dict:
    """The API row for a known problem type and score (0-100)."""
    return _api_row(asset, reading, {**score_reading(asset, reading), "type": kind, "score": score})


def _api_row(asset, reading, result: dict) -> dict:
    action, sop = ACTIONS.get(result["type"], ACTIONS["unusual_pattern"])
    return {
        "asset_id": asset.id,
        "score": round(result["score"] / 100, 3),                    # the page expects 0-1
        "severity": plant.severity_from_score(result["score"] / 100),
        "type": result["type"],
        "features": {**result["features"], "if_score": result["if_score"], "rule_score": result["rule_score"]},
        "detected_at": plant.aware(reading.ts).isoformat(),
        "source": "live",
        "recommended_action": action,
        "sop": sop,
    }
