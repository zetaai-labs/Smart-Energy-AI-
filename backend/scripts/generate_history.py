
import csv
import random
import math
from datetime import datetime, timedelta, timezone
from pathlib import Path

# --------------------------------------------------
# PROJECT CONFIGURATION
# --------------------------------------------------

BASE_DIR = Path(__file__).resolve().parents[1]
OUTPUT_DIR = BASE_DIR / "data"
OUTPUT_FILE = OUTPUT_DIR / "history.csv"

OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

rng = random.Random(42)

INTERVAL_MINUTES = 5
DAYS = 7

TOTAL_STEPS = (DAYS * 24 * 60) // INTERVAL_MINUTES

# --------------------------------------------------
# ASSET BASELINES
# Values follow the current PetroSense seed configuration.
# --------------------------------------------------

ASSETS = {
    "P-101": {
        "asset_type": "pump",
        "temperature": 62.0,
        "pressure": 18.0,
        "flow": 320.0,
        "vibration": 2.1,
        "power": 185.0,
        "rpm": 1450.0,
    },
    "P-102": {
        "asset_type": "pump",
        "temperature": 60.0,
        "pressure": 17.5,
        "flow": 310.0,
        "vibration": 2.0,
        "power": 180.0,
        "rpm": 1450.0,
    },
    "C-201": {
        "asset_type": "compressor",
        "temperature": 95.0,
        "pressure": 42.0,
        "flow": 1500.0,
        "vibration": 3.2,
        "power": 950.0,
        "rpm": 3000.0,
    },
    "H-301": {
        "asset_type": "heat_exchanger",
        "temperature": 285.0,
        "pressure": 12.0,
        "flow": 410.0,
        "vibration": 1.2,
        "power": 620.0,
        "rpm": None,

        # Heat exchanger-specific baseline
        "inlet_temperature": 300.0,
        "outlet_temperature": 285.0,
        "inlet_pressure": 13.0,
        "outlet_pressure": 12.0,
        "inlet_flow": 410.0,
        "outlet_flow": 410.0,
        "thermal_efficiency": 82.0,
    },
    "M-401": {
        "asset_type": "motor",
        "temperature": 72.0,
        "pressure": None,
        "flow": None,
        "vibration": 2.6,
        "power": 450.0,
        "rpm": 1500.0,
    },
    "PL-1": {
        "asset_type": "pipeline",
        "temperature": 48.0,
        "pressure": 55.0,
        "flow": 800.0,
        "vibration": 0.6,
        "power": None,
        "rpm": None,
        "inlet_pressure": 56.0,
        "outlet_pressure": 54.0,
        "inlet_flow": 800.0,
        "outlet_flow": 798.0,
    },
    "PL-2": {
        "asset_type": "pipeline",
        "temperature": 46.0,
        "pressure": 52.0,
        "flow": 760.0,
        "vibration": 0.6,
        "power": None,
        "rpm": None,
        "inlet_pressure": 53.0,
        "outlet_pressure": 51.0,
        "inlet_flow": 760.0,
        "outlet_flow": 758.0,
    },
    "PL-3": {
        "asset_type": "pipeline",
        "temperature": 44.0,
        "pressure": 48.0,
        "flow": 700.0,
        "vibration": 0.5,
        "power": None,
        "rpm": None,
        "inlet_pressure": 49.0,
        "outlet_pressure": 47.0,
        "inlet_flow": 700.0,
        "outlet_flow": 698.0,
    },
}

# --------------------------------------------------
# ASSET-SPECIFIC FAULT SCHEDULE
#
# Values are step numbers.
# One step = 5 minutes.
# Faults gradually develop, remain active, then recover.
# --------------------------------------------------

FAULT_SCHEDULE = {
    "P-101": [
        ("pump_cavitation", 260, 390),
    ],
    "P-102": [
        ("pump_cavitation", 900, 1030),
        ("sensor_drift", 1400, 1600),
    ],
    "C-201": [
        ("compressor_surge", 500, 620),
        ("sensor_drift", 1300, 1500),
    ],
    "H-301": [
        ("heat_exchanger_fouling", 600, 1050),
    ],
    "M-401": [
        ("motor_bearing_wear", 1000, 1250),
    ],
    "PL-1": [
        ("pipeline_leak", 400, 520),
    ],
    "PL-2": [
        ("pipeline_leak", 1050, 1170),
    ],
    "PL-3": [
        ("pipeline_leak", 1500, 1620),
    ],
}

FAULT_MODES = [
    "pump_cavitation",
    "compressor_surge",
    "heat_exchanger_fouling",
    "motor_bearing_wear",
    "pipeline_leak",
    "sensor_drift",
]

# --------------------------------------------------
# CSV COLUMNS
# --------------------------------------------------

FIELDNAMES = [
    "timestamp",
    "asset_id",
    "asset_type",
    "pressure_bar",
    "temperature_c",
    "flow_rate_m3h",
    "vibration_mms",
    "power_kw",
    "rpm",

    # Equipment-specific measurements
    "inlet_temperature_c",
    "outlet_temperature_c",
    "inlet_pressure_bar",
    "outlet_pressure_bar",
    "inlet_flow_rate_m3h",
    "outlet_flow_rate_m3h",
    "pressure_drop_bar",
    "thermal_efficiency_pct",

    # ML labels
    "fault_mode",
    "fault_severity",
    "is_anomaly",
    "anomaly_score",
]

# --------------------------------------------------
# HELPER FUNCTIONS
# --------------------------------------------------

def clamp(value, minimum, maximum):
    return max(minimum, min(value, maximum))


def noisy(value, percentage=0.01, minimum_noise=0.0):
    """Add small realistic sensor noise."""
    if value is None:
        return None

    standard_deviation = max(
        abs(value) * percentage,
        minimum_noise
    )

    return value + rng.gauss(0, standard_deviation)


def get_daily_cycle(step):
    """24-hour operating load variation."""
    return math.sin(2 * math.pi * (step % 288) / 288)


def get_fault_for_step(asset_id, step):
    """Return active fault and its gradual severity."""

    for fault_mode, start, end in FAULT_SCHEDULE.get(asset_id, []):

        if start <= step < end:

            progress = (step - start) / (end - start)

            # Gradual fault development
            if progress < 0.25:
                severity = progress / 0.25

            # Stable fault period
            elif progress < 0.75:
                severity = 1.0

            # Gradual recovery
            else:
                severity = (1.0 - progress) / 0.25

            return fault_mode, clamp(severity, 0.0, 1.0)

    return "normal", 0.0


# --------------------------------------------------
# FAULT BEHAVIOUR
# --------------------------------------------------

def apply_fault(
    asset_id,
    fault_mode,
    severity,
    values,
):
    """Apply equipment-specific fault behaviour."""

    if fault_mode == "normal" or severity <= 0:
        return values

    if fault_mode == "pump_cavitation":
        # Unstable pressure and reduced flow
        values["pressure"] *= (1 - 0.18 * severity)
        values["flow"] *= (1 - 0.22 * severity)
        values["vibration"] *= (1 + 1.0 * severity)
        values["temperature"] += 8.0 * severity
        values["power"] *= (1 + 0.06 * severity)

    elif fault_mode == "compressor_surge":
        # Pressure and flow instability
        oscillation = math.sin(severity * 12)

        values["pressure"] *= (
            1 - 0.14 * severity + 0.04 * oscillation * severity
        )
        values["flow"] *= (1 - 0.25 * severity)
        values["vibration"] *= (1 + 0.8 * severity)
        values["temperature"] += 12.0 * severity
        values["power"] *= (1 + 0.08 * severity)

    elif fault_mode == "heat_exchanger_fouling":
        # H-301: reduced heat-transfer efficiency.
        # Outlet temperature moves closer to inlet temperature.
        inlet_temp = values["inlet_temperature"]
        outlet_temp = values["outlet_temperature"]

        values["thermal_efficiency"] = (
            82.0 - 27.0 * severity
        )

        values["outlet_temperature"] = (
            outlet_temp + 10.0 * severity
        )

        values["temperature"] = values["outlet_temperature"]

        # Pressure drop increases due to tube-side fouling.
        values["outlet_pressure"] = (
            values["outlet_pressure"] - 1.2 * severity
        )

        values["pressure_drop"] = (
            values["inlet_pressure"] - values["outlet_pressure"]
        )

        values["pressure"] = values["outlet_pressure"]

        values["flow"] *= (1 - 0.08 * severity)
        values["power"] *= (1 + 0.04 * severity)

    elif fault_mode == "motor_bearing_wear":
        # Increasing bearing friction and heat
        values["vibration"] *= (1 + 1.8 * severity)
        values["temperature"] += 22.0 * severity
        values["power"] *= (1 + 0.10 * severity)

    elif fault_mode == "pipeline_leak":
        # Pressure loss and inlet/outlet flow imbalance
        values["outlet_pressure"] -= 5.0 * severity
        values["pressure"] = (
            values["inlet_pressure"] + values["outlet_pressure"]
        ) / 2

        values["outlet_flow"] *= (1 - 0.16 * severity)
        values["flow"] = values["outlet_flow"]

        values["vibration"] *= (1 + 0.25 * severity)

    elif fault_mode == "sensor_drift":
        # Measurement bias, not a real physical equipment failure.
        # Temperature sensor gradually reads higher.
        values["temperature"] += 8.0 * severity

        if values["pressure"] is not None:
            values["pressure"] += 0.8 * severity

    return values


# --------------------------------------------------
# GENERATE ONE SENSOR READING
# --------------------------------------------------

def generate_reading(asset_id, baseline, timestamp, step):

    daily = get_daily_cycle(step)

    asset_type = baseline["asset_type"]

    # Normal operating readings with small fluctuations
    values = {
        "temperature": noisy(
            baseline["temperature"] + daily * 1.5,
            0.006,
            0.05,
        ),
        "pressure": noisy(
            baseline["pressure"] + daily * 0.2
            if baseline["pressure"] is not None else None,
            0.005,
            0.01,
        ),
        "flow": noisy(
            baseline["flow"] + daily * 5
            if baseline["flow"] is not None else None,
            0.006,
            0.05,
        ),
        "vibration": noisy(
            baseline["vibration"],
            0.025,
            0.01,
        ),
        "power": noisy(
            baseline["power"] + daily * 3
            if baseline["power"] is not None else None,
            0.008,
            0.1,
        ),
        "rpm": noisy(
            baseline["rpm"],
            0.003,
            1.0,
        ),

        "inlet_temperature": baseline.get("inlet_temperature"),
        "outlet_temperature": baseline.get("outlet_temperature"),
        "inlet_pressure": baseline.get("inlet_pressure"),
        "outlet_pressure": baseline.get("outlet_pressure"),
        "inlet_flow": baseline.get("inlet_flow"),
        "outlet_flow": baseline.get("outlet_flow"),
        "pressure_drop": None,
        "thermal_efficiency": baseline.get("thermal_efficiency"),
    }

    # Add small noise to equipment-specific measurements
    for key in (
        "inlet_temperature",
        "outlet_temperature",
        "inlet_pressure",
        "outlet_pressure",
        "inlet_flow",
        "outlet_flow",
    ):
        if values[key] is not None:
            values[key] = noisy(values[key], 0.005, 0.01)

    # Heat exchanger normal pressure drop
    if asset_type == "heat_exchanger":
        values["pressure_drop"] = (
            values["inlet_pressure"] - values["outlet_pressure"]
        )
        values["pressure"] = values["outlet_pressure"]
        values["temperature"] = values["outlet_temperature"]

    # Pipeline normal pressure and flow
    if asset_type == "pipeline":
        values["pressure"] = (
            values["inlet_pressure"] + values["outlet_pressure"]
        ) / 2
        values["flow"] = values["outlet_flow"]

    # Identify asset-specific fault
    fault_mode, severity = get_fault_for_step(asset_id, step)

    # Apply gradual fault progression
    values = apply_fault(
        asset_id,
        fault_mode,
        severity,
        values,
    )

    # Sensor drift is a measurement issue; do not change physical
    # equipment-specific inlet/outlet measurements.
    if fault_mode == "sensor_drift":
        if asset_type == "heat_exchanger":
            values["outlet_temperature"] = values["temperature"]
        elif asset_type == "pipeline":
            pass

    # Generate anomaly score
    if fault_mode == "normal":
        anomaly_score = rng.uniform(0.01, 0.12)
    else:
        anomaly_score = clamp(
            0.12 + severity * 0.83 + rng.uniform(-0.025, 0.025),
            0.0,
            1.0,
        )

    is_anomaly = int(
        fault_mode != "normal" and severity >= 0.20
    )

    # Avoid invalid negative measurements
    for key in (
        "temperature",
        "pressure",
        "flow",
        "vibration",
        "power",
        "rpm",
        "inlet_pressure",
        "outlet_pressure",
        "inlet_flow",
        "outlet_flow",
        "pressure_drop",
        "thermal_efficiency",
    ):
        if values.get(key) is not None:
            values[key] = max(0.0, values[key])

    return {
        "timestamp": timestamp.isoformat(),
        "asset_id": asset_id,
        "asset_type": asset_type,

        "pressure_bar": round(values["pressure"], 3)
        if values["pressure"] is not None else "",

        "temperature_c": round(values["temperature"], 3),

        "flow_rate_m3h": round(values["flow"], 3)
        if values["flow"] is not None else "",

        "vibration_mms": round(values["vibration"], 3),

        "power_kw": round(values["power"], 3)
        if values["power"] is not None else "",

        "rpm": round(values["rpm"], 3)
        if values["rpm"] is not None else "",

        "inlet_temperature_c": round(values["inlet_temperature"], 3)
        if values["inlet_temperature"] is not None else "",

        "outlet_temperature_c": round(values["outlet_temperature"], 3)
        if values["outlet_temperature"] is not None else "",

        "inlet_pressure_bar": round(values["inlet_pressure"], 3)
        if values["inlet_pressure"] is not None else "",

        "outlet_pressure_bar": round(values["outlet_pressure"], 3)
        if values["outlet_pressure"] is not None else "",

        "inlet_flow_rate_m3h": round(values["inlet_flow"], 3)
        if values["inlet_flow"] is not None else "",

        "outlet_flow_rate_m3h": round(values["outlet_flow"], 3)
        if values["outlet_flow"] is not None else "",

        "pressure_drop_bar": round(values["pressure_drop"], 3)
        if values["pressure_drop"] is not None else "",

        "thermal_efficiency_pct": round(values["thermal_efficiency"], 3)
        if values["thermal_efficiency"] is not None else "",

        "fault_mode": fault_mode,
        "fault_severity": round(severity, 3),
        "is_anomaly": is_anomaly,
        "anomaly_score": round(anomaly_score, 3),
    }


# --------------------------------------------------
# GENERATE COMPLETE HISTORICAL DATASET
# --------------------------------------------------

def generate_history():

    end_time = datetime.now(timezone.utc)
    start_time = end_time - timedelta(days=DAYS)

    rows = []

    for asset_id, baseline in ASSETS.items():

        for step in range(TOTAL_STEPS):

            timestamp = start_time + timedelta(
                minutes=step * INTERVAL_MINUTES
            )

            reading = generate_reading(
                asset_id=asset_id,
                baseline=baseline,
                timestamp=timestamp,
                step=step,
            )

            rows.append(reading)

    # Sort chronologically
    rows.sort(
        key=lambda row: (
            row["timestamp"],
            row["asset_id"],
        )
    )

    # Write CSV
    with open(
        OUTPUT_FILE,
        "w",
        newline="",
        encoding="utf-8",
    ) as file:

        writer = csv.DictWriter(
            file,
            fieldnames=FIELDNAMES,
        )

        writer.writeheader()
        writer.writerows(rows)

    # Summary
    fault_counts = {}

    for row in rows:
        mode = row["fault_mode"]
        fault_counts[mode] = fault_counts.get(mode, 0) + 1

    print("\nHistorical dataset generated successfully!")
    print("-------------------------------------------")
    print(f"File: {OUTPUT_FILE}")
    print(f"Total records: {len(rows)}")
    print(f"Assets: {len(ASSETS)}")
    print(f"Days: {DAYS}")
    print(f"Interval: {INTERVAL_MINUTES} minutes")

    print("\nFault distribution:")

    for mode, count in sorted(fault_counts.items()):
        print(f"{mode}: {count}")

    print("-------------------------------------------")


if __name__ == "__main__":
    generate_history()
