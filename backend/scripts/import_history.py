import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT))

import csv
import hashlib
import json
from datetime import datetime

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


def import_history(db: Session):
    if not CSV_PATH.exists():
        raise FileNotFoundError(f"CSV file not found: {CSV_PATH}")

    imported = 0
    skipped = 0
    batch = []

    with CSV_PATH.open("r", newline="", encoding="utf-8") as file:
        reader = csv.DictReader(file)

        required = {"timestamp", "asset_id", "fault_mode"}
        if not required.issubset(reader.fieldnames or []):
            raise ValueError("CSV is missing required columns")

        for row in reader:
            asset = db.get(Asset, row["asset_id"])
            if asset is None:
                raise ValueError(f"Asset not found: {row['asset_id']}")

            # Use a deterministic key in extra_metrics to avoid re-importing
            # the same CSV row. Existing readings are left untouched.
            reading_key = make_reading_key(row)

            exists = db.execute(
                select(Reading.id).where(
                    Reading.asset_id == row["asset_id"],
                    Reading.extra_metrics["history_import_key"].as_string()
                    == reading_key,
                ).limit(1)
            ).scalar_one_or_none()

            if exists is not None:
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
                ts=parse_timestamp(row["timestamp"]),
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
        import_history(db)
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
