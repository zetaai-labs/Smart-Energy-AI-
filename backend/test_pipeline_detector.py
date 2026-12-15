
import unittest
from datetime import datetime, timedelta, timezone

from app.services.pipeline_detector import pipeline_detector


class FakeReading:
    def __init__(
        self,
        timestamp,
        inlet_flow,
        outlet_flow,
        inlet_pressure,
        outlet_pressure,
        temperature,
    ):
        self.ts = timestamp
        self.inlet_flow = inlet_flow
        self.outlet_flow = outlet_flow
        self.inlet_pressure = inlet_pressure
        self.outlet_pressure = outlet_pressure
        self.temperature = temperature


class TestPipelineDetector(unittest.TestCase):

    def create_reading(
        self,
        temperature=48,
        inlet_flow=800,
        outlet_flow=798,
        inlet_pressure=56,
        outlet_pressure=54,
        timestamp=None,
    ):
        if timestamp is None:
            timestamp = datetime.now(timezone.utc)

        return FakeReading(
            timestamp,
            inlet_flow,
            outlet_flow,
            inlet_pressure,
            outlet_pressure,
            temperature,
        )

    def test_normal_pipeline(self):
        reading = self.create_reading()

        result = pipeline_detector.analyze_segment("PL-1", [reading])

        self.assertEqual(result["state"], "normal")
        self.assertEqual(result["severity"], "Normal")
        self.assertEqual(result["issues"], [])

    def test_pipeline_leak(self):
        start_time = datetime.now(timezone.utc)

        first = self.create_reading(
            inlet_flow=800,
            outlet_flow=744,
            outlet_pressure=54,
            timestamp=start_time,
        )

        second = self.create_reading(
            inlet_flow=800,
            outlet_flow=744,
            outlet_pressure=52,
            timestamp=start_time + timedelta(seconds=10),
        )

        result = pipeline_detector.analyze_segment(
            "PL-1", [first, second]
        )

        self.assertEqual(result["state"], "warning")
        self.assertEqual(result["severity"], "High")
        self.assertEqual(result["issues"][0]["type"], "pipeline_leak")

    def test_pipeline_blockage(self):
        reading = self.create_reading(
            inlet_flow=720,
            outlet_flow=718,
            inlet_pressure=61,
            outlet_pressure=57,
        )

        result = pipeline_detector.analyze_segment("PL-1", [reading])

        self.assertEqual(result["state"], "warning")
        self.assertEqual(
            result["issues"][0]["type"], "pipeline_blockage"
        )

    def test_low_temperature(self):
        reading = self.create_reading(temperature=35)

        result = pipeline_detector.analyze_segment("PL-1", [reading])

        self.assertEqual(result["severity"], "Low")
        self.assertEqual(result["issues"][0]["type"], "low_temperature")

    def test_heating_irregularity(self):
        reading = self.create_reading(temperature=55)

        result = pipeline_detector.analyze_segment("PL-1", [reading])

        self.assertEqual(result["severity"], "Low")
        self.assertEqual(
            result["issues"][0]["type"], "heating_irregularity"
        )

    def test_critical_temperature(self):
        reading = self.create_reading(temperature=70)

        result = pipeline_detector.analyze_segment("PL-1", [reading])

        self.assertEqual(result["state"], "critical")
        self.assertEqual(result["severity"], "Critical")

    def test_critical_inlet_pressure(self):
        reading = self.create_reading(inlet_pressure=63)

        result = pipeline_detector.analyze_segment("PL-1", [reading])

        self.assertEqual(result["state"], "critical")
        self.assertEqual(result["severity"], "Critical")


if __name__ == "__main__":
    unittest.main()
