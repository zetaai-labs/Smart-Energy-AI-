"""Hard safety limits next to the ML model (plan: "Rules + hard limits always run alongside
ML, so faults are still caught").

The failure model learns from trends (1 h / 6 h / 24 h changes). A sudden fault with no
history, such as the Demo Mode "bearing wear" injection (one reading of 10 mm/s on P-101),
has no trend, so the model alone can stay near 0 %. These limits set a minimum failure
probability and a maximum RUL when a reading is past its warning or critical limit.

Critical limits are the numbers in SOP-SF-01 (copilot/knowledge_base/safety_limits.md).
The warning limit is 60 % of the way from normal to critical.
"""
from __future__ import annotations

from ml import config

# asset -> metric -> critical value (all are "too high" limits)
CRITICAL = {
    "P-101": {"temperature": 85.0, "pressure": 25.0, "vibration": 7.1, "power_kw": 240.0},
    "P-102": {"temperature": 85.0, "pressure": 25.0, "vibration": 7.1, "power_kw": 235.0},
    "C-201": {"temperature": 120.0, "pressure": 48.0, "vibration": 7.1, "power_kw": 1100.0},
    "H-301": {"temperature": 310.0, "power_kw": 720.0},
    "M-401": {"temperature": 105.0, "vibration": 7.1, "power_kw": 540.0},
}
WARNING_FRACTION = 0.6

# level -> (minimum failure probability, maximum RUL in hours)
FLOORS = {"critical": (0.90, 12.0), "warning": (0.65, 48.0)}


def warning_limit(asset_id: str, metric: str) -> float | None:
    critical = CRITICAL.get(asset_id, {}).get(metric)
    normal = config.BASELINES[asset_id].get(metric)
    if critical is None or normal is None:
        return None
    return normal + WARNING_FRACTION * (critical - normal)


def breaches(asset_id: str, now: dict) -> list[dict]:
    """Readings past a limit, worst first: [{metric, level, value, limit, text}]."""
    out = []
    for metric, critical in CRITICAL.get(asset_id, {}).items():
        value = now.get(metric)
        if value is None:
            continue
        warn = warning_limit(asset_id, metric)
        level = "critical" if value >= critical else "warning" if warn is not None and value >= warn else None
        if level is None:
            continue
        limit = critical if level == "critical" else warn
        name, unit = config.METRIC_NAMES.get(metric, metric), config.UNITS[metric]
        out.append({
            "metric": metric, "level": level, "value": value, "limit": round(limit, 2),
            "text": f"{name} {value:.1f} {unit} is above the {level} limit of {limit:.1f} {unit} (SOP-SF-01)",
        })
    return sorted(out, key=lambda b: (b["level"] != "critical", -(b["value"] / b["limit"])))


def apply(asset_id: str, prob: float, rul: float, now: dict) -> tuple[float, float, list[dict]]:
    """(failure probability, RUL, breaches) after the limit floors."""
    found = breaches(asset_id, now)
    if not found:
        return prob, rul, []
    floor_prob, max_rul = FLOORS[found[0]["level"]]
    return max(prob, floor_prob), min(rul, max_rul), found
