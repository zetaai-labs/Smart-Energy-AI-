
from datetime import datetime, timedelta
import statistics


WINDOW_MINUTES = 5


def get_timestamp(reading):
    timestamp = reading["timestamp"]

    if isinstance(timestamp, str):
        timestamp = datetime.fromisoformat(timestamp)

    return timestamp


def get_window_values(readings, current_index):
    current_time = get_timestamp(readings[current_index])
    start_time = current_time - timedelta(minutes=WINDOW_MINUTES)

    values = []

    for j in range(current_index + 1):
        reading_time = get_timestamp(readings[j])

        # Include readings exactly 5 minutes old
        if start_time <= reading_time <= current_time:
            value = readings[j]["value"]

            if value is not None:
                values.append(value)

    return values


def calculate_rolling_mean(readings):
    results = []

    for i in range(len(readings)):
        values = get_window_values(readings, i)

        if len(values) == 0:
            results.append(None)
        else:
            average = sum(values) / len(values)
            results.append(average)

    return results


def calculate_rolling_std(readings):
    results = []

    for i in range(len(readings)):
        values = get_window_values(readings, i)

        if len(values) <= 1:
            standard_deviation = 0
        else:
            standard_deviation = statistics.pstdev(values)

        results.append(standard_deviation)

    return results



def calculate_z_score(readings):
    results = []

    for i in range(len(readings)):
        current_time = get_timestamp(readings[i])

        start_time = current_time - timedelta(
            minutes=WINDOW_MINUTES
        )

        previous_values = []

        for j in range(i):
            reading_time = get_timestamp(readings[j])

            if start_time <= reading_time < current_time:
                value = readings[j]["value"]

                if value is not None:
                    previous_values.append(value)

        if len(previous_values) < 2:
            z_score = 0
        else:
            average = sum(previous_values) / len(previous_values)

            standard_deviation = statistics.pstdev(
                previous_values
            )

            if standard_deviation == 0:
                z_score = 0
            else:
                current_value = readings[i]["value"]

                if current_value is None:
                    z_score = 0
                else:
                    z_score = (
                        current_value - average
                    ) / standard_deviation

        results.append(z_score)

    return results



def calculate_rate_of_change(readings):
    results = []

    for i in range(len(readings)):
        if i == 0:
            results.append(0)
            continue

        previous_time = get_timestamp(readings[i - 1])
        current_time = get_timestamp(readings[i])

        time_difference = (
            current_time - previous_time
        ).total_seconds()

        previous_value = readings[i - 1]["value"]
        current_value = readings[i]["value"]

        if (
            time_difference <= 0
            or previous_value is None
            or current_value is None
        ):
            rate = 0
        else:
            value_difference = current_value - previous_value
            rate = value_difference / time_difference

        results.append(rate)

    return results


def calculate_difference_from_normal(readings, normal_value):
    results = []

    for reading in readings:
        value = reading["value"]

        if value is None:
            results.append(None)
        else:
            difference = value - normal_value
            results.append(difference)

    return results