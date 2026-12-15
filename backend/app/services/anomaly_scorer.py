
from app.db.models import Reading, Anomaly
from ml.anomaly.sensor_health import AnomalyScorer


DEFAULT_ISSUE_SEVERITY = {
    "missing_data": "Medium",
    "stuck_sensor": "High",
    "sudden_spike": "High",
    "out_of_range": "Critical",
}


class ReadingAnomalyScorer:

    def __init__(
        self,
        issue_severity=None,
        hard_limits=None,
        spike_thresholds=None,
        spike_return_tolerances=None,
    ):
        # Keep severity settings configurable.
        self.issue_severity = dict(
            DEFAULT_ISSUE_SEVERITY
        )

        if issue_severity is not None:
            self.issue_severity.update(issue_severity)

        # Pass sensor thresholds to the sensor health checker.
        self.scorer = AnomalyScorer(
            hard_limits=hard_limits,
            spike_thresholds=spike_thresholds,
            spike_return_tolerances=spike_return_tolerances,
        )

    def get_issue_severity(self, issues):

        if not issues:
            return "Normal"

        severity_order = {
            "Normal": 0,
            "Low": 1,
            "Medium": 2,
            "High": 3,
            "Critical": 4,
        }

        detected_severities = []

        for issue in issues:
            issue_type = issue.get("type", "unknown")

            severity = self.issue_severity.get(
                issue_type,
                "Medium",
            )

            detected_severities.append(severity)

        return max(
            detected_severities,
            key=lambda value: severity_order[value],
        )

    def score_reading(self, reading: Reading) -> dict:

        reading_data = {
            "asset_id": reading.asset_id,
            "timestamp": reading.ts.isoformat(),
            "temperature": reading.temperature,
            "pressure": reading.pressure,
            "flow_rate": reading.flow_rate,
            "vibration": reading.vibration,
            "power_kw": reading.power_kw,
            "inlet_pressure": reading.inlet_pressure,
            "outlet_pressure": reading.outlet_pressure,
            "inlet_flow": reading.inlet_flow,
            "outlet_flow": reading.outlet_flow,
        }

        result = self.scorer.score(reading_data)

        severity = self.get_issue_severity(
            result["issues"]
        )

        return {
            "asset_id": result["asset_id"],
            "timestamp": result["timestamp"],
            "score": result["score"],
            "severity": severity,
            "anomaly_type": result["type"],
            "issues": result["issues"],
        }

    def score_and_store(
        self,
        reading: Reading,
        db,
        store_anomaly: bool = True,
    ) -> dict:

        result = self.score_reading(reading)

        if store_anomaly and result["score"] > 0:

            anomaly = Anomaly(
                asset_id=result["asset_id"],
                ts=reading.ts,
                anomaly_type=result["anomaly_type"],
                score=result["score"],
                severity=result["severity"].lower(),
                details={
                    "issues": result["issues"],
                    "source": "sensor_health",
                },
            )

            db.add(anomaly)

        return result


# One shared scorer instance for the application.
anomaly_scorer = ReadingAnomalyScorer()
