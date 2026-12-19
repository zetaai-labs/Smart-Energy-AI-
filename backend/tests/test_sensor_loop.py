"""Continuous sensor loop: one tick, the off-by-default switch, and start/stop
with the app lifespan. Runs on the throwaway SQLite test DB (see conftest.py)."""
import asyncio
import time

from fastapi.testclient import TestClient
from sqlalchemy import delete, func, select

import app.main as main_module
from app.config import Settings, settings
from app.db.models import Asset, Reading


def test_simulator_is_off_by_default():
    assert Settings.model_fields["simulator_enabled"].default is False
    assert settings.simulator_enabled is False  # conftest keeps it off in tests


def test_one_tick_adds_one_reading_per_asset(client, db):
    start_id = db.scalar(select(func.max(Reading.id))) or 0
    asset_ids = set(db.scalars(select(Asset.id)))
    try:
        main_module.generate_sensor_readings()

        new = db.scalars(select(Reading).where(Reading.id > start_id)).all()
        assert sorted(r.asset_id for r in new) == sorted(asset_ids)
        assert all(r.fault_label == "normal" for r in new)
    finally:
        # Remove only the rows this test added.
        db.execute(delete(Reading).where(Reading.id > start_id))
        db.commit()


def test_lifespan_starts_and_stops_the_loop_only_when_enabled(client, monkeypatch):
    events = []

    async def fake_loop():
        events.append("started")
        try:
            await asyncio.Event().wait()
        except asyncio.CancelledError:
            events.append("cancelled")
            raise

    monkeypatch.setattr(main_module, "sensor_background_loop", fake_loop)

    with TestClient(main_module.app):
        pass
    assert events == []

    monkeypatch.setattr(settings, "simulator_enabled", True)
    with TestClient(main_module.app):
        deadline = time.monotonic() + 5
        while not events and time.monotonic() < deadline:
            time.sleep(0.01)
    assert events == ["started", "cancelled"]


def test_demo_fault_survives_the_sensor_loop(client, db, monkeypatch):
    """The loop must keep an injected fault until reset, with the right type."""
    monkeypatch.setattr(settings, "simulator_enabled", True)
    start_id = db.scalar(select(func.max(Reading.id))) or 0
    faults = {
        "PL-3": ("pipeline_leak", "leak"),
        "PL-1": ("high_pressure", "blockage"),
        "H-301": ("high_temperature", "overheating"),
        "P-101": ("high_vibration", "high_vibration"),
    }

    def live():
        rows = client.get("/api/anomalies").json()["anomalies"]
        return {r["asset_id"]: r["type"] for r in rows if r["source"] == "live"}

    try:
        for asset_id, (fault, _) in faults.items():
            body = {"asset_id": asset_id, "fault_type": fault}
            assert client.post("/api/demo/inject-fault", json=body).status_code == 200
        for _ in range(4):
            main_module.generate_sensor_readings()

        assert live() == {a: kind for a, (_, kind) in faults.items()}
        segments = client.get("/api/pipeline/status").json()["segments"]
        assert {s["segment_id"]: s["state"] for s in segments} == {
            "PL-1": "blockage", "PL-2": "normal", "PL-3": "leak",
        }

        for asset_id in faults:
            client.post("/api/demo/reset", params={"asset_id": asset_id})
        main_module.generate_sensor_readings()
        assert live() == {}
    finally:
        for asset_id in faults:
            main_module.sensor_simulator.clear_fault(asset_id)
        db.execute(delete(Reading).where(Reading.id > start_id))
        db.commit()


def test_healthy_pipelines_never_show_a_warning(client, db):
    start_id = db.scalar(select(func.max(Reading.id))) or 0
    try:
        for _ in range(40):
            main_module.generate_sensor_readings()
            segments = client.get("/api/pipeline/status").json()["segments"]
            assert {s["state"] for s in segments} == {"normal"}
    finally:
        db.execute(delete(Reading).where(Reading.id > start_id))
        db.commit()
