"""Rule-based plant analytics shared by the anomaly, pipeline and analytics endpoints.

The limits here are documented for readers in docs/data_dictionary.md.

Scores use the same limits as the frontend (frontend/src/data/assets.js), so a value
looks the same on every page.
"""
from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone

from sqlalchemy import select, union_all
from sqlalchemy.orm import Session

from app.db.models import Asset, Reading

METRICS = ("temperature", "pressure", "flow_rate", "vibration", "power_kw")
TARIFF_INR_PER_KWH = 8.5

# warning / critical limit as a factor of baseline (pressure and flow also alarm low)
LIMITS = {"temperature": (1.12, 1.25), "pressure": (1.15, 1.3), "flow_rate": (1.15, 1.3), "power_kw": (1.1, 1.2)}
TYPE_BY_METRIC = {"temperature": "overheating", "pressure": "pressure_anomaly", "flow_rate": "flow_anomaly",
                  "vibration": "high_vibration", "power_kw": "energy_spike"}
RANK = {"ok": 0, "low": 1, "medium": 2, "high": 3, "critical": 4}


def aware(ts: datetime) -> datetime:
    return ts if ts.tzinfo else ts.replace(tzinfo=timezone.utc)


def baseline(asset: Asset) -> dict:
    return (asset.metadata_json or {}).get("baseline") or {}


def thresholds(asset: Asset, metric: str) -> dict | None:
    base = baseline(asset).get(metric)
    if base is None:
        return None
    if metric == "vibration":
        return {"base": base, "warn": max(base * 1.6, 4.5), "crit": max(base * 2.4, 7.1), "low_warn": None, "low_crit": None}
    warn, crit = LIMITS[metric]
    low = metric != "temperature"
    return {"base": base, "warn": base * warn, "crit": base * crit,
            "low_warn": base * (2 - warn) if low else None, "low_crit": base * (2 - crit) if low else None}


def deviation(asset: Asset, metric: str, value: float | None) -> float:
    """0 at baseline, 1 at the critical limit (either side)."""
    t = thresholds(asset, metric)
    if t is None or value is None:
        return 0.0
    if value >= t["base"]:
        return max(0.0, (value - t["base"]) / (t["crit"] - t["base"]))
    if t["low_crit"] is None:
        return 0.0
    return max(0.0, (t["base"] - value) / (t["base"] - t["low_crit"]))


def metric_level(asset: Asset, metric: str, value: float | None) -> str:
    t = thresholds(asset, metric)
    if t is None or value is None:
        return "ok"
    if value >= t["crit"] or (t["low_crit"] is not None and value <= t["low_crit"]):
        return "critical"
    if value >= t["warn"] or (t["low_warn"] is not None and value <= t["low_warn"]):
        return "medium"
    return "ok"


def flow_loss(reading: Reading) -> float | None:
    if reading.inlet_flow and reading.outlet_flow is not None:
        return (reading.inlet_flow - reading.outlet_flow) / reading.inlet_flow
    return None


def severity_from_score(score: float) -> str | None:
    """Plan bands on the 0-100 scale: 60-70 low, 70-80 medium, 80-90 high, 90+ critical."""
    if score >= 0.9:
        return "critical"
    if score >= 0.8:
        return "high"
    if score >= 0.7:
        return "medium"
    if score >= 0.6:
        return "low"
    return None


def leak_score(loss: float) -> float:
    """5 % missing flow -> 0.75 (medium), 8 % -> 0.90 (critical)."""
    return min(0.99, 0.5 + loss * 5) if loss > 0.02 else 0.0


def anomaly_score(asset: Asset, reading: Reading) -> dict:
    """{score 0-1, type, features} for one reading."""
    features: dict = {}
    top_score, top_metric = 0.0, None
    for m in METRICS:
        value = getattr(reading, m)
        if value is not None:
            features[m] = round(value, 2)
        d = deviation(asset, m, value)
        if d > top_score:
            top_score, top_metric = d, m
    # 0.30 at baseline, ~0.6 at the warning limit, 0.92 at the critical (hard) limit
    score = min(0.99, 0.3 + top_score * 0.62)
    kind = TYPE_BY_METRIC.get(top_metric) if top_metric else None
    loss = flow_loss(reading)
    if asset.asset_type == "pipeline" and loss is not None:
        features["flow_loss_pct"] = round(loss * 100, 2)
        leak = leak_score(loss)
        if leak > score:
            score, kind = leak, "leak"
    return {"score": round(score, 3), "type": kind, "features": features}


def asset_status(asset: Asset, reading: Reading | None) -> str:
    if reading is None:
        return "ok"
    level, warnings = "ok", 0
    for m in METRICS:
        lv = metric_level(asset, m, getattr(reading, m))
        warnings += lv == "medium"
        level = lv if RANK[lv] > RANK[level] else level
    loss = flow_loss(reading)
    if asset.asset_type == "pipeline" and loss is not None:
        if loss > 0.08:
            level = "critical"
        elif loss > 0.03 and RANK[level] < RANK["high"]:
            level = "high"
    if level == "medium" and warnings >= 2:
        level = "high"
    return level


def health_score(asset: Asset, reading: Reading | None) -> int | None:
    if reading is None:
        return None
    penalty = sum(min(1.2, deviation(asset, m, getattr(reading, m))) ** 1.5 * 38 for m in METRICS)
    loss = flow_loss(reading)
    if asset.asset_type == "pipeline" and loss is not None:
        penalty += max(0.0, loss - 0.005) * 500
    return max(0, min(100, round(99 - penalty)))


# --- data access ------------------------------------------------------------

def assets(db: Session) -> list[Asset]:
    return list(db.scalars(select(Asset).order_by(Asset.id)).all())


def latest(db: Session, asset_id: str) -> Reading | None:
    return db.scalar(select(Reading).where(Reading.asset_id == asset_id)
                     .order_by(Reading.ts.desc(), Reading.id.desc()).limit(1))


def latest_all(db: Session) -> dict[str, Reading]:
    """Newest reading of every asset."""
    return {asset_id: rows[0] for asset_id, rows in recent_all(db, 1).items()}


def recent_all(db: Session, limit: int) -> dict[str, list[Reading]]:
    """The newest `limit` readings of every asset, newest first. One round trip (Neon latency
    adds up per query), and each part uses the (asset_id, ts) index, so it stays fast."""
    parts = []
    for asset_id in db.scalars(select(Asset.id)).all():
        newest = (select(Reading.id).where(Reading.asset_id == asset_id)
                  .order_by(Reading.ts.desc(), Reading.id.desc()).limit(limit).subquery())
        parts.append(select(newest.c.id))
    out: dict[str, list[Reading]] = {}
    if parts:
        rows = db.scalars(select(Reading).where(Reading.id.in_(union_all(*parts)))
                          .order_by(Reading.ts.desc(), Reading.id.desc()))
        for r in rows:
            out.setdefault(r.asset_id, []).append(r)
    return out


def recent(db: Session, asset_id: str, limit: int) -> list[Reading]:
    rows = db.scalars(select(Reading).where(Reading.asset_id == asset_id)
                      .order_by(Reading.ts.desc(), Reading.id.desc()).limit(limit)).all()
    return list(reversed(rows))


def latest_data_time(db: Session) -> datetime:
    from sqlalchemy import func
    ts = db.scalar(select(func.max(Reading.ts)))
    return aware(ts) if ts else datetime.now(timezone.utc)


# --- pipeline -----------------------------------------------------------------

def pipeline_segment(asset: Asset, reading: Reading | None) -> dict:
    out = {"segment_id": asset.id, "name": asset.name, "flow_in": None, "flow_out": None,
           "inlet_pressure": None, "outlet_pressure": None, "pressure_drop": None,
           "flow_loss_pct": None, "state": "unknown", "leak_position": None,
           "ts": aware(reading.ts).isoformat() if reading else None}
    if reading is None:
        return out
    base = baseline(asset)
    flow_in = reading.inlet_flow if reading.inlet_flow is not None else reading.flow_rate
    flow_out = reading.outlet_flow if reading.outlet_flow is not None else (flow_in * 0.997 if flow_in else None)
    p_in = reading.inlet_pressure if reading.inlet_pressure is not None else reading.pressure
    p_out = reading.outlet_pressure if reading.outlet_pressure is not None else reading.pressure
    if flow_in is None or p_in is None or p_out is None:
        return out
    loss = (flow_in - flow_out) / flow_in if flow_in else 0.0
    drop = p_in - p_out
    base_drop = (base.get("inlet_pressure", 0) - base.get("outlet_pressure", 0)) or (base.get("pressure") or 50) * 0.036
    state = "normal"
    if loss > 0.06:
        state = "leak"
    elif drop > base_drop * 3:
        state = "blockage"
    elif loss > 0.02 or drop > base_drop * 1.8:
        state = "warning"
    leak_pos = None
    if state == "leak":
        # the larger the outlet-side pressure loss, the further downstream the leak
        leak_pos = round(min(0.9, max(0.1, 0.35 + (drop / (p_in or 1)) * 1.2)), 2)
    out.update({"flow_in": round(flow_in, 1), "flow_out": round(flow_out, 1),
                "inlet_pressure": round(p_in, 2), "outlet_pressure": round(p_out, 2),
                "pressure_drop": round(drop, 2), "flow_loss_pct": round(loss * 100, 2),
                "state": state, "leak_position": leak_pos})
    return out


# --- energy -------------------------------------------------------------------

def energy_insights(db: Session) -> dict:
    consumers = []
    newest = latest_all(db)
    for a in assets(db):
        r = newest.get(a.id)
        if r is None or r.power_kw is None:
            continue
        base = baseline(a)
        scale = (r.flow_rate / base["flow_rate"]) if r.flow_rate and base.get("flow_rate") else 1.0
        excess = max(0.0, r.power_kw - (base.get("power_kw") or r.power_kw) * scale)
        consumers.append({"asset_id": a.id, "name": a.name, "power_kw": round(r.power_kw, 1),
                          "excess_kw": round(excess, 1), "flow_rate": r.flow_rate})
    consumers.sort(key=lambda c: -c["power_kw"])
    waste = [{
        "asset_id": c["asset_id"], "name": c["name"], "excess_kw": c["excess_kw"],
        "cost_inr_per_day": round(c["excess_kw"] * 24 * TARIFF_INR_PER_KWH),
        "reason": "High power while flow did not increase" if c["flow_rate"] is not None else "Power above normal for this load",
    } for c in consumers if c["excess_kw"] > 5]
    return {"top_consumers": consumers[:3], "waste": waste,
            "potential_savings_inr_per_day": sum(w["cost_inr_per_day"] for w in waste),
            "total_kw": round(sum(c["power_kw"] for c in consumers), 1),
            "tariff_inr_per_kwh": TARIFF_INR_PER_KWH}


def pearson(xs: list[float], ys: list[float]) -> float:
    n = len(xs)
    if n < 3:
        return 0.0
    mx, my = sum(xs) / n, sum(ys) / n
    num = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    den = math.sqrt(sum((x - mx) ** 2 for x in xs) * sum((y - my) ** 2 for y in ys))
    return num / den if den else 0.0


def window_start(db: Session, days: int) -> tuple[datetime, datetime]:
    end = latest_data_time(db)
    return end - timedelta(days=days), end
