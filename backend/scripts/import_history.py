"""Load the 7-day sample history (data/history.csv, 5-minute steps) into DATABASE_URL.

    python scripts/import_history.py            # keep the original dates (2-9 Dec 2026)
    python scripts/import_history.py --recent   # move the dates so the history ends now

Safe to run again: rows that are already in the database are skipped.
"""
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT))

import csv
import hashlib
import json
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.db.models import Asset, Reading


CSV_PATH = Path(__file__).resolve().parents[1] / "data" / "history.csv"
BATCH_SIZE = 500


def parse_float(value):
    if value is None or value == "":
        return None
    return float(value)


def parse_timestamp(value):
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def make_reading_key(row):
    raw = f"{row['asset_id']}|{row['timestamp']}"
    return hashlib.sha256(raw.encode()).hexdigest()


def shift_to_now():
    """How far to move the history so that its last row is now."""
    with CSV_PATH.open("r", newline="", encoding="utf-8") as file:
        last = max(parse_timestamp(row["timestamp"]) for row in csv.DictReader(file))
    return datetime.now(timezone.utc) - last


def import_history(db: Session, recent: bool = False):
    if not CSV_PATH.exists():
        raise FileNotFoundError(f"CSV file not found: {CSV_PATH}")

    imported = 0
    skipped = 0
    batch = []
    shift = shift_to_now() if recent else timedelta(0)

    # Look both up once: one query per CSV row takes minutes, much longer on Neon.
    asset_ids = set(db.scalars(select(Asset.id)))
    key_column = Reading.extra_metrics["history_import_key"].as_string()
    known_keys = set(db.scalars(select(key_column).where(key_column.is_not(None))))

    with CSV_PATH.open("r", newline="", encoding="utf-8") as file:
        reader = csv.DictReader(file)

        required = {"timestamp", "asset_id", "fault_mode"}
        if not required.issubset(reader.fieldnames or []):
            raise ValueError("CSV is missing required columns")

        for row in reader:
            if row["asset_id"] not in asset_ids:
                raise ValueError(f"Asset not found: {row['asset_id']}")

            # Use a deterministic key in extra_metrics to avoid re-importing
            # the same CSV row. Existing readings are left untouched.
            reading_key = make_reading_key(row)

            if reading_key in known_keys:
                skipped += 1
                continue

            extra_metrics = {
                "history_import_key": reading_key,
                "asset_type": row.get("asset_type"),
                "rpm": parse_float(row.get("rpm")),
                "inlet_temperature_c": parse_float(
                    row.get("inlet_temperature_c")
                ),
                "outlet_temperature_c": parse_float(
                    row.get("outlet_temperature_c")
                ),
                "pressure_drop_bar": parse_float(
                    row.get("pressure_drop_bar")
                ),
                "thermal_efficiency_pct": parse_float(
                    row.get("thermal_efficiency_pct")
                ),
                "fault_severity": parse_float(row.get("fault_severity")),
                "is_anomaly": int(row["is_anomaly"]),
                "anomaly_score": parse_float(row.get("anomaly_score")),
            }

            reading = Reading(
                asset_id=row["asset_id"],
                ts=parse_timestamp(row["timestamp"]) + shift,
                temperature=parse_float(row.get("temperature_c")),
                pressure=parse_float(row.get("pressure_bar")),
                flow_rate=parse_float(row.get("flow_rate_m3h")),
                vibration=parse_float(row.get("vibration_mms")),
                power_kw=parse_float(row.get("power_kw")),
                inlet_pressure=parse_float(row.get("inlet_pressure_bar")),
                outlet_pressure=parse_float(row.get("outlet_pressure_bar")),
                inlet_flow=parse_float(row.get("inlet_flow_rate_m3h")),
                outlet_flow=parse_float(row.get("outlet_flow_rate_m3h")),
                fault_label=row.get("fault_mode"),
                extra_metrics=extra_metrics,
            )

            batch.append(reading)

            if len(batch) >= BATCH_SIZE:
                db.add_all(batch)
                db.commit()
                imported += len(batch)
                batch.clear()
                print(f"Imported: {imported}")

        if batch:
            db.add_all(batch)
            db.commit()
            imported += len(batch)

    # Correct the existing asset type without replacing the asset.
    heat_exchanger = db.get(Asset, "H-301")
    if heat_exchanger:
        heat_exchanger.asset_type = "heat_exchanger"
        heat_exchanger.name = "Process Heat Exchanger"
        db.commit()

    print("\nHistorical import completed!")
    print(f"New readings imported: {imported}")
    print(f"Duplicate rows skipped: {skipped}")


def main():
    db = SessionLocal()
    try:
        import_history(db, recent="--recent" in sys.argv[1:])
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
