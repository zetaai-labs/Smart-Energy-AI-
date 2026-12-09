
from datetime import datetime

import pytest

from backend.ml.anomaly.features import (
    calculate_rolling_mean,
    calculate_rolling_std,
    calculate_z_score,
    calculate_rate_of_change,
    calculate_difference_from_normal
)


# Sample sensor readings
def get_readings():
    return [
        {"timestamp": datetime(2026, 12, 8, 10, 0), "value": 10},
        {"timestamp": datetime(2026, 12, 8, 10, 1), "value": 20},
        {"timestamp": datetime(2026, 12, 8, 10, 2), "value": 30},
    ]


# 1. Test Rolling Mean
def test_calculate_rolling_mean():
    readings = get_readings()

    result = calculate_rolling_mean(readings)

    assert result == [10.0, 15.0, 20.0]


# 2. Test Rolling Standard Deviation
def test_calculate_rolling_std():
    readings = get_readings()

    result = calculate_rolling_std(readings)

    assert result[0] == 0
    assert round(result[1], 2) == 5.00
    assert round(result[2], 2) == 8.16


# 3. Test Z-score

def test_calculate_z_score():
    readings = get_readings()

    result = calculate_z_score(readings)

    assert result[0] == 0
    assert result[1] == 0
    assert round(result[2], 2) == 3.00


# 4. Test Rate of Change
def test_calculate_rate_of_change():
    readings = get_readings()

    result = calculate_rate_of_change(readings)

    assert result[0] == 0
    assert round(result[1], 4) == 0.1667
    assert round(result[2], 4) == 0.1667


# 5. Test Empty Input
def test_empty_readings():
    readings = []

    assert calculate_rolling_mean(readings) == []
    assert calculate_rolling_std(readings) == []
    assert calculate_z_score(readings) == []
    assert calculate_rate_of_change(readings) == []


# 6. Test Single Reading
def test_single_reading():
    readings = [
        {"timestamp": datetime(2026, 12, 8, 10, 0), "value": 10}
    ]

    assert calculate_rolling_mean(readings) == [10.0]
    assert calculate_rolling_std(readings) == [0]
    assert calculate_z_score(readings) == [0]
    assert calculate_rate_of_change(readings) == [0]


# 7. Test Missing Value
def test_missing_value():
    readings = [
        {"timestamp": datetime(2026, 12, 8, 10, 0)}
    ]

    with pytest.raises(KeyError):
        calculate_rolling_mean(readings)


# 8. Test Same Timestamp
def test_same_timestamp():
    readings = [
        {"timestamp": datetime(2026, 12, 8, 10, 0), "value": 10},
        {"timestamp": datetime(2026, 12, 8, 10, 0), "value": 20},
    ]

    result = calculate_rate_of_change(readings)

    assert result == [0, 0]


# 9. Test Decreasing Sensor Values
def test_decreasing_values():
    readings = [
        {"timestamp": datetime(2026, 12, 8, 10, 0), "value": 30},
        {"timestamp": datetime(2026, 12, 8, 10, 1), "value": 20},
    ]

    result = calculate_rate_of_change(readings)

    assert result == [0, -10 / 60]


# 10. Test Invalid Timestamp
def test_invalid_timestamp():
    readings = [
        {"timestamp": "hello", "value": 10}
    ]

    with pytest.raises(ValueError):
        calculate_rolling_mean(readings)
# 11. Test Difference from Normal Value
def test_calculate_difference_from_normal():
    readings = get_readings()

    result = calculate_difference_from_normal(
        readings, normal_value=15
    )

    assert result == [-5, 5, 15]

def test_rate_of_change_with_missing_value():
    readings = [
        {"timestamp": datetime(2026, 1, 1, 10, 0), "value": 10},
        {"timestamp": datetime(2026, 1, 1, 10, 1), "value": None},
        {"timestamp": datetime(2026, 1, 1, 10, 2), "value": 30},
    ]

    result = calculate_rate_of_change(readings)

    assert result == [0, 0, 0]


def test_difference_from_normal_with_missing_value():
    readings = get_readings()
    readings[1]["value"] = None

    result = calculate_difference_from_normal(
        readings, normal_value=15
    )

    assert result == [-5, None, 15]