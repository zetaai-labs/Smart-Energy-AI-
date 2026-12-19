"""WS /ws/live: the newest reading of every asset, every 2 seconds.

A browser cannot send an Authorization header with a WebSocket, so the first message must be
{"token": "<access token>"}. Without a valid one the socket closes with code 4401.
"""
import asyncio
import logging
import time

import jwt
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.core.security import decode_token, user_from_claims
from app.db.session import SessionLocal
from app.services import plant
from app.services.sensor_simulator import SENSOR_FIELDS

router = APIRouter(tags=["live monitoring"])
logger = logging.getLogger("petrosense.websocket")

PUSH_EVERY_S = 2
TOKEN_WAIT_S = 10
UNAUTHORIZED = 4401


def _check_token(token: str) -> float | None:
    """When the token expires (epoch seconds), or None if it is not valid."""
    try:
        claims = decode_token(token)
    except jwt.PyJWTError:
        return None
    with SessionLocal() as db:
        return claims["exp"] if user_from_claims(claims, db) else None


def _snapshot() -> list[dict]:
    with SessionLocal() as db:
        newest = plant.latest_all(db)
        return [
            {
                "asset_id": asset.id,
                "asset_name": asset.name,
                "timestamp": plant.aware(reading.ts).isoformat(),
                **{field: getattr(reading, field) for field in SENSOR_FIELDS},
                "fault_label": reading.fault_label,
            }
            for asset in plant.assets(db)
            if (reading := newest.get(asset.id)) is not None
        ]


@router.websocket("/ws/live")
async def live_sensor_monitoring(websocket: WebSocket):
    await websocket.accept()
    try:
        try:
            first = await asyncio.wait_for(websocket.receive_json(), TOKEN_WAIT_S)
            expires = await asyncio.to_thread(_check_token, str(first["token"]))
        except (asyncio.TimeoutError, ValueError, KeyError, TypeError):
            expires = None
        if expires is None:
            await websocket.close(code=UNAUTHORIZED, reason="Login required")
            return

        logger.info("Live monitoring client connected")
        while time.time() < expires:
            data = await asyncio.to_thread(_snapshot)
            await websocket.send_json({"type": "sensor_update", "count": len(data), "data": data})
            await asyncio.sleep(PUSH_EVERY_S)
        await websocket.close(code=UNAUTHORIZED, reason="Session ended")

    except WebSocketDisconnect:
        logger.info("Live monitoring client disconnected")

    except Exception:
        logger.exception("Live monitoring connection failed")
        try:
            await websocket.close(code=1011)
        except Exception:
            pass
