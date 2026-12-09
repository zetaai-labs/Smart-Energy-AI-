
import asyncio
import logging

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy import select

from app.db.models import Asset, Reading
from app.db.session import SessionLocal

router = APIRouter(tags=["live monitoring"])
logger = logging.getLogger("petrosense.websocket")


@router.websocket("/ws/live")
async def live_sensor_monitoring(websocket: WebSocket):
    await websocket.accept()
    logger.info("Live monitoring client connected")

    try:
        while True:
            # Read latest sensor data from the database
            with SessionLocal() as db:
                assets = db.scalars(
                    select(Asset).order_by(Asset.id)
                ).all()

                live_data = []

                for asset in assets:
                    reading = db.scalar(
                        select(Reading)
                        .where(Reading.asset_id == asset.id)
                        .order_by(Reading.ts.desc(), Reading.id.desc())
                        .limit(1)
                    )

                    if reading is None:
                        continue

                    live_data.append({
                        "asset_id": asset.id,
                        "asset_name": asset.name,
                        "timestamp": reading.ts.isoformat(),
                        "temperature": reading.temperature,
                        "pressure": reading.pressure,
                        "flow_rate": reading.flow_rate,
                        "vibration": reading.vibration,
                        "power_kw": reading.power_kw,
                        "fault_label": reading.fault_label,
                    })

            await websocket.send_json({
                "type": "sensor_update",
                "count": len(live_data),
                "data": live_data,
            })

            await asyncio.sleep(2)

    except WebSocketDisconnect:
        logger.info("Live monitoring client disconnected")

    except Exception:
        logger.exception("Live monitoring connection failed")
        try:
            await websocket.close(code=1011)
        except Exception:
            pass
