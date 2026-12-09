import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.alerts import router as alerts_router
from app.api.demo import router as demo_router
from app.api.websocket import router as websocket_router
from app.api.readings import router as readings_router
from app.db.seed_readings import seed_initial_readings
from app.api.assets import router as assets_router
from app.api.auth import router as auth_router
from app.api.health import router as health_router
from app.config import settings
from app.db.init_db import init_db
from app.db.seed import seed_assets
from app.db.session import SessionLocal, engine

logging.basicConfig(
    level=getattr(logging, settings.log_level.upper(), logging.INFO),
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger("petrosense")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Creates tables + additive columns/indexes, then seeds the 8 assets (idempotent).
    # Swap to Alembic migrations as the schema matures.
    init_db(engine)
    if settings.seed_on_startup:
        with SessionLocal() as db:
            seed_assets(db)
            seed_initial_readings(db)
    logger.info("%s started (env=%s)", settings.app_name, settings.env)
    yield
    logger.info("%s shutting down", settings.app_name)
    engine.dispose()


app = FastAPI(title=settings.app_name, version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health_router)
app.include_router(auth_router)
app.include_router(assets_router)
app.include_router(readings_router)
app.include_router(websocket_router)
app.include_router(demo_router)
app.include_router(alerts_router)