
from datetime import timedelta
import statistics


WINDOW_MINUTES = 5


def calculate_rolling_mean(readings):
    results = []

    for i in range(len(readings)):
        current_time = readings[i]["timestamp"]
        start_time = current_time - timedelta(minutes=WINDOW_MINUTES)

        values = []

        for j in range(i + 1):
            reading_time = readings[j]["timestamp"]

            if start_time < reading_time <= current_time:
                values.append(readings[j]["value"])

        average = sum(values) / len(values)
        results.append(average)

    return results


def calculate_rolling_std(readings):
    results = []

    for i in range(len(readings)):
        current_time = readings[i]["timestamp"]
        start_time = current_time - timedelta(minutes=WINDOW_MINUTES)

        values = []

        for j in range(i + 1):
            reading_time = readings[j]["timestamp"]

            if start_time < reading_time <= current_time:
                values.append(readings[j]["value"])

        if len(values) == 1:
            standard_deviation = 0
        else:
            standard_deviation = statistics.pstdev(values)

        results.append(standard_deviation)

    return results


def calculate_z_score(readings):
    results = []

    for i in range(len(readings)):
        current_time = readings[i]["timestamp"]
        start_time = current_time - timedelta(minutes=WINDOW_MINUTES)

        previous_values = []

        for j in range(i):
            reading_time = readings[j]["timestamp"]

            if start_time < reading_time < current_time:
                previous_values.append(readings[j]["value"])

        if len(previous_values) < 2:
            z_score = 0
        else:
            average = sum(previous_values) / len(previous_values)
            standard_deviation = statistics.pstdev(previous_values)

            if standard_deviation == 0:
                z_score = 0
            else:
                z_score = (
                    readings[i]["value"] - average
                ) / standard_deviation

        results.append(z_score)

    return results


def calculate_rate_of_change(readings):
    results = []

    for i in range(len(readings)):
        if i == 0:
            results.append(0)
            continue

        previous_time = readings[i - 1]["timestamp"]
        current_time = readings[i]["timestamp"]

        time_difference = (
            current_time - previous_time
        ).total_seconds()

        if time_difference <= 0:
            rate = 0
        else:
            value_difference = (
                readings[i]["value"] - readings[i - 1]["value"]
            )

            rate = value_difference / time_difference

        results.append(rate)

    return results
