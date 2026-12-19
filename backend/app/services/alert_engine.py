"""Alert engine: turns detected anomalies into alerts and emails.

Two things call `raise_alert`:
- `check_plant()`, the background monitor started in app/main.py. It looks at the newest
  readings of every asset every few seconds.
- Demo Mode (app/api/demo.py), so an injected fault has its alert in the same transaction.

Fewer, better alarms: an asset has at most one unresolved alert per type. If the problem gets
worse, that alert is escalated instead of adding a second one. After an operator resolves it,
the same problem can raise a new alert only once ALERT_DEDUPE_WINDOW_SECONDS has passed.
"""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.db.models import Alert, Anomaly, Asset, Reading
from app.db.session import SessionLocal
from app.services import anomaly_engine, mailer, plant

logger = logging.getLogger("petrosense.alerts")

CHECK_EVERY_S = 3
# Older readings are history (an import, or a stopped sensor loop), not a live problem.
MAX_READING_AGE = timedelta(minutes=5)

# anomaly engine type -> (alert type used by the API and Demo Mode, title)
ALERTS = {
    "leak": ("pipeline_leak", "Possible pipeline leak"),
    "blockage": ("high_pressure", "Possible pipeline blockage"),
    "pressure_anomaly": ("high_pressure", "Pressure outside the normal range"),
    "overheating": ("high_temperature", "High temperature"),
    "high_vibration": ("high_vibration", "High vibration"),
    "flow_anomaly": ("flow_anomaly", "Flow outside the normal range"),
    "energy_spike": ("energy_spike", "Energy spike"),
    "stuck_sensor": ("stuck_sensor", "Sensor not changing"),
    "unusual_pattern": ("unusual_pattern", "Unusual sensor pattern"),
}
METRIC_TEXT = {
    "overheating": ("temperature", "Temperature", "°C"),
    "high_vibration": ("vibration", "Vibration", "mm/s"),
    "pressure_anomaly": ("pressure", "Pressure", "bar"),
    "flow_anomaly": ("flow_rate", "Flow", "m³/h"),
    "energy_spike": ("power_kw", "Power", "kW"),
}


def describe(asset: Asset, reading: Reading, kind: str) -> str:
    """One sentence with the numbers that raised the alert."""
    loss = plant.flow_loss(reading)
    if kind == "leak" and loss is not None:
        return (f"Outlet flow {reading.outlet_flow:.0f} m³/h is {loss * 100:.1f}% lower than "
                f"inlet flow {reading.inlet_flow:.0f} m³/h.")
    if kind == "blockage" and reading.pressure is not None and reading.inlet_flow is not None:
        return f"Pressure is up to {reading.pressure:.1f} bar while flow is down to {reading.inlet_flow:.0f} m³/h."
    if kind == "stuck_sensor":
        return "All sensor values have stayed exactly the same for several readings. A sensor may be stuck."
    if kind in METRIC_TEXT:
        field, label, unit = METRIC_TEXT[kind]
        value, normal = getattr(reading, field), plant.baseline(asset).get(field)
        if value is not None and normal:
            return f"{label} is {value:.1f} {unit}; normal is about {normal:g} {unit}."
    return "The sensor values together look different from normal operation."


def _store_anomaly(db: Session, asset: Asset, reading: Reading, detected: dict) -> None:
    db.add(Anomaly(
        asset_id=asset.id, ts=reading.ts, anomaly_type=detected["type"],
        score=round(detected["score"] * 100, 1), severity=detected["severity"],
        details={**detected["features"], "source": "anomaly_engine"},
    ))


def raise_alert(db: Session, asset: Asset, reading: Reading, detected: dict,
                window_s: int | None = None) -> tuple[Alert | None, bool]:
    """(alert, changed). `changed` is True when the alert is new or was escalated: then email it.
    The caller commits. `alert` is None inside the quiet window after a resolve."""
    alert_type, title = ALERTS.get(detected["type"], ALERTS["unusual_pattern"])
    severity = detected["severity"]
    last = db.scalar(select(Alert).where(Alert.asset_id == asset.id, Alert.alert_type == alert_type)
                     .order_by(Alert.created_at.desc(), Alert.id.desc()).limit(1))

    if last is not None and last.status != "resolved":
        if plant.RANK[severity] <= plant.RANK.get(last.severity, 0):
            return last, False
        # worse than before: show it again, even if it was acknowledged
        last.severity, last.status = severity, "open"
        last.message, last.email_sent = describe(asset, reading, detected["type"]), False
        _store_anomaly(db, asset, reading, detected)
        return last, True

    if last is not None and last.resolved_at is not None:
        window = timedelta(seconds=settings.alert_dedupe_window_seconds if window_s is None else window_s)
        if plant.aware(reading.ts) < plant.aware(last.resolved_at) + window:
            return None, False

    alert = Alert(
        asset_id=asset.id, severity=severity, status="open", alert_type=alert_type, title=title,
        message=describe(asset, reading, detected["type"]),
        recommended_action=f"{detected['recommended_action']} ({detected['sop']})",
        email_sent=False,
    )
    db.add(alert)
    _store_anomaly(db, asset, reading, detected)
    return alert, True


def check_plant(now: datetime | None = None) -> list[int]:
    """Check every asset once. Returns the ids of new or escalated alerts."""
    now = now or datetime.now(timezone.utc)
    changed: list[Alert] = []
    with SessionLocal() as db:
        recent = plant.recent_all(db, anomaly_engine.STUCK_READINGS)
        for asset in plant.assets(db):
            rows = recent.get(asset.id, [])
            if not rows or now - plant.aware(rows[0].ts) > MAX_READING_AGE:
                continue
            detected = anomaly_engine.live_anomaly(asset, rows)
            # "low" stays in the Anomaly Center: an alarm must need an action
            if detected is None or detected["severity"] == "low":
                continue
            alert, is_new = raise_alert(db, asset, rows[0], detected)
            if is_new:
                changed.append(alert)
        if not changed:
            return []
        db.commit()
        ids = [a.id for a in changed]
        for a in changed:
            logger.info("Alert #%s %s %s: %s", a.id, a.severity, a.asset_id, a.title)
    mailer.notify(ids)
    return ids
