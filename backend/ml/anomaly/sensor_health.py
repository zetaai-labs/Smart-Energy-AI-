
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
import statistics


SENSOR_FIELDS = [
    "temperature",
    "pressure",
    "flow_rate",
    "vibration",
    "power_kw",
    "inlet_pressure",
    "outlet_pressure",
    "inlet_flow",
    "outlet_flow",
]


# These are the physical examples documented in the team's SOP.
# They are not normal operating baselines.
DEFAULT_HARD_LIMITS = {
    "temperature": {"max": 500},
    "pressure": {"min": 0},
    "inlet_pressure": {"min": 0},
    "outlet_pressure": {"min": 0},
    "flow_rate": {"min": 0},
    "inlet_flow": {"min": 0},
    "outlet_flow": {"min": 0},
}


def parse_timestamp(timestamp):
    """Convert an ISO timestamp into a timezone-aware datetime."""

    if isinstance(timestamp, str):
        timestamp = datetime.fromisoformat(
            timestamp.replace("Z", "+00:00")
        )

    if timestamp.tzinfo is None:
        timestamp = timestamp.replace(tzinfo=timezone.utc)

    return timestamp


def check_missing_reading(value):
    """Return True when a sensor value is missing."""

    return value is None


def check_physical_range(sensor_name, value, hard_limits):
    """Return True when a value violates a configured physical limit."""

    if value is None:
        return False

    limits = hard_limits.get(sensor_name, {})

    minimum = limits.get("min")
    maximum = limits.get("max")

    if minimum is not None and value < minimum:
        return True

    if maximum is not None and value > maximum:
        return True

    return False


def check_stuck_sensor(
    readings,
    current_timestamp,
    timestamp_key="timestamp",
    value_key="value",
    window_seconds=60,
    max_gap_seconds=2,
):
    """
    Detect identical values throughout a complete time window.

    Readings must cover the complete window and must not have
    gaps larger than max_gap_seconds.
    """

    current_time = parse_timestamp(current_timestamp)

    start_time = current_time - timedelta(
        seconds=window_seconds
    )

    samples = []

    for reading in readings:
        reading_time = parse_timestamp(
            reading[timestamp_key]
        )

        if start_time <= reading_time <= current_time:
            value = reading.get(value_key)

            if value is not None:
                samples.append((reading_time, value))

    samples.sort(key=lambda sample: sample[0])

    if len(samples) < 2:
        return False

    if samples[0][0] > start_time:
        return False

    if samples[-1][0] < current_time:
        return False

    for index in range(1, len(samples)):
        gap = (
            samples[index][0] - samples[index - 1][0]
        ).total_seconds()

        if gap <= 0 or gap > max_gap_seconds:
            return False

    values = [sample[1] for sample in samples]

    return statistics.pstdev(values) == 0


class AnomalyScorer:
    """
    Real-time sensor-health checker for PetroSense AI.

    Expected input:
    {
        "asset_id": "P-101",
        "timestamp": "2026-12-10T10:00:00Z",
        "temperature": 62.0,
        "pressure": 18.0,
        "flow_rate": 320.0,
        "vibration": 2.1,
        "power_kw": 185.0
    }

    Only sensors that have previously supplied a valid value
    for an asset are monitored for subsequent missing values.
    This avoids flagging sensors that do not apply to that asset.
    """

    def __init__(
        self,
        hard_limits=None,
        spike_thresholds=None,
        spike_return_tolerances=None,
        stuck_window_seconds=60,
        missing_after_seconds=10,
        history_seconds=65,
    ):
        self.hard_limits = (
            DEFAULT_HARD_LIMITS.copy()
            if hard_limits is None
            else hard_limits
        )

        # These values must be approved/configured by the team.
        self.spike_thresholds = (
            {} if spike_thresholds is None
            else spike_thresholds
        )

        self.spike_return_tolerances = (
            {} if spike_return_tolerances is None
            else spike_return_tolerances
        )

        self.stuck_window_seconds = stuck_window_seconds
        self.missing_after_seconds = missing_after_seconds
        self.history_seconds = history_seconds

        # Recent values for each asset and each sensor.
        self.history = defaultdict(
            lambda: defaultdict(deque)
        )

        # Sensors that have supplied at least one valid value.
        self.active_sensors = defaultdict(set)

        # Time when each active sensor first became missing.
        self.missing_started = {}

        # Recent complete readings for checking related sensors.
        self.asset_history = defaultdict(
            lambda: deque(maxlen=3)
        )

    def score(self, reading):
        """Check one incoming asset reading and return sensor-health results."""

        if "asset_id" not in reading:
            raise ValueError("Reading must contain asset_id")

        if "timestamp" not in reading:
            raise ValueError("Reading must contain timestamp")

        asset_id = reading["asset_id"]
        timestamp = parse_timestamp(reading["timestamp"])

        issues = []

        # Keep the last three complete readings for this asset.
        self.asset_history[asset_id].append({
            "timestamp": timestamp,
            "reading": dict(reading),
        })

        for sensor_name in SENSOR_FIELDS:
            value = reading.get(sensor_name)
            sensor_key = (asset_id, sensor_name)

            # A sensor becomes active after its first valid value.
            if value is not None:
                self.active_sensors[asset_id].add(sensor_name)

            # Ignore fields that have never supplied a value.
            # They may not apply to this particular asset.
            if sensor_name not in self.active_sensors[asset_id]:
                continue

            # 1. Missing sensor check.
            if check_missing_reading(value):
                if sensor_key not in self.missing_started:
                    self.missing_started[sensor_key] = timestamp

                missing_duration = (
                    timestamp - self.missing_started[sensor_key]
                ).total_seconds()

                if missing_duration > self.missing_after_seconds:
                    issues.append({
                        "sensor": sensor_name,
                        "type": "missing_data",
                        "message": (
                            "No sensor value received for more than "
                            f"{self.missing_after_seconds} seconds."
                        ),
                    })

                continue

            # A valid value has arrived again.
            self.missing_started.pop(sensor_key, None)

            # 2. Physical range check.
            if check_physical_range(
                sensor_name,
                value,
                self.hard_limits,
            ):
                issues.append({
                    "sensor": sensor_name,
                    "type": "out_of_range",
                    "message": (
                        "Sensor value is outside its configured "
                        "physical limits."
                    ),
                })

            # Store the current sensor value.
            sensor_history = self.history[asset_id][sensor_name]

            sensor_history.append({
                "timestamp": timestamp,
                "value": value,
            })

            cutoff = timestamp - timedelta(
                seconds=self.history_seconds
            )

            while (
                sensor_history
                and sensor_history[0]["timestamp"] < cutoff
            ):
                sensor_history.popleft()

            # 3. Stuck sensor check.
            if check_stuck_sensor(
                list(sensor_history),
                timestamp,
                window_seconds=self.stuck_window_seconds,
            ):
                issues.append({
                    "sensor": sensor_name,
                    "type": "stuck_sensor",
                    "message": (
                        "Sensor standard deviation is zero "
                        "for the complete configured time window."
                    ),
                })

            # 4. Sudden spike check.
            threshold = self.spike_thresholds.get(sensor_name)

            if threshold is not None:
                spike_issue = self._check_spike(
                    sensor_name,
                    threshold,
                    self.asset_history[asset_id],
                )

                if spike_issue is not None:
                    issues.append(spike_issue)

        # This is a binary sensor-health indicator.
        # It is NOT the Isolation Forest anomaly score.
        sensor_health_score = 100 if issues else 0

        return {
            "asset_id": asset_id,
            "timestamp": timestamp.isoformat(),
            "score": sensor_health_score,
            "type": (
                "sensor_inconsistency"
                if issues
                else "normal"
            ),
            "issues": issues,
        }

    def _check_spike(
        self,
        sensor_name,
        threshold,
        asset_history,
    ):
        """
        Detect a large jump followed by a return near baseline.

        The other available numeric sensor values must remain
        unchanged between the baseline and spike readings.

        Threshold and return tolerance are team-configured values.
        """

        if len(asset_history) < 3:
            return None

        baseline_reading = asset_history[-3]["reading"]
        spike_reading = asset_history[-2]["reading"]
        current_reading = asset_history[-1]["reading"]

        baseline_value = baseline_reading.get(sensor_name)
        spike_value = spike_reading.get(sensor_name)
        current_value = current_reading.get(sensor_name)

        if (
            baseline_value is None
            or spike_value is None
            or current_value is None
        ):
            return None

        spike_size = abs(spike_value - baseline_value)

        return_tolerance = self.spike_return_tolerances.get(
            sensor_name,
            0,
        )

        returned_close = (
            abs(current_value - baseline_value)
            <= return_tolerance
        )

        if spike_size <= threshold or not returned_close:
            return None

        # Check other available sensors for a related process change.
        comparable_related_sensors = 0

        for related_sensor in SENSOR_FIELDS:
            if related_sensor == sensor_name:
                continue

            baseline_related = baseline_reading.get(related_sensor)
            spike_related = spike_reading.get(related_sensor)

            if (
                baseline_related is None
                or spike_related is None
            ):
                continue

            comparable_related_sensors += 1

            if baseline_related != spike_related:
                return None

        # Do not label a spike if there is no related sensor
        # available to support the comparison.
        if comparable_related_sensors == 0:
            return None

        return {
            "sensor": sensor_name,
            "type": "sudden_spike",
            "message": (
                "A sudden sensor spike returned close to its "
                "previous value while available related sensors "
                "remained unchanged."
            ),
        }
