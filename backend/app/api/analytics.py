"""Analytics, KPIs and report export (contract 4.11, 4.12), computed from the
readings and alerts tables.
"""
from __future__ import annotations

import csv
import io
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Alert, Reading
from app.db.session import get_db
from app.services import plant

router = APIRouter(tags=["analytics"])
SEVERITIES = ("critical", "high", "medium", "low")


def _day(value: str | None) -> date | None:
    return date.fromisoformat(value[:10]) if value else None


def _readings(db: Session, start: datetime, end: datetime, asset_id: str | None = None):
    stmt = select(Reading.asset_id, Reading.ts, Reading.temperature, Reading.pressure, Reading.flow_rate,
                  Reading.vibration, Reading.power_kw).where(Reading.ts >= start, Reading.ts <= end)
    if asset_id:
        stmt = stmt.where(Reading.asset_id == asset_id)
    return db.execute(stmt).all()


def _alerts(db: Session, start: datetime, end: datetime, asset_id: str | None = None):
    stmt = select(Alert).where(Alert.created_at >= start, Alert.created_at <= end)
    if asset_id:
        stmt = stmt.where(Alert.asset_id == asset_id)
    return db.scalars(stmt).all()


def _downtime_hours(alert: Alert, now: datetime) -> float:
    if alert.severity != "critical":
        return 0.0
    end = plant.aware(alert.resolved_at) if alert.resolved_at else now
    return max(0.0, (end - plant.aware(alert.created_at)).total_seconds() / 3600)


def daily(db: Session, start: datetime, end: datetime, asset_id: str | None = None) -> list[dict]:
    """One row per day: energy, throughput, alerts, downtime, average temperature / vibration."""
    pipelines = {a.id for a in plant.assets(db) if a.asset_type == "pipeline"}
    acc: dict = defaultdict(lambda: defaultdict(list))
    for r in _readings(db, start, end, asset_id):
        d = plant.aware(r.ts).date()
        if r.power_kw is not None:
            acc[d][("power", r.asset_id)].append(r.power_kw)
        if r.asset_id in pipelines and r.flow_rate is not None:
            acc[d][("flow", r.asset_id)].append(r.flow_rate)
        if r.temperature is not None:
            acc[d]["temp"].append(r.temperature)
        if r.vibration is not None:
            acc[d]["vib"].append(r.vibration)
    now = datetime.now(timezone.utc)
    alerts_by_day: dict = defaultdict(int)
    down_by_day: dict = defaultdict(float)
    for a in _alerts(db, start, end, asset_id):
        d = plant.aware(a.created_at).date()
        alerts_by_day[d] += 1
        down_by_day[d] += _downtime_hours(a, now)
    mean = lambda xs: sum(xs) / len(xs) if xs else 0.0  # noqa: E731
    out = []
    for d in sorted(acc):
        bucket = acc[d]
        power = sum(mean(v) for k, v in bucket.items() if isinstance(k, tuple) and k[0] == "power")
        flow = sum(mean(v) for k, v in bucket.items() if isinstance(k, tuple) and k[0] == "flow")
        out.append({
            "date": d.isoformat(),
            "energy_kwh": round(power * 24),
            "throughput_m3": round(flow * 24),
            "alerts": alerts_by_day.get(d, 0),
            "downtime_h": round(min(24.0, down_by_day.get(d, 0.0)), 1),
            "avg_temp": round(mean(bucket["temp"]), 1),
            "avg_vibration": round(mean(bucket["vib"]), 2),
            "cost_inr": round(power * 24 * plant.TARIFF_INR_PER_KWH),
        })
    return out


@router.get("/api/analytics/kpis")
def kpis(asset_id: str | None = None, days: int = Query(30, ge=1, le=365), db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    start = now - timedelta(days=days)
    assets = [a for a in plant.assets(db) if not asset_id or a.id == asset_id]
    newest = plant.latest_all(db)
    latest = {a.id: newest.get(a.id) for a in assets}
    alerts = _alerts(db, start, now, asset_id)
    all_open = db.scalars(select(Alert).where(Alert.status != "resolved")).all()

    by_severity = {s: 0 for s in SEVERITIES}
    for a in all_open:
        if (not asset_id or a.asset_id == asset_id) and a.severity in by_severity:
            by_severity[a.severity] += 1

    window_h = days * 24
    failures = [a for a in alerts if a.severity in ("critical", "high")]
    repairs = [(plant.aware(a.resolved_at) - plant.aware(a.created_at)).total_seconds() / 3600
               for a in alerts if a.resolved_at]
    downtime = sum(_downtime_hours(a, now) for a in alerts)
    power = sum(r.power_kw for r in latest.values() if r and r.power_kw is not None)
    moved = sum(r.flow_rate for a in assets if a.asset_type == "pipeline" and (r := latest[a.id]) and r.flow_rate)
    scores = [s for a in assets if (s := plant.health_score(a, latest[a.id])) is not None]
    return {
        "window_days": days,
        "uptime_pct": round(100 * (1 - downtime / (window_h * max(1, len(assets)))), 2),
        "mtbf_hours": round(window_h / len(failures), 1) if failures else float(window_h),
        "mtbf_note": None if failures else f"no failures in {days} days (lower bound)",
        "mttr_hours": round(sum(repairs) / len(repairs), 2) if repairs else None,
        "alerts_by_severity": by_severity,
        "alerts_in_window": len(alerts),
        "power_kw": round(power, 1),
        "energy_intensity_kwh_per_m3": round(power / moved, 3) if moved else None,
        "cost_inr_per_day": round(power * 24 * plant.TARIFF_INR_PER_KWH),
        "plant_health": round(sum(scores) / len(scores)) if scores else None,
        "tariff_inr_per_kwh": plant.TARIFF_INR_PER_KWH,
    }


@router.get("/api/analytics/trends")
def trends(asset_id: str | None = None, start_date: str | None = None, end_date: str | None = None,
           days: int = Query(14, ge=1, le=90), db: Session = Depends(get_db)):
    end = plant.latest_data_time(db)
    if _day(end_date):
        end = datetime.combine(_day(end_date), datetime.max.time(), tzinfo=timezone.utc)
    start = (datetime.combine(_day(start_date), datetime.min.time(), tzinfo=timezone.utc)
             if _day(start_date) else end - timedelta(days=days))
    points = daily(db, start, end, asset_id)
    for prev, cur in zip(points, points[1:]):
        cur["energy_change_pct"] = round((cur["energy_kwh"] - prev["energy_kwh"]) / prev["energy_kwh"] * 100, 2) if prev["energy_kwh"] else None
    return {"interval": "day", "points": points, "data_until": plant.latest_data_time(db).isoformat()}


def _period(db: Session, start: datetime, end: datetime, asset_id: str | None) -> dict:
    rows = daily(db, start, end, asset_id)
    energy = sum(r["energy_kwh"] for r in rows)
    moved = sum(r["throughput_m3"] for r in rows)
    return {
        "start": start.isoformat(), "end": end.isoformat(), "days": len(rows),
        "energy_kwh": energy, "throughput_m3": moved,
        "alerts": sum(r["alerts"] for r in rows), "downtime_h": round(sum(r["downtime_h"] for r in rows), 1),
        "energy_intensity_kwh_per_m3": round(energy / moved, 4) if moved else None,
        "cost_inr": round(energy * plant.TARIFF_INR_PER_KWH),
    }


@router.get("/api/analytics/history-compare")
def history_compare(asset_id: str | None = None,
                    a_start: str | None = None, a_end: str | None = None,
                    b_start: str | None = None, b_end: str | None = None,
                    db: Session = Depends(get_db)):
    """Period A (recent) vs period B (earlier). Default: last half of the data vs the half before, max 7 days each."""
    end = plant.latest_data_time(db)
    if not (a_start and a_end and b_start and b_end):
        first = db.scalar(select(Reading.ts).order_by(Reading.ts).limit(1))
        span_days = max(1, min(7, int((end - plant.aware(first)).days / 2))) if first else 7
        a = (end - timedelta(days=span_days), end)
        b = (end - timedelta(days=2 * span_days), end - timedelta(days=span_days))
    else:
        conv = lambda v: datetime.fromisoformat(v.replace("Z", "+00:00"))  # noqa: E731
        a = (plant.aware(conv(a_start)), plant.aware(conv(a_end)))
        b = (plant.aware(conv(b_start)), plant.aware(conv(b_end)))
    pa, pb = _period(db, *a, asset_id), _period(db, *b, asset_id)
    change = {k: (round((pa[k] - pb[k]) / pb[k] * 100, 2) if isinstance(pa[k], (int, float)) and pb[k] else None)
              for k in ("energy_kwh", "throughput_m3", "alerts", "downtime_h", "energy_intensity_kwh_per_m3", "cost_inr")}
    savings = None
    if pa["energy_intensity_kwh_per_m3"] and pb["energy_intensity_kwh_per_m3"]:
        saved_kwh = (pb["energy_intensity_kwh_per_m3"] - pa["energy_intensity_kwh_per_m3"]) * pa["throughput_m3"]
        savings = {"energy_kwh": round(saved_kwh), "inr": round(saved_kwh * plant.TARIFF_INR_PER_KWH)}
    return {"period_a": pa, "period_b": pb, "change_pct": change, "savings": savings}


@router.get("/api/analytics/energy-insights")
def energy_insights(db: Session = Depends(get_db)):
    return plant.energy_insights(db)


@router.get("/api/reports/export")
def export_report(format: str = Query("csv", pattern="^(csv|pdf)$"), asset_id: str | None = None,
                  start_date: str | None = None, end_date: str | None = None, db: Session = Depends(get_db)):
    if format == "pdf":
        # By design: the Analytics page opens a print view and the browser saves it as PDF
        raise HTTPException(501, "PDF reports are made in the browser: use the PDF report button on the Analytics page")
    end = (datetime.combine(_day(end_date), datetime.max.time(), tzinfo=timezone.utc)
           if _day(end_date) else plant.latest_data_time(db))
    start = (datetime.combine(_day(start_date), datetime.min.time(), tzinfo=timezone.utc)
             if _day(start_date) else end - timedelta(days=7))

    agg: dict = defaultdict(lambda: defaultdict(list))
    for r in _readings(db, start, end, asset_id):
        key = (plant.aware(r.ts).date().isoformat(), r.asset_id)
        for m in plant.METRICS:
            if (v := getattr(r, m)) is not None:
                agg[key][m].append(v)
    alert_count: dict = defaultdict(int)
    for a in _alerts(db, start, end, asset_id):
        alert_count[(plant.aware(a.created_at).date().isoformat(), a.asset_id)] += 1

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["date", "asset_id", "readings", *(f"avg_{m}" for m in plant.METRICS),
                     "max_vibration", "energy_kwh", "cost_inr", "alerts"])
    for (day, aid), vals in sorted(agg.items()):
        avg = {m: (sum(v) / len(v) if (v := vals.get(m)) else None) for m in plant.METRICS}
        energy = avg["power_kw"] * 24 if avg["power_kw"] is not None else None
        writer.writerow([day, aid, max(len(v) for v in vals.values()),
                         *(round(avg[m], 2) if avg[m] is not None else "" for m in plant.METRICS),
                         round(max(vals["vibration"]), 2) if vals.get("vibration") else "",
                         round(energy) if energy is not None else "",
                         round(energy * plant.TARIFF_INR_PER_KWH) if energy is not None else "",
                         alert_count.get((day, aid), 0)])
    name = f"petrosense-report-{start.date()}-{end.date()}.csv"
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv",
                             headers={"Content-Disposition": f'attachment; filename="{name}"'})
