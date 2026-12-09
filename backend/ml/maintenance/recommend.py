"""Maintenance recommendation engine (Day 10): risk + reasons -> action, priority and the
best maintenance window.

The likely issue comes from which sensor family drives the risk (SHAP reasons) and the
machine type. The window is the lowest-load 4-hour block before the deadline, taken from
the energy forecast, so the repair costs the least production and energy.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from ml import config

# (asset type, dominant sensor) -> (issue, action, SOP)
ISSUES = {
    ("pump", "vibration"): ("bearing wear", "Replace pump bearing", "SOP-MT-01"),
    ("pump", "pressure"): ("cavitation", "Check suction pressure and impeller for cavitation", "SOP-PU-01"),
    ("pump", "flow_rate"): ("cavitation", "Check suction pressure and impeller for cavitation", "SOP-PU-01"),
    ("pump", "temperature"): ("overheating", "Check pump cooling, lubrication and discharge valve", "SOP-HT-01"),
    ("compressor", "vibration"): ("bearing wear or surge", "Inspect C-201 bearings and anti-surge valve", "SOP-CP-01"),
    ("compressor", "pressure"): ("surge", "Check C-201 anti-surge (recycle) valve and flow", "SOP-CP-01"),
    ("compressor", "flow_rate"): ("surge", "Check C-201 anti-surge (recycle) valve and flow", "SOP-CP-01"),
    ("compressor", "temperature"): ("overheating", "Check C-201 coolers and lube oil", "SOP-CP-01"),
    ("heat_exchanger", "temperature"): ("overheating or fouling", "Inspect H-301 controller and schedule tube cleaning", "SOP-HT-01"),
    ("heat_exchanger", "pressure"): ("fouling", "Schedule H-301 tube cleaning", "SOP-PL-02"),
    ("heat_exchanger", "flow_rate"): ("fouling", "Schedule H-301 tube cleaning", "SOP-PL-02"),
    ("motor", "vibration"): ("bearing wear", "Replace motor bearing and check alignment", "SOP-MT-01"),
    ("motor", "temperature"): ("overheating", "Check M-401 cooling fan and winding temperature", "SOP-HT-01"),
}
POWER_ISSUE = ("friction or electrical fault", "Inspect for friction and check motor supply", "SOP-EN-01")

# risk -> (priority, latest start in hours)
PRIORITY = {"critical": ("P1", 2), "high": ("P2", 24), "medium": ("P3", 72), "low": ("P4", None)}


def risk_level(failure_prob: float, rul_hours: float | None, threshold: float) -> str:
    pct = failure_prob * 100
    risk = next(name for limit, name in config.RISK_BANDS if pct >= limit)
    order = ["low", "medium", "high", "critical"]
    if failure_prob >= threshold:           # model's tuned alarm: at least Medium
        risk = max(risk, "medium", key=order.index)
    if rul_hours is not None and rul_hours < 24:
        risk = max(risk, "high", key=order.index)
    elif rul_hours is not None and rul_hours < 72:
        risk = max(risk, "medium", key=order.index)
    return risk


def _issue(asset_type: str, reasons: list[dict]):
    for r in reasons:
        metric = r["feature"].rsplit("_", 1)[0]
        if metric == "power_kw":
            return POWER_ISSUE
        if (asset_type, metric) in ISSUES:
            return ISSUES[(asset_type, metric)]
    return None


def best_window(deadline: datetime, forecast: list[dict] | None, now: datetime, hours: int = 4):
    """Lowest-load `hours` block that starts before the deadline."""
    if forecast:
        points = [(datetime.fromisoformat(p["ds"].replace("Z", "+00:00")), p["yhat"]) for p in forecast]
        points = [(t, y) for t, y in points if now <= t <= deadline]
        if len(points) >= hours:
            best = min(range(len(points) - hours + 1),
                       key=lambda i: sum(y for _, y in points[i:i + hours]))
            start = points[best][0]
            return start, start + timedelta(hours=hours), "lowest forecast plant load"
    # no forecast: next night shift (22:00 UTC) if it fits, else start now
    night = now.replace(hour=22, minute=0, second=0, microsecond=0)
    if night < now:
        night += timedelta(days=1)
    start = night if night + timedelta(hours=hours) <= deadline else now
    return start, start + timedelta(hours=hours), "night shift" if start == night else "as soon as possible"


def recommend(asset_id: str, risk: str, rul_hours: float | None, reasons: list[dict],
              forecast: list[dict] | None = None, now: datetime | None = None) -> dict:
    now = now or datetime.now(timezone.utc)
    asset_type = config.BASELINES[asset_id]["type"]
    priority, within_h = PRIORITY[risk]

    if risk == "low":
        return {"action": "No action needed. Continue routine maintenance.", "priority": priority,
                "issue": None, "sop": "SOP-MT-02", "due_by": None, "window_start": None,
                "window_end": None, "window_reason": None}

    issue, action, sop = _issue(asset_type, reasons) or (
        "developing fault", f"Inspect {asset_id}: check vibration, temperature and lubrication", "SOP-MT-02")
    if rul_hours is not None:   # keep a safety margin before the predicted failure
        within_h = min(within_h, max(1, int(rul_hours * 0.8)))
    deadline = now + timedelta(hours=within_h)
    start, end, why = best_window(deadline, forecast, now) if risk != "critical" else (
        now, now + timedelta(hours=4), "act now")
    return {
        "action": f"{action} within {within_h} h",
        "priority": priority,
        "issue": issue,
        "sop": sop,
        "due_by": deadline.isoformat(timespec="minutes"),
        "window_start": start.isoformat(timespec="minutes"),
        "window_end": end.isoformat(timespec="minutes"),
        "window_reason": why,
    }
