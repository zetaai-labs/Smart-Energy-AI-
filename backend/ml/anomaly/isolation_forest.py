
import pandas as pd
from sklearn.ensemble import IsolationForest


# Sensor columns for each equipment type
ASSET_FEATURES = {
    "compressor": [
        "pressure_bar",
        "temperature_c",
        "flow_rate_m3h",
        "vibration_mms",
        "power_kw",
        "rpm"
    ],

    "heat_exchanger": [
        "pressure_bar",
        "temperature_c",
        "flow_rate_m3h",
        "vibration_mms",
        "power_kw",
        "inlet_temperature_c",
        "outlet_temperature_c",
        "inlet_pressure_bar",
        "outlet_pressure_bar",
        "inlet_flow_rate_m3h",
        "outlet_flow_rate_m3h",
        "pressure_drop_bar",
        "thermal_efficiency_pct"
    ],

    "motor": [
        "temperature_c",
        "vibration_mms",
        "power_kw",
        "rpm"
    ],

    "pipeline": [
        "temperature_c",
        "vibration_mms",
        "inlet_pressure_bar",
        "outlet_pressure_bar",
        "inlet_flow_rate_m3h",
        "outlet_flow_rate_m3h"
    ],

    "pump": [
        "pressure_bar",
        "temperature_c",
        "flow_rate_m3h",
        "vibration_mms",
        "power_kw",
        "rpm"
    ]
}


def train_isolation_forest(data, asset_type):
    features = ASSET_FEATURES[asset_type]

    asset_data = data[
        (data["asset_type"] == asset_type) &
        (data["is_anomaly"] == 0)
    ]

    X_train = asset_data[features]

    model = IsolationForest(
        n_estimators=100,
        contamination=0.02,
        random_state=42
    )

    model.fit(X_train)

    # Save the score scale for converting predictions to 0-100
    training_scores = model.decision_function(X_train)
    score_scale = abs(training_scores.min())

    if score_scale == 0:
        score_scale = 1

    model.score_scale_ = score_scale

    return model


def calculate_anomaly_score(model, readings):
    decision_scores = model.decision_function(readings)

    anomaly_scores = 60 - (
        decision_scores / model.score_scale_
    ) * 40

    return pd.Series(anomaly_scores, index=readings.index).clip(0, 100)


def get_severity(score):
    if score > 90:
        return "Critical"
    elif score >= 80:
        return "High"
    elif score >= 70:
        return "Medium"
    elif score >= 60:
        return "Low"
    else:
        return "Normal"


def score_readings(model, data, asset_type):
    features = ASSET_FEATURES[asset_type]

    readings = data[features]

    result = data.copy()

    result["anomaly_score"] = calculate_anomaly_score(
        model,
        readings
    )

    result["severity"] = result["anomaly_score"].apply(
        get_severity
    )

    return result
