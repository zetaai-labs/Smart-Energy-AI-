"""Combined anomaly engine: Isolation Forest + rules + safety limits (Pavani, Day 11)."""
from datetime import datetime, timedelta, timezone

import pytest

pytest.importorskip("sklearn")

from app.db.models import Asset, Reading  # noqa: E402
from app.db.seed import ASSET_SEED  # noqa: E402
from app.services import anomaly_engine  # noqa: E402

SEED = {a["id"]: a for a in ASSET_SEED}


def asset(asset_id):
    a = SEED[asset_id]
    return Asset(id=asset_id, name=a["name"], asset_type=a["asset_type"], metadata_json={"baseline": a["baseline"]})


def reading(asset_id, minutes_ago=0, **changes):
    values = {k: v for k, v in SEED[asset_id]["baseline"].items()
              if k in ("temperature", "pressure", "flow_rate", "vibration", "power_kw", "inlet_flow", "outlet_flow")}
    values.update(changes)
    return Reading(asset_id=asset_id, ts=datetime.now(timezone.utc) - timedelta(minutes=minutes_ago), **values)


def test_normal_readings_are_not_listed():
    for asset_id in ("P-101", "C-201", "H-301", "M-401", "PL-1"):
        recent = [reading(asset_id, i) for i in range(3)]
        assert anomaly_engine.live_anomaly(asset(asset_id), recent) is None, asset_id


def test_safety_limit_is_critical_at_once():
    row = anomaly_engine.live_anomaly(asset("P-101"), [reading("P-101", vibration=10.1)])
    assert row["severity"] == "critical"
    assert row["type"] == "high_vibration"
    assert row["sop"] == "SOP-MT-01"
    assert 0 <= row["score"] <= 1                      # the page expects 0-1


def test_pipeline_leak():
    row = anomaly_engine.live_anomaly(asset("PL-3"), [reading("PL-3", outlet_flow=700 * 0.88)])
    assert row["type"] == "leak" and row["severity"] == "critical"
    assert row["sop"] == "SOP-PL-01"


def test_one_odd_reading_is_not_an_alarm():
    """A medium deviation must last 3 readings before it is listed."""
    a = asset("M-401")
    odd = reading("M-401", power_kw=450 * 1.13)        # +13 %: above warning, below critical
    assert anomaly_engine.live_anomaly(a, [odd, reading("M-401", 1), reading("M-401", 2)]) is None
    three = [reading("M-401", i, power_kw=450 * 1.13) for i in range(3)]
    row = anomaly_engine.live_anomaly(a, three)
    assert row is not None and row["type"] == "energy_spike"


def test_every_type_has_an_action():
    for kind, (action, sop) in anomaly_engine.ACTIONS.items():
        assert action and sop.startswith("SOP-"), kind


def test_api_lists_injected_fault(client):
    r = client.post("/api/demo/inject-fault", json={"asset_id": "H-301", "fault_type": "high_temperature"})
    assert r.status_code == 200
    try:
        rows = client.get("/api/anomalies", params={"asset_id": "H-301"}).json()["anomalies"]
        live = [a for a in rows if a["source"] == "live"]
        assert live and live[0]["severity"] == "critical" and live[0]["type"] == "overheating"
        assert live[0]["recommended_action"]
    finally:
        client.post("/api/demo/reset", params={"asset_id": "H-301"})


def test_pipeline_blockage():
    # upstream pressure up 15 %, flow down 12 %: Pavani's pipeline detector says blockage
    row = anomaly_engine.live_anomaly(asset("PL-1"), [reading(
        "PL-1", inlet_pressure=56 * 1.15, outlet_pressure=54, inlet_flow=800 * 0.88, outlet_flow=798 * 0.88)])
    assert row["type"] == "blockage" and row["severity"] == "critical"
    assert row["sop"] == "SOP-PL-02"


@pytest.mark.parametrize("asset_id, fault, page_state", [("PL-1", "high_pressure", "blockage"),
                                                         ("PL-3", "pipeline_leak", "leak")])
def test_demo_pipeline_faults_show_on_both_pages(client, asset_id, fault, page_state):
    r = client.post("/api/demo/inject-fault", json={"asset_id": asset_id, "fault_type": fault})
    assert r.status_code == 200, r.text
    try:
        segments = {s["segment_id"]: s for s in client.get("/api/pipeline/status").json()["segments"]}
        assert segments[asset_id]["state"] == page_state                    # Pipeline Flow page
        rows = client.get("/api/anomalies", params={"asset_id": asset_id}).json()["anomalies"]
        assert any(a["source"] == "live" and a["severity"] == "critical" for a in rows)   # Anomaly Center
    finally:
        client.post("/api/demo/reset", params={"asset_id": asset_id})
