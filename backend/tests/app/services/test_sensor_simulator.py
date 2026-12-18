from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest

from app.db.seed import ASSET_SEED
from app.services.sensor_simulator import (
    FAULT_MODES,
    SENSOR_FIELDS,
    SensorSimulator,
    fault_alert_types,
    fault_applies,
    resolve_fault_type,
)

SPECS = {spec["id"]: spec for spec in ASSET_SEED}


def make_asset(asset_id):
    spec = SPECS[asset_id]
    return SimpleNamespace(
        id=asset_id,
        asset_type=spec["asset_type"],
        metadata_json={"baseline": spec["baseline"]},
    )


def ratio(reading, asset_id, field):
    return reading[field] / SPECS[asset_id]["baseline"][field]


def test_normal_reading_stays_close_to_baseline():
    sim = SensorSimulator()
    reading = sim.generate_reading(make_asset("P-101"))

    for field in ("temperature", "pressure", "flow_rate", "power_kw"):
        assert 0.98 <= ratio(reading, "P-101", field) <= 1.02
    assert reading["fault_label"] == "normal"
    assert reading["extra_metrics"] == {"fault_mode": "normal", "asset_type": "pump"}


def test_sensors_an_asset_does_not_have_stay_empty():
    sim = SensorSimulator()

    motor = sim.generate_reading(make_asset("M-401"))
    assert motor["pressure"] is None
    assert motor["flow_rate"] is None
    assert motor["inlet_flow"] is None

    pipeline = sim.generate_reading(make_asset("PL-1"))
    assert pipeline["power_kw"] is None
    assert pipeline["inlet_flow"] is not None


@pytest.mark.parametrize(
    "asset_id, fault, field, low, high",
    [
        ("H-301", "overheating", "temperature", 1.30, 1.40),
        ("P-101", "bearing_wear", "vibration", 1.90, 2.10),
        ("C-201", "energy_spike", "power_kw", 1.75, 1.85),
        ("PL-3", "pipeline_leak", "outlet_flow", 0.72, 0.78),
        ("PL-3", "pipeline_leak", "outlet_pressure", 0.53, 0.57),
        ("PL-2", "blockage", "outlet_flow", 0.43, 0.47),
        ("P-102", "blockage", "pressure", 1.32, 1.38),
    ],
)
def test_fault_modes_move_their_sensors(asset_id, fault, field, low, high):
    sim = SensorSimulator()
    sim.inject_fault(asset_id, fault)

    reading = sim.generate_reading(make_asset(asset_id))

    assert low <= ratio(reading, asset_id, field) <= high
    assert reading["fault_label"] == fault
    assert reading["extra_metrics"]["fault_mode"] == fault


def test_stuck_sensor_freezes_every_value():
    sim = SensorSimulator()
    asset = make_asset("C-201")
    sim.generate_reading(asset)  # last normal reading

    sim.inject_fault("C-201", "stuck_sensor")
    first = sim.generate_reading(asset)
    second = sim.generate_reading(asset)

    for field in SENSOR_FIELDS:
        assert first[field] == second[field]
    assert second["fault_label"] == "stuck_sensor"


def test_reset_returns_to_normal():
    sim = SensorSimulator()
    sim.inject_fault("H-301", "overheating")
    sim.reset_fault("H-301")

    reading = sim.generate_reading(make_asset("H-301"))

    assert sim.active_fault("H-301") is None
    assert reading["fault_label"] == "normal"
    assert ratio(reading, "H-301", "temperature") < 1.02


def test_unknown_fault_is_rejected():
    with pytest.raises(ValueError):
        SensorSimulator().inject_fault("P-101", "meltdown")


def test_aliases_map_to_fault_modes():
    assert resolve_fault_type("high_temperature") == "overheating"
    assert resolve_fault_type("high_vibration") == "bearing_wear"
    assert resolve_fault_type("high_pressure") == "blockage"
    assert resolve_fault_type("leak") == "pipeline_leak"
    assert resolve_fault_type(" Energy_Spike ") == "energy_spike"
    assert resolve_fault_type("meltdown") is None
    assert resolve_fault_type(None) is None
    assert set(map(resolve_fault_type, FAULT_MODES)) == set(FAULT_MODES)


def test_fault_alert_types_include_legacy_names():
    assert fault_alert_types("overheating") == {"overheating", "high_temperature"}
    assert fault_alert_types("stuck_sensor") == {"stuck_sensor"}


def test_fault_applies_only_where_the_sensor_exists():
    assert fault_applies(make_asset("PL-3"), "pipeline_leak")
    assert not fault_applies(make_asset("M-401"), "pipeline_leak")
    assert not fault_applies(make_asset("PL-1"), "energy_spike")
    assert not fault_applies(make_asset("M-401"), "blockage")
    for fault in FAULT_MODES:
        assert fault_applies(make_asset("H-301"), fault)


def test_fault_with_duration_expires():
    sim = SensorSimulator()
    expires_at = sim.inject_fault("P-101", "overheating", duration_s=30)
    sim.inject_fault("P-102", "bearing_wear")  # no duration: stays

    assert expires_at is not None
    assert sim.expire_faults() == []

    later = datetime.now(timezone.utc) + timedelta(seconds=31)
    assert sim.expire_faults(now=later) == [("P-101", "overheating")]
    assert sim.active_fault("P-101") is None
    assert sim.active_fault("P-102") == "bearing_wear"


def test_reinject_without_duration_clears_expiry():
    sim = SensorSimulator()
    sim.inject_fault("P-101", "overheating", duration_s=30)
    sim.inject_fault("P-101", "overheating")

    assert sim.fault_expires_at("P-101") is None
