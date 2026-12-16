
from datetime import datetime, timezone
from types import SimpleNamespace

from app.db.models import Anomaly
from app.services.anomaly_scorer import ReadingAnomalyScorer


class FakeDB:
    """A simple database substitute for testing."""

    def __init__(self):
        self.added_objects = []

    def add(self, obj):
        self.added_objects.append(obj)


def create_reading(
    pressure=50.0,
    temperature=60.0,
    flow_rate=100.0,
    vibration=2.0,
):
    """Create a sample reading without connecting to the database."""

    return SimpleNamespace(
        asset_id="TEST_ASSET",
        ts=datetime.now(timezone.utc),
        temperature=temperature,
        pressure=pressure,
        flow_rate=flow_rate,
        vibration=vibration,
        power_kw=20.0,
        inlet_pressure=45.0,
        outlet_pressure=40.0,
        inlet_flow=90.0,
        outlet_flow=85.0,
    )


def test_normal_reading_has_no_anomaly():
    scorer = ReadingAnomalyScorer()
    reading = create_reading()

    result = scorer.score_reading(reading)

    assert result["asset_id"] == "TEST_ASSET"
    assert result["score"] == 0
    assert result["anomaly_type"] == "normal"
    assert result["issues"] == []


def test_out_of_range_reading_detects_anomaly():
    scorer = ReadingAnomalyScorer()
    reading = create_reading(pressure=-10.0)

    result = scorer.score_reading(reading)

    assert result["asset_id"] == "TEST_ASSET"
    assert result["score"] == 100
    assert result["anomaly_type"] == "sensor_inconsistency"
    assert result["severity"] == "Critical"
    assert len(result["issues"]) > 0


def test_detected_anomaly_is_added_to_database_session():
    scorer = ReadingAnomalyScorer()
    reading = create_reading(pressure=-10.0)
    db = FakeDB()

    result = scorer.score_and_store(reading, db)

    assert result["score"] == 100
    assert len(db.added_objects) == 1

    saved_anomaly = db.added_objects[0]

    assert isinstance(saved_anomaly, Anomaly)
    assert saved_anomaly.asset_id == "TEST_ASSET"
    assert saved_anomaly.score == 100
    assert saved_anomaly.severity == "critical"
    assert saved_anomaly.anomaly_type == "sensor_inconsistency"
    assert saved_anomaly.details["source"] == "sensor_health"


def test_normal_reading_is_not_saved_as_anomaly():
    scorer = ReadingAnomalyScorer()
    reading = create_reading()
    db = FakeDB()

    result = scorer.score_and_store(reading, db)

    assert result["score"] == 0
    assert len(db.added_objects) == 0
def test_store_anomaly_false_does_not_save_anomaly():
    scorer = ReadingAnomalyScorer()
    reading = create_reading(pressure=-10.0)
    db = FakeDB()

    result = scorer.score_and_store(
        reading,
        db,
        store_anomaly=False,
    )

    assert result["score"] == 100
    assert result["severity"] == "Critical"
    assert len(db.added_objects) == 0

def test_normal_reset_reading_is_not_saved_as_anomaly():
    scorer = ReadingAnomalyScorer()
    reading = create_reading()
    db = FakeDB()

    result = scorer.score_and_store(
        reading,
        db,
        store_anomaly=False,
    )

    assert result["anomaly_type"] == "normal"
    assert result["score"] == 0
    assert result["severity"] == "Normal"
    assert len(db.added_objects) == 0
