"""Live-data tools the Copilot can call (agentic RAG, Day 4).

Each tool reads the database directly (same process as the API, no HTTP hop) and
returns plain JSON-able dicts. Every number carries its unit and, where we know it,
the asset's normal (baseline) value so Gemini can say "48 bar vs normal 55 bar".

The plain functions are used by the API and tests; `TOOLS` wraps them for LangChain.
"""
from __future__ import annotations

from datetime import datetime, timezone

from langchain_core.tools import tool
from sqlalchemy import select

from copilot import config

METRICS = (
    "temperature", "pressure", "flow_rate", "vibration", "power_kw",
    "inlet_pressure", "outlet_pressure", "inlet_flow", "outlet_flow",
)
UNITS = {
    "temperature": "°C", "pressure": "bar", "flow_rate": "m³/h", "vibration": "mm/s",
    "power_kw": "kW", "inlet_pressure": "bar", "outlet_pressure": "bar",
    "inlet_flow": "m³/h", "outlet_flow": "m³/h",
}
SEVERITY_ORDER = {"critical": 0, "high": 1, "medium": 2, "low": 3}


def _session():
    from app.db.session import SessionLocal  # lazy: keeps `copilot` importable without a DB

    return SessionLocal()


def _check_asset(asset_id: str | None) -> str | None:
    if asset_id is None or asset_id == "":
        return None
    asset_id = asset_id.strip().upper()
    if asset_id not in config.PLANT_ASSETS:
        raise ValueError(f"Unknown asset_id '{asset_id}'. Valid ids: {', '.join(config.PLANT_ASSETS)}")
    return asset_id


def _iso(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    if dt.tzinfo is None:  # SQLite drops tz info; all our times are UTC
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.isoformat().replace("+00:00", "Z")


def latest_readings(asset_id: str | None = None) -> dict:
    from app.db.models import Asset, Reading
    from app.services import plant

    asset_id = _check_asset(asset_id)
    with _session() as db:
        query = select(Asset).order_by(Asset.id)
        if asset_id:
            query = query.where(Asset.id == asset_id)
        out = []
        for asset in db.scalars(query):
            reading = db.scalar(
                select(Reading)
                .where(Reading.asset_id == asset.id)
                .order_by(Reading.ts.desc(), Reading.id.desc())
                .limit(1)
            )
            baseline = (asset.metadata_json or {}).get("baseline", {})
            values = {}
            if reading is not None:
                for metric in METRICS:
                    value = getattr(reading, metric)
                    if value is None:
                        continue
                    entry = {"value": round(value, 2), "unit": UNITS[metric]}
                    normal = baseline.get(metric)
                    if normal:
                        entry["normal"] = normal
                        entry["change_pct"] = round((value - normal) / normal * 100, 1)
                    values[metric] = entry
                if reading.inlet_flow and reading.outlet_flow:
                    values["flow_imbalance_pct"] = round(
                        (reading.inlet_flow - reading.outlet_flow) / reading.inlet_flow * 100, 2
                    )
            out.append({
                "asset_id": asset.id,
                "name": asset.name,
                "type": asset.asset_type,
                # from the newest reading, like the dashboard: the columns in `assets` are never updated
                "status": plant.asset_status(asset, reading).replace("ok", "normal") if reading else "unknown",
                "health_score": plant.health_score(asset, reading),
                "timestamp": _iso(reading.ts) if reading else None,
                "fault_label": reading.fault_label if reading else None,
                "readings": values,
            })
    return {"assets": out, "count": len(out)}


def active_alerts(asset_id: str | None = None, limit: int = 10) -> dict:
    from app.db.models import Alert

    asset_id = _check_asset(asset_id)
    with _session() as db:
        query = select(Alert).where(Alert.status.in_(("open", "ack")))
        if asset_id:
            query = query.where(Alert.asset_id == asset_id)
        alerts = db.scalars(query.order_by(Alert.created_at.desc()).limit(50)).all()
        alerts = sorted(alerts, key=lambda a: SEVERITY_ORDER.get(a.severity, 9))[: max(1, min(limit, 20))]
        items = [
            {
                "id": a.id,
                "asset_id": a.asset_id,
                "severity": a.severity,
                "status": a.status,
                "type": a.alert_type,
                "title": a.title,
                "message": a.message,
                "recommended_action": a.recommended_action,
                "created_at": _iso(a.created_at),
                "acknowledged_by": a.acknowledged_by,
            }
            for a in alerts
        ]
    return {"alerts": items, "count": len(items)}


def predictions(asset_id: str | None = None) -> dict:
    from app.db.models import Prediction

    asset_id = _check_asset(asset_id)
    with _session() as db:
        query = select(Prediction).order_by(Prediction.ts.desc())
        if asset_id:
            query = query.where(Prediction.asset_id == asset_id)
        latest: dict[str, Prediction] = {}
        for p in db.scalars(query.limit(200)):
            latest.setdefault(p.asset_id, p)
        items = [
            {
                "asset_id": p.asset_id,
                "failure_prob_pct": round(p.failure_prob * 100, 1),
                "rul_hours": p.rul_hours,
                "risk": p.risk_level,
                "top_reasons": p.top_reasons,
                "recommendation": p.recommendation,
                "model_version": p.model_version,
                "timestamp": _iso(p.ts),
            }
            for p in sorted(latest.values(), key=lambda p: -p.failure_prob)
        ]
    if not items:
        return {"predictions": [], "count": 0,
                "note": "No predictive-maintenance output yet (model not running)."}
    return {"predictions": items, "count": len(items)}


NOT_AVAILABLE = {"available": False,
                 "note": "Energy forecast model is not available. Current power draw is "
                         "available from get_latest_readings."}


def energy_forecast(horizon_hours: int = 24) -> dict:
    """Compact summary of the energy forecast for the LLM: totals, peak warnings and
    one point every 3 h (not all hourly points: saves tokens and free-tier quota).
    If the model is missing, say so honestly instead of inventing numbers."""
    try:
        from ml.forecasting.service import get_energy_forecast

        fc = get_energy_forecast(horizon_hours=max(1, min(int(horizon_hours), 168)))
    except Exception:  # module, Prophet or trained model missing
        return NOT_AVAILABLE
    return {
        "available": True,
        "unit": "kW",
        "horizon_hours": fc["horizon_hours"],
        "summary": fc["summary"],
        "peak_threshold_kw": fc["peak_threshold_kw"],
        "peak_warnings": fc["peak_warnings"][:5],
        "every_3h": [{"ds": p["ds"], "kw": p["yhat"]} for p in fc["points"][::3]][:24],
        "mape_pct": fc["mape"],
        "data_source": fc["data_source"],
    }


# ---- LangChain tool wrappers (docstrings are what Gemini reads) -------------------

@tool
def get_latest_readings(asset_id: str | None = None) -> dict:
    """Latest live sensor readings with units, normal values and % change from normal.
    Pass an asset_id (P-101, P-102, C-201, H-301, M-401, PL-1, PL-2, PL-3) for one asset,
    or leave it empty for the whole plant."""
    return latest_readings(asset_id)


@tool
def get_active_alerts(asset_id: str | None = None) -> dict:
    """Open and acknowledged alerts, most severe first: severity, message, recommended
    action and time. Optional asset_id filter."""
    return active_alerts(asset_id)


@tool
def get_predictions(asset_id: str | None = None) -> dict:
    """Predictive maintenance output per machine: failure probability in the next 24 h,
    remaining useful life (hours), risk, top reasons and recommendation."""
    return predictions(asset_id)


@tool
def get_forecast(horizon_hours: int = 24) -> dict:
    """Plant energy (power_kw) forecast for the next hours with peak-load warnings."""
    return energy_forecast(horizon_hours)


TOOLS = [get_latest_readings, get_active_alerts, get_predictions, get_forecast]
TOOLS_BY_NAME = {t.name: t for t in TOOLS}
