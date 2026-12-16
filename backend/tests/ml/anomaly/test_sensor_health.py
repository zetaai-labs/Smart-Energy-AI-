
from datetime import datetime, timedelta, timezone

from backend.ml.anomaly.sensor_health import (
    AnomalyScorer,
    check_missing_reading,
    check_physical_range,
    check_stuck_sensor,
)


def make_timestamp(second):
    start_time = datetime(
        2026, 12, 10, 10, 0, 0,
        tzinfo=timezone.utc,
    )

    return (start_time + timedelta(seconds=second)).isoformat()


def test_missing_reading():
    assert check_missing_reading(None) is True


def test_available_reading():
    assert check_missing_reading(25.5) is False


def test_stuck_sensor_for_complete_60_seconds():
    readings = []

    for second in range(61):
        readings.append({
            "timestamp": make_timestamp(second),
            "value": 25,
        })

    result = check_stuck_sensor(
        readings,
        make_timestamp(60),
    )

    assert result is True


def test_stuck_sensor_with_missing_time_interval():
    readings = [
        {
            "timestamp": make_timestamp(0),
            "value": 25,
        },
        {
            "timestamp": make_timestamp(1),
            "value": 25,
        },
        {
            "timestamp": make_timestamp(60),
            "value": 25,
        },
    ]

    result = check_stuck_sensor(
        readings,
        make_timestamp(60),
    )

    assert result is False


def test_sensor_values_are_changing():
    readings = []

    for second in range(61):
        readings.append({
            "timestamp": make_timestamp(second),
            "value": 25 if second % 2 == 0 else 26,
        })

    result = check_stuck_sensor(
        readings,
        make_timestamp(60),
    )

    assert result is False


def test_temperature_above_hard_limit():
    scorer = AnomalyScorer()

    result = scorer.score({
        "asset_id": "P-101",
        "timestamp": make_timestamp(0),
        "temperature": 501,
    })

    assert any(
        issue["type"] == "out_of_range"
        for issue in result["issues"]
    )


def test_negative_flow_is_out_of_range():
    scorer = AnomalyScorer()

    result = scorer.score({
        "asset_id": "P-101",
        "timestamp": make_timestamp(0),
        "flow_rate": -5,
    })

    assert check_physical_range(
        "flow_rate",
        -5,
        {"flow_rate": {"min": 0}},
    ) is True

    assert any(
        issue["type"] == "out_of_range"
        for issue in result["issues"]
    )


def test_missing_sensor_after_more_than_10_seconds():
    scorer = AnomalyScorer()

    # First, the sensor sends a valid value.
    scorer.score({
        "asset_id": "P-101",
        "timestamp": make_timestamp(0),
        "temperature": 62,
    })

    # The sensor then sends missing values.
    result = None

    for second in range(1, 13):
        result = scorer.score({
            "asset_id": "P-101",
            "timestamp": make_timestamp(second),
            "temperature": None,
        })

    assert result is not None

    assert any(
        issue["type"] == "missing_data"
        for issue in result["issues"]
    )


def test_missing_sensor_recovers_when_value_returns():
    scorer = AnomalyScorer()

    scorer.score({
        "asset_id": "P-101",
        "timestamp": make_timestamp(0),
        "temperature": 62,
    })

    scorer.score({
        "asset_id": "P-101",
        "timestamp": make_timestamp(1),
        "temperature": None,
    })

    result = scorer.score({
        "asset_id": "P-101",
        "timestamp": make_timestamp(2),
        "temperature": 63,
    })

    assert not any(
        issue["type"] == "missing_data"
        for issue in result["issues"]
    )


def test_normal_reading_has_no_sensor_health_issue():
    scorer = AnomalyScorer()

    result = scorer.score({
        "asset_id": "P-101",
        "timestamp": make_timestamp(0),
        "temperature": 62,
        "pressure": 18,
        "flow_rate": 320,
        "vibration": 2.1,
        "power_kw": 185,
    })

    assert result["issues"] == []
    assert result["score"] == 0
    assert result["type"] == "normal"


def test_sudden_spike_with_related_sensors_unchanged():
    scorer = AnomalyScorer(
        spike_thresholds={
            "pressure": 10,
        },
        spike_return_tolerances={
            "pressure": 1,
        },
    )

    # Normal baseline.
    scorer.score({
        "asset_id": "P-101",
        "timestamp": make_timestamp(0),
        "temperature": 62,
        "pressure": 18,
        "flow_rate": 320,
    })

    # One pressure spike. Other available sensors do not change.
    scorer.score({
        "asset_id": "P-101",
        "timestamp": make_timestamp(1),
        "temperature": 62,
        "pressure": 40,
        "flow_rate": 320,
    })

    # Pressure returns close to its previous value.
    result = scorer.score({
        "asset_id": "P-101",
        "timestamp": make_timestamp(2),
        "temperature": 62,
        "pressure": 18,
        "flow_rate": 320,
    })

    assert any(
        issue["type"] == "sudden_spike"
        for issue in result["issues"]
    )


def test_related_sensor_change_prevents_spike_classification():
    scorer = AnomalyScorer(
        spike_thresholds={
            "pressure": 10,
        },
        spike_return_tolerances={
            "pressure": 1,
        },
    )

    scorer.score({
        "asset_id": "P-101",
        "timestamp": make_timestamp(0),
        "temperature": 62,
        "pressure": 18,
        "flow_rate": 320,
    })

    # Pressure and temperature both change.
    scorer.score({
        "asset_id": "P-101",
        "timestamp": make_timestamp(1),
        "temperature": 70,
        "pressure": 40,
        "flow_rate": 320,
    })

    result = scorer.score({
        "asset_id": "P-101",
        "timestamp": make_timestamp(2),
        "temperature": 62,
        "pressure": 18,
        "flow_rate": 320,
    })

    assert not any(
        issue["type"] == "sudden_spike"
        for issue in result["issues"]
    )


def test_scorer_requires_asset_id():
    scorer = AnomalyScorer()

    try:
        scorer.score({
            "timestamp": make_timestamp(0),
            "temperature": 62,
        })
    except ValueError as error:
        assert "asset_id" in str(error)
    else:
        raise AssertionError("Expected ValueError for missing asset_id")
