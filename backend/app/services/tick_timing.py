"""Fixed-rate scheduling and duration statistics for the simulator loop.

The loop used to sleep 1 s AFTER each tick, so the reading period was
1 s + tick time (database latency included). Pavani's stuck-sensor check
needs every gap between readings in its 60 s window to be <= 2 s, so slow
ticks could stop it from ever firing. Ticks are now scheduled on a fixed
1 s grid: the sleep is shortened by the time the tick took. An overrunning
tick is followed immediately by the next one (missed slots are skipped,
never bunched up), and overruns are counted and logged.
"""
import asyncio
import logging
import math
import time

logger = logging.getLogger("petrosense.ticks")


def percentile(values, pct: float) -> float:
    """Nearest-rank percentile of a non-empty list."""
    ordered = sorted(values)
    rank = max(1, math.ceil(pct / 100 * len(ordered)))
    return ordered[rank - 1]


class TickStats:
    """Collects tick durations; summarises every `report_every` ticks."""

    def __init__(self, interval: float = 1.0, report_every: int = 60):
        self.interval = interval
        self.report_every = report_every
        self.durations: list[float] = []
        self.gaps: list[float] = []
        self.overruns = 0
        self.failures = 0
        self.total_ticks = 0
        self.last_start: float | None = None

    def record(self, started: float, duration: float, ok: bool = True) -> dict | None:
        if self.last_start is not None:
            self.gaps.append(started - self.last_start)
        self.last_start = started

        self.durations.append(duration)
        self.total_ticks += 1
        if duration > self.interval:
            self.overruns += 1
        if not ok:
            self.failures += 1

        if len(self.durations) < self.report_every:
            return None

        summary = {
            "ticks": len(self.durations),
            "p50_ms": round(percentile(self.durations, 50) * 1000, 1),
            "p95_ms": round(percentile(self.durations, 95) * 1000, 1),
            "max_ms": round(max(self.durations) * 1000, 1),
            "max_gap_s": round(max(self.gaps), 3) if self.gaps else None,
            "overruns": self.overruns,
            "failures": self.failures,
        }
        self.durations, self.gaps = [], []
        self.overruns = self.failures = 0
        return summary


class FixedRateSchedule:
    """Next start times on a fixed grid, `interval` seconds apart."""

    def __init__(self, interval: float = 1.0):
        self.interval = interval
        self.next_due: float | None = None
        self.skipped = 0

    def delay_after(self, started: float, now: float) -> float:
        """Seconds to sleep after a tick that began at `started`."""
        due = (self.next_due if self.next_due is not None else started) + self.interval
        if due < now:
            # Overran: start now, skip the missed slots instead of bursting.
            self.skipped += int((now - due) // self.interval) + 1
            due = now
        self.next_due = due
        return due - now


async def run_fixed_rate(
    tick,
    interval: float = 1.0,
    report_every: int = 60,
    clock=time.monotonic,
    sleep=asyncio.sleep,
    stats: TickStats | None = None,
    max_ticks: int | None = None,
):
    """Run `await tick()` every `interval` seconds until cancelled.

    A failing tick is logged and the schedule continues.
    """
    schedule = FixedRateSchedule(interval)
    stats = stats or TickStats(interval, report_every)
    count = 0

    while max_ticks is None or count < max_ticks:
        started = clock()
        ok = True
        try:
            await tick()
        except asyncio.CancelledError:
            raise
        except Exception:
            ok = False
            logger.exception("Sensor simulator or anomaly scoring error")
        finished = clock()
        duration = finished - started

        if duration > interval:
            logger.warning(
                "Sensor tick took %.0f ms (interval %.0f ms)",
                duration * 1000, interval * 1000,
            )

        summary = stats.record(started, duration, ok)
        if summary is not None:
            logger.info(
                "Sensor ticks: n=%(ticks)d p50=%(p50_ms)sms p95=%(p95_ms)sms "
                "max=%(max_ms)sms max_gap=%(max_gap_s)ss overruns=%(overruns)d "
                "failures=%(failures)d",
                summary,
            )

        count += 1
        await sleep(schedule.delay_after(started, clock()))

    return stats
