"""Combined anomaly engine (Pavani): one score per reading from four checks.

    1. Isolation Forest (ml/anomaly/live_model.py)      -> unusual pattern, 0-100
    2. Baseline rules (app/services/plant.py)           -> how far from normal, 0-100
    3. Hard safety limits, SOP-SF-01                    -> any crossed limit = 95 (critical)
    4. Pipeline detector (app/services/pipeline_detector.py) -> leak / blockage

The final score is the HIGHEST of them. An asset is listed when its score is >= 60 for
3 readings in a row, or at once when the newest reading is >= 90 (critical).
"""
from __future__ import annotations

from app.services import plant
from app.services.pipeline_detector import pipeline_detector
from ml.maintenance.limits import CRITICAL

ALARM_SCORE = 60
CRITICAL_SCORE = 90
SAFETY_LIMIT_SCORE = 95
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


def score_reading(asset, reading) -> dict:
    rules = plant.anomaly_score(asset, reading)          # {"score": 0-1, "type", "features"}
    score, kind = rules["score"] * 100, rules["type"]

    model = models().get(asset.asset_type)
    if_score = 0.0
    if model is not None:
        from ml.anomaly import live_model
        if_score = live_model.score_one(model, _row(reading), plant.baseline(asset))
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


def live_anomaly(asset, recent: list) -> dict | None:
    """recent = newest readings first (3 are enough). Returns the API row or None."""
    if not recent:
        return None
    results = [score_reading(asset, r) for r in recent[:3]]
    newest = results[0]
    sustained = len(results) == 3 and min(r["score"] for r in results) >= ALARM_SCORE
    if not (sustained or newest["score"] >= CRITICAL_SCORE):
        return None
    action, sop = ACTIONS.get(newest["type"], ACTIONS["unusual_pattern"])
    return {
        "asset_id": asset.id,
        "score": round(newest["score"] / 100, 3),                    # the page expects 0-1
        "severity": plant.severity_from_score(newest["score"] / 100),
        "type": newest["type"],
        "features": {**newest["features"], "if_score": newest["if_score"], "rule_score": newest["rule_score"]},
        "detected_at": plant.aware(recent[0].ts).isoformat(),
        "source": "live",
        "recommended_action": action,
        "sop": sop,
    }
