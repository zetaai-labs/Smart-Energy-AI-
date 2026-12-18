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
