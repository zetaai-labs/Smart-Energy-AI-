
"""Idempotent seed data for the 8 PetroSense plant assets.

Safe to run on every startup: assets that already exist are left untouched,
so live status/health_score values written by the simulator are never reset.

metadata_json["baseline"] stores normal operating values for the simulator.

Units:
- temperature: °C
- pressure: bar
- flow_rate: m3/h
- vibration: mm/s
- power_kw: kW
"""
import logging

from sqlalchemy.orm import Session

from app.db.models import Asset

logger = logging.getLogger(__name__)

UNITS = {
    "temperature": "°C",
    "pressure": "bar",
    "flow_rate": "m3/h",
    "vibration": "mm/s",
    "power_kw": "kW",
    "inlet_pressure": "bar",
    "outlet_pressure": "bar",
    "inlet_flow": "m3/h",
    "outlet_flow": "m3/h",
}

ASSET_SEED: list[dict] = [
    {
        "id": "P-101",
        "name": "Crude Feed Pump A",
        "asset_type": "pump",
        "location": "Unit 1 - Crude Feed",
        "baseline": {
            "temperature": 62.0,
            "pressure": 18.0,
            "flow_rate": 320.0,
            "vibration": 2.1,
            "power_kw": 185.0,
        },
    },
    {
        "id": "P-102",
        "name": "Crude Feed Pump B",
        "asset_type": "pump",
        "location": "Unit 1 - Crude Feed",
        "baseline": {
            "temperature": 60.0,
            "pressure": 17.5,
            "flow_rate": 310.0,
            "vibration": 2.0,
            "power_kw": 180.0,
        },
    },
    {
        "id": "C-201",
        "name": "Gas Compression Unit",
        "asset_type": "compressor",
        "location": "Unit 2 - Gas Compression",
        "baseline": {
            "temperature": 95.0,
            "pressure": 42.0,
            "flow_rate": 1500.0,
            "vibration": 3.2,
            "power_kw": 950.0,
        },
    },
    {
        "id": "H-301",
        "name": "Process Heat Exchanger",
        "asset_type": "heat_exchanger",
        "location": "Unit 3 - Heat Exchange",
        "baseline": {
            "temperature": 285.0,
            "pressure": 12.0,
            "flow_rate": 410.0,
            "vibration": 1.2,
            "power_kw": 620.0,
            "inlet_temperature": 300.0,
            "outlet_temperature": 285.0,
            "inlet_pressure": 13.0,
            "outlet_pressure": 12.0,
        },
    },
    {
        "id": "M-401",
        "name": "Main Drive Motor",
        "asset_type": "motor",
        "location": "Unit 4 - Drive Systems",
        "baseline": {
            "temperature": 72.0,
            "pressure": None,
            "flow_rate": None,
            "vibration": 2.6,
            "power_kw": 450.0,
        },
    },
    {
        "id": "PL-1",
        "name": "Export Pipeline North",
        "asset_type": "pipeline",
        "location": "Pipeline Corridor - North",
        "baseline": {
            "temperature": 48.0,
            "pressure": 55.0,
            "flow_rate": 800.0,
            "vibration": 0.6,
            "power_kw": None,
            "inlet_pressure": 56.0,
            "outlet_pressure": 54.0,
            "inlet_flow": 800.0,
            "outlet_flow": 798.0,
        },
    },
    {
        "id": "PL-2",
        "name": "Export Pipeline East",
        "asset_type": "pipeline",
        "location": "Pipeline Corridor - East",
        "baseline": {
            "temperature": 46.0,
            "pressure": 52.0,
            "flow_rate": 760.0,
            "vibration": 0.6,
            "power_kw": None,
            "inlet_pressure": 53.0,
            "outlet_pressure": 51.0,
            "inlet_flow": 760.0,
            "outlet_flow": 758.0,
        },
    },
    {
        "id": "PL-3",
        "name": "Transfer Pipeline South",
        "asset_type": "pipeline",
        "location": "Pipeline Corridor - South",
        "baseline": {
            "temperature": 44.0,
            "pressure": 48.0,
            "flow_rate": 700.0,
            "vibration": 0.5,
            "power_kw": None,
            "inlet_pressure": 49.0,
            "outlet_pressure": 47.0,
            "inlet_flow": 700.0,
            "outlet_flow": 698.0,
        },
    },
]

ASSET_IDS: list[str] = [asset["id"] for asset in ASSET_SEED]


def seed_assets(db: Session) -> int:
    """Insert missing seed assets and return the number created.

    Existing assets are intentionally not overwritten.
    """
    created = 0

    for spec in ASSET_SEED:
        existing_asset = db.get(Asset, spec["id"])

        if existing_asset is not None:
            continue

        db.add(
            Asset(
                id=spec["id"],
                name=spec["name"],
                asset_type=spec["asset_type"],
                location=spec["location"],
                status="normal",
                health_score=100.0,
                metadata_json={
                    "baseline": spec["baseline"],
                    "units": UNITS,
                },
            )
        )
        created += 1

    if created:
        db.commit()

    logger.info(
        "Asset seed complete: %d created, %d already present",
        created,
        len(ASSET_SEED) - created,
    )

    return created
