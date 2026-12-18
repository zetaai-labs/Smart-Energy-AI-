"""Fixed-rate simulator ticks, tick statistics, and why they matter for the
stuck-sensor check (every reading gap in its 60 s window must be <= 2 s)."""
import asyncio
import logging
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest

from app.db.models import Reading
from app.db.seed import ASSET_SEED
from app.services.anomaly_scorer import ReadingAnomalyScorer
from app.services.sensor_simulator import SensorSimulator
from app.services.tick_timing import (
    FixedRateSchedule,
    TickStats,
    percentile,
    run_fixed_rate,
)


class FakeClock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now

    async def sleep(self, seconds):
        assert seconds >= 0
        self.now += seconds


def run(durations, interval=1.0, report_every=60, fail_at=()):
    """Drive run_fixed_rate with tick durations on a fake clock.
    Returns (tick start times, stats)."""
    clock, starts = FakeClock(), []
    it = iter(enumerate(durations))

    async def tick():
        index, duration = next(it)
        starts.append(clock.now)
        clock.now += duration
        if index in fail_at:
            raise RuntimeError("database unavailable")

    stats = asyncio.run(run_fixed_rate(
        tick, interval=interval, report_every=report_every,
        clock=clock, sleep=clock.sleep, max_ticks=len(durations),
    ))
    return starts, stats


def gaps(starts):
    return [round(b - a, 6) for a, b in zip(starts, starts[1:])]


# --- schedule ----------------------------------------------------------------


def test_fast_ticks_start_exactly_one_second_apart():
    starts, _ = run([0.05, 0.3, 0.9, 0.01, 0.5])
    assert gaps(starts) == [1.0] * 4


def test_no_drift_over_ten_minutes_of_varied_ticks():
    durations = [0.05 + (i % 10) * 0.09 for i in range(600)]  # 50-860 ms
    starts, _ = run(durations)
    assert starts[-1] - starts[0] == pytest.approx(599.0)
    assert max(gaps(starts)) == pytest.approx(1.0)


def test_overrun_starts_next_tick_immediately_without_bursting():
    starts, stats = run([0.2, 1.6, 0.2, 0.2, 0.2], report_every=5)
    # After the 1.6 s tick, the next starts at once; then back to 1 s.
    assert gaps(starts) == [1.0, 1.6, 1.0, 1.0]
    assert stats.total_ticks == 5


def test_overrun_skips_missed_slots():
    schedule = FixedRateSchedule(1.0)
    assert schedule.delay_after(0.0, 0.1) == pytest.approx(0.9)
    assert schedule.delay_after(1.0, 4.5) == 0  # 2.0, 3.0, 4.0 missed
    assert schedule.skipped == 3
    assert schedule.delay_after(4.5, 4.6) == pytest.approx(0.9)


def test_failing_tick_is_logged_and_the_schedule_continues(caplog):
    with caplog.at_level(logging.ERROR, logger="petrosense.ticks"):
        starts, _ = run([0.1, 0.1, 0.1], fail_at={1})
    assert gaps(starts) == [1.0, 1.0]
    assert "Sensor simulator or anomaly scoring error" in caplog.text


def test_cancellation_stops_the_loop():
    async def main():
        task = asyncio.create_task(run_fixed_rate(lambda: asyncio.sleep(0), interval=0.01))
        await asyncio.sleep(0.05)
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task

    asyncio.run(main())


# --- statistics and logging --------------------------------------------------


def test_percentile_nearest_rank():
    values = list(range(1, 101))
    assert percentile(values, 50) == 50
    assert percentile(values, 95) == 95
    assert percentile([7], 95) == 7


def test_summary_every_report_window(caplog):
    durations = [0.1] * 57 + [0.5, 0.9, 1.2] + [0.1] * 60
    with caplog.at_level(logging.INFO, logger="petrosense.ticks"):
        run(durations, report_every=60)

    summaries = [r.getMessage() for r in caplog.records if r.getMessage().startswith("Sensor ticks:")]
    assert len(summaries) == 2
    assert "p50=100.0ms" in summaries[0]
    assert "max=1200.0ms" in summaries[0]
    assert "overruns=1" in summaries[0]
    assert "max_gap=1.0s" in summaries[0]
    # The 1.2 s tick was the window's last; the gap it caused is measured
    # when the next tick starts, in the second window.
    assert "max_gap=1.2s" in summaries[1]
    assert "overruns=0" in summaries[1]

    warnings = [r for r in caplog.records if r.levelno == logging.WARNING]
    assert len(warnings) == 1 and "1200 ms" in warnings[0].getMessage()


def test_stats_reset_between_windows():
    stats = TickStats(interval=1.0, report_every=2)
    assert stats.record(0.0, 0.2) is None
    first = stats.record(1.0, 1.5, ok=False)
    assert first["overruns"] == 1 and first["failures"] == 1 and first["max_gap_s"] == 1.0
    stats.record(2.5, 0.1)
    second = stats.record(3.5, 0.1)
    assert second["overruns"] == 0 and second["failures"] == 0


# --- reading gaps vs stuck-sensor detection ----------------------------------

ASSET = next(
    SimpleNamespace(id=s["id"], name=s["name"], asset_type=s["asset_type"],
                    metadata_json={"baseline": s["baseline"]})
    for s in ASSET_SEED if s["id"] == "P-102"
)


def stuck_detected_at(reading_times):
    """Feed stuck-sensor readings at the given times (seconds) to the real
    scorer; return the first time stuck_sensor is reported, or None."""
    sim, scorer = SensorSimulator(), ReadingAnomalyScorer()
    sim.generate_reading(ASSET)
    sim.inject_fault(ASSET.id, "stuck_sensor")
    t0 = datetime(2026, 12, 17, tzinfo=timezone.utc)

    for t in reading_times:
        data = sim.generate_reading(ASSET)
        data["ts"] = t0 + timedelta(seconds=t)
        issues = scorer.score_reading(Reading(**data))["issues"]
        if any(i["type"] == "stuck_sensor" for i in issues):
            return t
    return None


def old_loop_times(tick_duration, n):
    """Reading times with a naive loop that sleeps 1 s after each tick."""
    return [i * (1.0 + tick_duration) for i in range(n)]


def test_slow_ticks_hide_stuck_sensor_with_a_sleep_after_tick_loop():
    # 1.2 s ticks + 1 s sleep = 2.2 s gaps > Pavani's 2 s limit: never detected.
    assert stuck_detected_at(old_loop_times(1.2, 120)) is None


def test_fixed_rate_detects_stuck_sensor_at_60s_with_slow_ticks():
    starts, _ = run([0.8] * 70)
    times = [s - starts[0] for s in starts]
    assert stuck_detected_at(times) == pytest.approx(60.0)


def test_occasional_overruns_keep_reading_gaps_within_the_stuck_limit():
    durations = [0.3] * 70
    durations[20] = durations[40] = 1.7  # gaps of 1.7 s, still <= 2 s
    starts, _ = run(durations)
    assert max(gaps(starts)) == pytest.approx(1.7)
    assert all(g <= 2.0 for g in gaps(starts))


def test_a_gap_over_two_seconds_restarts_the_stuck_window():
    durations = [0.3] * 100
    durations[10] = 2.5  # one 2.5 s stall
    starts, _ = run(durations)
    times = [s - starts[0] for s in starts]
    detected = stuck_detected_at(times)
    # The 60 s window must start after the stall (at t = 12.5 s).
    assert detected == pytest.approx(12.5 + 60.0)
