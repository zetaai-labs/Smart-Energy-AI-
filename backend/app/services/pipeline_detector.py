
"""
Pipeline Flow Assurance Service.

Detects pipeline leaks, blockages, heating irregularities,
and critical safety limit violations.
"""

from datetime import timezone


# Normal pipeline values from SOP-PL-02.
PIPELINE_BASELINES = {
    "PL-1": {
        "inlet_pressure": 56.0,
        "outlet_pressure": 54.0,
        "normal_flow": 800.0,
    },
    "PL-2": {
        "inlet_pressure": 53.0,
        "outlet_pressure": 51.0,
        "normal_flow": 760.0,
    },
    "PL-3": {
        "inlet_pressure": 49.0,
        "outlet_pressure": 47.0,
        "normal_flow": 700.0,
    },
}


# Critical safety limits from SOP-SF-01.
SAFETY_LIMITS = {
    "PL-1": {"inlet_high": 62.0, "outlet_low": 48.0},
    "PL-2": {"inlet_high": 59.0, "outlet_low": 45.0},
    "PL-3": {"inlet_high": 55.0, "outlet_low": 41.0},
}


# Detection thresholds.
LEAK_IMBALANCE_PERCENT = 5.0
LEAK_CRITICAL_PERCENT = 8.0
LEAK_DURATION_SECONDS = 10

BLOCKAGE_PRESSURE_DROP = 3.0
BLOCKAGE_HIGH_PRESSURE_DROP = 4.0
BLOCKAGE_FLOW_DROP_PERCENT = 5.0

NORMAL_TEMP_MIN = 40.0
NORMAL_TEMP_MAX = 52.0
HEATER_FAULT_TEMP = 58.0
CRITICAL_TEMP_MAX = 65.0


class PipelineDetector:

    def _get_timestamp(self, reading):
        """Return a timezone-aware UTC timestamp."""

        timestamp = reading.ts

        if timestamp.tzinfo is None:
            timestamp = timestamp.replace(tzinfo=timezone.utc)

        return timestamp.astimezone(timezone.utc)

    def calculate_flow_imbalance(self, inlet_flow, outlet_flow):
        """Calculate inlet and outlet flow difference as a percentage."""

        if inlet_flow is None or outlet_flow is None:
            return None

        if inlet_flow <= 0:
            return None

        difference = inlet_flow - outlet_flow

        return round((difference / inlet_flow) * 100, 2)

    def _detect_sustained_leak(self, readings):
        """
        Check whether flow imbalance remains above 5%
        for at least 10 seconds while outlet pressure falls.
        """

        if len(readings) < 2:
            return False

        latest_time = self._get_timestamp(readings[-1])
        earliest_time = self._get_timestamp(readings[0])

        duration = (latest_time - earliest_time).total_seconds()

        if duration < LEAK_DURATION_SECONDS:
            return False

        for reading in readings:
            imbalance = self.calculate_flow_imbalance(
                reading.inlet_flow,
                reading.outlet_flow,
            )

            if imbalance is None or imbalance <= LEAK_IMBALANCE_PERCENT:
                return False

            if reading.outlet_pressure is None:
                return False

        first_pressure = readings[0].outlet_pressure
        last_pressure = readings[-1].outlet_pressure

        return last_pressure < first_pressure

    def _detect_leak(self, reading, readings, asset_id):
        """Detect a sustained pipeline leak."""

        if not self._detect_sustained_leak(readings):
            return None

        imbalance = self.calculate_flow_imbalance(
            reading.inlet_flow,
            reading.outlet_flow,
        )

        safety = SAFETY_LIMITS[asset_id]

        if (
            imbalance > LEAK_CRITICAL_PERCENT
            or reading.outlet_pressure < safety["outlet_low"]
        ):
            severity = "Critical"
        else:
            severity = "High"

        return {
            "type": "pipeline_leak",
            "severity": severity,
            "message": (
                "Sustained flow imbalance detected with "
                "falling outlet pressure."
            ),
            "flow_imbalance_pct": imbalance,
        }

    def _detect_blockage(self, reading, asset_id):
        """Detect possible pipeline blockage."""

        baseline = PIPELINE_BASELINES[asset_id]

        required_values = [
            reading.inlet_pressure,
            reading.outlet_pressure,
            reading.inlet_flow,
            reading.outlet_flow,
        ]

        if any(value is None for value in required_values):
            return None

        pressure_drop = (
            reading.inlet_pressure - reading.outlet_pressure
        )

        average_flow = (
            reading.inlet_flow + reading.outlet_flow
        ) / 2

        flow_drop_percent = (
            (baseline["normal_flow"] - average_flow)
            / baseline["normal_flow"]
        ) * 100

        imbalance = self.calculate_flow_imbalance(
            reading.inlet_flow,
            reading.outlet_flow,
        )

        if reading.inlet_pressure <= baseline["inlet_pressure"]:
            return None

        if pressure_drop < BLOCKAGE_PRESSURE_DROP:
            return None

        if flow_drop_percent < BLOCKAGE_FLOW_DROP_PERCENT:
            return None

        if imbalance is None or imbalance > LEAK_IMBALANCE_PERCENT:
            return None

        safety = SAFETY_LIMITS[asset_id]

        if reading.inlet_pressure > safety["inlet_high"]:
            severity = "Critical"
        elif (
            pressure_drop > BLOCKAGE_HIGH_PRESSURE_DROP
            or flow_drop_percent > 10
        ):
            severity = "High"
        else:
            severity = "Medium"

        return {
            "type": "pipeline_blockage",
            "severity": severity,
            "message": "Possible pipeline blockage detected.",
            "pressure_drop": round(pressure_drop, 2),
            "flow_drop_percent": round(flow_drop_percent, 2),
        }

    def _detect_temperature_issue(self, reading):
        """Detect temperature irregularities."""

        temperature = reading.temperature

        if temperature is None:
            return None

        if temperature > CRITICAL_TEMP_MAX:
            return {
                "type": "critical_temperature",
                "severity": "Critical",
                "message": (
                    "Pipeline temperature exceeded the critical safety limit."
                ),
            }

        if temperature < NORMAL_TEMP_MIN:
            return {
                "type": "low_temperature",
                "severity": "Low",
                "message": (
                    "Pipeline temperature is below the normal band. "
                    "Wax formation and blockage risk may increase."
                ),
            }

        if temperature > NORMAL_TEMP_MAX:
            message = (
                "Pipeline temperature is above the normal operating band."
            )

            if temperature > HEATER_FAULT_TEMP:
                message += " Possible heater controller fault."

            return {
                "type": "heating_irregularity",
                "severity": "Low",
                "message": message,
                "heater_alarm_status": "not_available",
            }

        return None

    def _detect_safety_limits(self, reading, asset_id):
        """Check critical pressure and temperature limits."""

        safety = SAFETY_LIMITS[asset_id]
        issues = []

        if (
            reading.inlet_pressure is not None
            and reading.inlet_pressure > safety["inlet_high"]
        ):
            issues.append({
                "type": "critical_inlet_pressure",
                "severity": "Critical",
                "message": (
                    "Inlet pressure exceeded the critical high limit."
                ),
            })

        if (
            reading.outlet_pressure is not None
            and reading.outlet_pressure < safety["outlet_low"]
        ):
            issues.append({
                "type": "critical_outlet_pressure",
                "severity": "Critical",
                "message": (
                    "Outlet pressure fell below the critical low limit."
                ),
            })

        return issues

    def analyze_segment(self, asset_id, readings):
        """Analyze readings for one pipeline segment."""

        if asset_id not in PIPELINE_BASELINES:
            raise ValueError(
                f"Unsupported pipeline segment: {asset_id}"
            )

        if not readings:
            return {
                "segment_id": asset_id,
                "flow_in": None,
                "flow_out": None,
                "pressure_drop": None,
                "state": "unknown",
                "leak_position": None,
                "severity": "Unspecified",
                "issues": [],
            }

        readings = sorted(
            readings,
            key=self._get_timestamp,
        )

        latest = readings[-1]

        pressure_drop = None

        if (
            latest.inlet_pressure is not None
            and latest.outlet_pressure is not None
        ):
            pressure_drop = round(
                latest.inlet_pressure - latest.outlet_pressure,
                2,
            )

        imbalance = self.calculate_flow_imbalance(
            latest.inlet_flow,
            latest.outlet_flow,
        )

        issues = []

        leak = self._detect_leak(
            latest,
            readings,
            asset_id,
        )

        if leak is not None:
            issues.append(leak)

        blockage = self._detect_blockage(
            latest,
            asset_id,
        )

        if blockage is not None:
            issues.append(blockage)

        temperature_issue = self._detect_temperature_issue(latest)

        if temperature_issue is not None:
            issues.append(temperature_issue)

        issues.extend(
            self._detect_safety_limits(latest, asset_id)
        )

        severity_order = {
            "Normal": 0,
            "Low": 1,
            "Medium": 2,
            "High": 3,
            "Critical": 4,
            "Unspecified": 0,
        }

        severity = "Normal"

        for issue in issues:
            current_severity = issue["severity"]

            if severity_order[current_severity] > severity_order[severity]:
                severity = current_severity

        if severity == "Critical":
            state = "critical"
        elif issues:
            state = "warning"
        else:
            state = "normal"

        return {
            "segment_id": asset_id,
            "flow_in": latest.inlet_flow,
            "flow_out": latest.outlet_flow,
            "pressure_drop": pressure_drop,
            "state": state,
            "leak_position": None,
            "flow_imbalance_pct": imbalance,
            "temperature": latest.temperature,
            "severity": severity,
            "issues": issues,
        }


# Shared detector instance.
pipeline_detector = PipelineDetector()
