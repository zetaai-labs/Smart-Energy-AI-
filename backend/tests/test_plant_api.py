"""Anomaly, pipeline, analytics and report endpoints on the seeded test database."""
from datetime import datetime, timezone

import pytest

from app.db.models import Asset, Reading
from app.services import plant


@pytest.fixture()
def pl3_leak(client, db):
    """Newest PL-3 reading shows 14 % of the flow missing at the outlet."""
    reading = Reading(asset_id="PL-3", ts=datetime.now(timezone.utc), temperature=44, pressure=40,
                      flow_rate=650, vibration=0.5, inlet_flow=700, outlet_flow=602,
                      inlet_pressure=48.5, outlet_pressure=35, fault_label="leak")
    db.add(reading)
    db.commit()
    yield reading
    db.delete(reading)
    db.commit()


def test_scores_follow_the_asset_baseline(db, client):
    asset = db.get(Asset, "P-101")
    base = plant.baseline(asset)
    normal = Reading(asset_id="P-101", **{m: base.get(m) for m in plant.METRICS})
    hot = Reading(asset_id="P-101", **{**{m: base.get(m) for m in plant.METRICS}, "vibration": 9.0})
    assert plant.anomaly_score(asset, normal)["score"] < 0.4
    result = plant.anomaly_score(asset, hot)
    assert result["type"] == "high_vibration"
    assert plant.severity_from_score(result["score"]) == "critical"
    assert plant.health_score(asset, hot) < plant.health_score(asset, normal)


def test_anomalies_contract_shape(client):
    body = client.get("/api/anomalies").json()
    assert isinstance(body["anomalies"], list)
    for a in body["anomalies"]:
        assert {"asset_id", "score", "severity", "type", "features"} <= a.keys()


def test_leak_shows_in_anomalies_and_pipeline(client, pl3_leak):
    anomalies = client.get("/api/anomalies", params={"asset_id": "PL-3"}).json()["anomalies"]
    assert anomalies[0]["type"] == "leak"
    assert anomalies[0]["severity"] == "critical"
    assert anomalies[0]["features"]["flow_loss_pct"] == pytest.approx(14.0)

    segments = {s["segment_id"]: s for s in client.get("/api/pipeline/status").json()["segments"]}
    assert segments["PL-3"]["state"] == "leak"
    assert 0.1 <= segments["PL-3"]["leak_position"] <= 0.9
    assert segments["PL-1"]["state"] in ("normal", "warning")


def test_heatmap_has_one_row_per_asset(client):
    body = client.get("/api/anomalies/heatmap", params={"hours": 6}).json()
    assert len(body["hours"]) == 6
    assert len(body["assets"]) == 8
    assert all(0 <= x < 6 and 0 <= y < 8 for x, y, _ in body["cells"])


def test_kpis_and_insights(client):
    kpis = client.get("/api/analytics/kpis").json()
    for key in ("uptime_pct", "mtbf_hours", "mttr_hours", "alerts_by_severity", "energy_intensity_kwh_per_m3", "cost_inr_per_day"):
        assert key in kpis
    assert set(kpis["alerts_by_severity"]) == {"critical", "high", "medium", "low"}
    insights = client.get("/api/analytics/energy-insights").json()
    assert len(insights["top_consumers"]) <= 3
    assert insights["potential_savings_inr_per_day"] >= 0


def test_trends_and_compare(client):
    trends = client.get("/api/analytics/trends").json()
    assert trends["interval"] == "day"
    assert all({"date", "energy_kwh", "throughput_m3", "alerts"} <= p.keys() for p in trends["points"])
    compare = client.get("/api/analytics/history-compare").json()
    assert {"period_a", "period_b", "change_pct"} <= compare.keys()


def test_report_export(client):
    res = client.get("/api/reports/export", params={"format": "csv"})
    assert res.status_code == 200
    assert res.headers["content-type"].startswith("text/csv")
    assert res.text.splitlines()[0].startswith("date,asset_id,readings")
    assert client.get("/api/reports/export", params={"format": "pdf"}).status_code == 501
    assert client.get("/api/reports/export", params={"format": "xls"}).status_code == 422


def test_ml_endpoints_answer_or_say_not_ready(client):
    for path in ("/api/maintenance/predictions", "/api/forecast/energy?horizon=24h"):
        assert client.get(path).status_code in (200, 503)
    assert client.get("/api/forecast/energy?horizon=soon").status_code == 422
