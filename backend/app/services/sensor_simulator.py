"""Live sensor simulator with six injectable fault modes.

Fault state lives in memory (one process). Run uvicorn with a single worker,
otherwise each worker simulates its own copy of the plant.
"""
import logging
import math
import random
import threading
from datetime import datetime, timedelta, timezone
from typing import NamedTuple

from sqlalchemy import and_, delete, extract, or_
from sqlalchemy.orm import Session

from app.config import settings
from app.db.models import Asset, Reading
from app.db.session import SessionLocal

logger = logging.getLogger("petrosense.simulator")


SENSOR_FIELDS = (
    "temperature",
    "pressure",
    "flow_rate",
    "vibration",
    "power_kw",
    "inlet_pressure",
    "outlet_pressure",
    "inlet_flow",
    "outlet_flow",
)

DECIMALS = {
    "temperature": 2,
    "pressure": 3,
    "flow_rate": 2,
    "vibration": 3,
    "power_kw": 2,
    "inlet_pressure": 3,
    "outlet_pressure": 3,
    "inlet_flow": 2,
    "outlet_flow": 2,
}

# Normal variation (fraction of the baseline value).
DEFAULT_NOISE = 0.01
# Flow meters are quieter: 1 % noise on inlet and outlet looks like a 2 % flow loss,
# which the Pipeline Flow page reports as a warning on a healthy line.
NOISE = {"vibration": 0.03, "inlet_flow": 0.005, "outlet_flow": 0.005}


# Multiplier applied to each sensor's value while a fault is active.
FAULT_MODES = {
    "pipeline_leak": {
        "pressure": 0.65,
        "flow_rate": 0.75,
        "vibration": 1.0,
        "power_kw": 1.0,
        "inlet_pressure": 0.65,
        "outlet_pressure": 0.55,
        "inlet_flow": 1.0,
        "outlet_flow": 0.75,
    },
    "blockage": {
        "pressure": 1.35,
        "flow_rate": 0.45,
        "vibration": 1.25,
        "power_kw": 1.15,
        "inlet_pressure": 1.0,
        "outlet_pressure": 1.5,
        "inlet_flow": 1.0,
        "outlet_flow": 0.45,
    },
    "overheating": {
        "temperature": 1.35,
        "pressure": 1.0,
        "flow_rate": 1.0,
        "vibration": 1.1,
        "power_kw": 1.2,
    },
    "bearing_wear": {
        "temperature": 1.15,
        "pressure": 1.0,
        "flow_rate": 1.0,
        "vibration": 2.0,
        "power_kw": 1.2,
    },
    "stuck_sensor": {},
    "energy_spike": {
        "temperature": 1.1,
        "pressure": 1.0,
        "flow_rate": 1.0,
        "vibration": 1.1,
        "power_kw": 1.8,
    },
}

# Older demo names and the docs/api.md name, still accepted by the API.
FAULT_ALIASES = {
    "high_temperature": "overheating",
    "high_vibration": "bearing_wear",
    "high_pressure": "blockage",
    "leak": "pipeline_leak",
}

# A fault can only be injected on an asset that has one of these sensors,
# otherwise it would change nothing visible.
FAULT_REQUIRED_SENSORS = {
    "pipeline_leak": ("inlet_flow", "outlet_flow", "inlet_pressure", "outlet_pressure"),
    "blockage": ("flow_rate", "outlet_flow"),
    "overheating": ("temperature",),
    "bearing_wear": ("vibration",),
    "stuck_sensor": SENSOR_FIELDS,
    "energy_spike": ("power_kw",),
}


def resolve_fault_type(name: str | None) -> str | None:
    """Canonical fault mode for a requested name (aliases allowed), or None."""
    key = (name or "").strip().lower()
    key = FAULT_ALIASES.get(key, key)
    return key if key in FAULT_MODES else None


def fault_alert_types(fault_type: str) -> set[str]:
    """Alert types that represent this fault, including legacy alias names."""
    return {fault_type} | {
        alias for alias, target in FAULT_ALIASES.items() if target == fault_type
    }


DEMO_ALERT_TYPES = set(FAULT_MODES) | set(FAULT_ALIASES)


class FaultState(NamedTuple):
    fault_type: str | None
    expires_at: datetime | None
    generation: int


def asset_baseline(asset: Asset) -> dict:
    return (asset.metadata_json or {}).get("baseline") or {}


def fault_applies(asset: Asset, fault_type: str) -> bool:
    baseline = asset_baseline(asset)
    return any(
        baseline.get(sensor) is not None
        for sensor in FAULT_REQUIRED_SENSORS[fault_type]
    )


class SensorSimulator:

    def __init__(self):
        self._lock = threading.Lock()
        self.active_faults: dict[str, str] = {}
        self.fault_expiry: dict[str, datetime] = {}
        # Optional multipliers that replace FAULT_MODES for one active fault.
        self.fault_effects: dict[str, dict[str, float]] = {}
        self.previous_readings: dict[str, dict] = {}
        # Bumped on every fault change of an asset, so a deferred change
        # (applied after a DB commit) can tell whether it is still current.
        self.generations: dict[str, int] = {}
        # Names for the live sensor_update snapshot (no extra query per tick).
        self.asset_names: dict[str, str] = {}

    @staticmethod
    def expiry_for(duration_s: int | None) -> datetime | None:
        if not duration_s:
            return None
        return datetime.now(timezone.utc) + timedelta(seconds=duration_s)

    def _bump(self, asset_id: str) -> int:
        # Caller holds self._lock.
        self.generations[asset_id] = self.generations.get(asset_id, 0) + 1
        return self.generations[asset_id]

    def fault_state(self, asset_id: str) -> FaultState:
        with self._lock:
            return FaultState(
                self.active_faults.get(asset_id),
                self.fault_expiry.get(asset_id),
                self.generations.get(asset_id, 0),
            )

    def apply_fault(
        self,
        asset_id: str,
        fault_type: str,
        expires_at: datetime | None = None,
        effects: dict[str, float] | None = None,
    ) -> int:
        """Set an asset's fault (with an absolute expiry). `effects` replaces the
        FAULT_MODES multipliers. Returns the new generation."""
        if fault_type not in FAULT_MODES:
            raise ValueError(
                f"Unsupported fault type: {fault_type}"
            )

        with self._lock:
            self.active_faults[asset_id] = fault_type

            if effects is None:
                self.fault_effects.pop(asset_id, None)
            else:
                self.fault_effects[asset_id] = dict(effects)

            if expires_at is None:
                self.fault_expiry.pop(asset_id, None)
            else:
                self.fault_expiry[asset_id] = expires_at

            return self._bump(asset_id)

    def inject_fault(
        self,
        asset_id: str,
        fault_type: str,
        duration_s: int | None = None,
    ) -> datetime | None:
        """Activate a fault now. Returns when it expires (None = until reset)."""
        expires_at = self.expiry_for(duration_s)
        self.apply_fault(asset_id, fault_type, expires_at)
        return expires_at

    def clear_fault(
        self,
        asset_id: str,
        if_generation: int | None = None,
    ) -> bool:
        """Clear an asset's fault. With `if_generation`, only when no newer
        change happened since that generation was read (stale callbacks
        never clear a newer fault). Returns True when the state changed."""
        with self._lock:
            current = self.generations.get(asset_id, 0)

            if if_generation is not None and current != if_generation:
                return False

            had_fault = asset_id in self.active_faults
            self.active_faults.pop(asset_id, None)
            self.fault_effects.pop(asset_id, None)
            self.fault_expiry.pop(asset_id, None)
            self.previous_readings.pop(asset_id, None)

            if had_fault:
                self._bump(asset_id)

            return had_fault

    def active_fault(self, asset_id: str) -> str | None:
        with self._lock:
            return self.active_faults.get(asset_id)

    def fault_expires_at(self, asset_id: str) -> datetime | None:
        with self._lock:
            return self.fault_expiry.get(asset_id)

    def reset_fault(self, asset_id: str):
        self.clear_fault(asset_id)

    def due_faults(
        self,
        now: datetime | None = None,
    ) -> list[tuple[str, str, int]]:
        """Faults whose duration has passed, as (asset_id, fault_type,
        generation). Does not change state: clear them with
        clear_fault(asset_id, if_generation) after the DB commit."""
        now = now or datetime.now(timezone.utc)

        with self._lock:
            return [
                (asset_id, self.active_faults[asset_id], self.generations.get(asset_id, 0))
                for asset_id, expires_at in self.fault_expiry.items()
                if expires_at <= now and asset_id in self.active_faults
            ]

    def expire_faults(
        self,
        now: datetime | None = None,
    ) -> list[tuple[str, str]]:
        """Deactivate faults whose duration has passed.

        Returns (asset_id, fault_type) for each fault that ended.
        """
        now = now or datetime.now(timezone.utc)

        with self._lock:
            expired = [
                (asset_id, self.active_faults[asset_id])
                for asset_id, expires_at in self.fault_expiry.items()
                if expires_at <= now and asset_id in self.active_faults
            ]

            for asset_id, _ in expired:
                self.active_faults.pop(asset_id, None)
                self.fault_effects.pop(asset_id, None)
                self.fault_expiry.pop(asset_id, None)
                self.previous_readings.pop(asset_id, None)
                self._bump(asset_id)

        return expired

    def generate_reading(
        self,
        asset: Asset,
        fault_override: str | None = None,
        record: bool = True,
    ) -> dict:
        """One reading. `fault_override` simulates that fault without
        activating it; `record=False` leaves the simulator state unchanged
        (used for a preview reading before a DB commit)."""
        baseline = asset_baseline(asset)

        with self._lock:
            fault_type = fault_override or self.active_faults.get(asset.id)
            previous = self.previous_readings.get(asset.id)
            custom = None if fault_override else self.fault_effects.get(asset.id)

        effects = custom or (FAULT_MODES[fault_type] if fault_type else {})
        values = {}

        for field in SENSOR_FIELDS:
            base = baseline.get(field)

            # Sensors the asset does not have stay empty.
            if base is None:
                values[field] = None
                continue

            noise = NOISE.get(field, DEFAULT_NOISE)

            value = (
                float(base)
                * random.uniform(1 - noise, 1 + noise)
                * effects.get(field, 1.0)
            )

            values[field] = round(value, DECIMALS[field])

        # Keep all sensor values unchanged during stuck_sensor fault.
        if fault_type == "stuck_sensor" and previous:
            for field in SENSOR_FIELDS:
                values[field] = previous[field]

        reading = {
            "asset_id": asset.id,
            "ts": datetime.now(timezone.utc),
            **values,
            "fault_label": fault_type or "normal",
            "extra_metrics": {
                "fault_mode": fault_type or "normal",
                "asset_type": asset.asset_type,
            },
        }

        with self._lock:
            if record:
                self.previous_readings[asset.id] = reading.copy()
            self.asset_names[asset.id] = getattr(asset, "name", None) or asset.id

        return reading

    def generate_all(
        self,
        db: Session,
        commit: bool = True,
    ) -> list[dict]:
        """Add one reading per asset. With commit=False the caller commits,
        so readings and their anomalies are saved in one transaction."""
        assets = db.query(Asset).all()
        generated = []

        try:
            for asset in assets:
                data = self.generate_reading(asset)

                db.add(Reading(**data))

                generated.append(data)

            if commit:
                db.commit()
            else:
                db.flush()

        except Exception:
            db.rollback()
            raise

        return generated


PRUNE_EVERY_S = 600


def prune_simulated_readings(now: datetime | None = None) -> int:
    """Keep the readings table small: 8 rows a second would be 690,000 rows a day.
    Only touches rows this simulator wrote (they carry extra_metrics.fault_mode)."""
    now = now or datetime.now(timezone.utc)
    simulated = and_(
        Reading.extra_metrics["fault_mode"].as_string().is_not(None),
        Reading.extra_metrics["history_import_key"].as_string().is_(None),
    )
    old = Reading.ts < now - timedelta(days=settings.simulator_keep_days)
    thinned = and_(
        Reading.ts < now - timedelta(hours=settings.simulator_full_detail_hours),
        extract("second", Reading.ts) >= max(1, math.ceil(settings.simulator_interval_seconds)),
    )
    with SessionLocal() as db:
        removed = db.execute(
            delete(Reading).where(simulated, or_(old, thinned)).execution_options(synchronize_session=False)
        ).rowcount
        db.commit()
    if removed:
        logger.info("Removed %d old simulator readings", removed)
    return removed


sensor_simulator = SensorSimulator()
