import asyncio
import importlib
import logging
import os
import threading
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.alerts import router as alerts_router
from app.api.analytics import router as analytics_router
from app.api.anomalies import router as anomalies_router
from app.api.maintenance import router as maintenance_router
from app.api.ml import router as ml_router
from app.api.pipeline import router as pipeline_router
from app.api.copilot import router as copilot_router, warm_up as copilot_warm_up
from app.api.demo import router as demo_router
from app.api.websocket import router as websocket_router
from app.api.readings import router as readings_router
from app.db.seed_readings import seed_initial_readings
from app.api.assets import router as assets_router
from app.api.audit import router as audit_router
from app.api.auth import router as auth_router
from app.api.health import router as health_router
from app.config import settings
from app.core.security import current_user
from app.db.init_db import init_db
from app.db.seed import seed_assets
from app.db.seed_users import seed_users
from app.db.session import SessionLocal, engine
from app.services import alert_engine, mailer
from app.services.sensor_simulator import PRUNE_EVERY_S, prune_simulated_readings, sensor_simulator
from app.services.tick_timing import run_fixed_rate

logging.basicConfig(
    level=getattr(logging, settings.log_level.upper(), logging.INFO),
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger("petrosense")


class _QuietPolling(logging.Filter):
    """Hide successful GETs the dashboard polls every few seconds (alerts, health) from
    the uvicorn access log, so real requests and errors stay readable."""

    PATHS = ("/api/alerts", "/health", "/api/copilot/status")

    def filter(self, record: logging.LogRecord) -> bool:
        args = record.args
        if isinstance(args, tuple) and len(args) == 5:
            _, method, path, _, status = args
            if method == "GET" and str(path).split("?")[0] in self.PATHS and int(status) < 400:
                return False
        return True


logging.getLogger("uvicorn.access").addFilter(_QuietPolling())


def generate_sensor_readings() -> None:
    """One simulator tick: add one reading per asset and commit them together."""
    with SessionLocal() as db:
        sensor_simulator.generate_all(db, commit=True)


async def sensor_background_loop() -> None:
    """Generate readings on a fixed grid (every second by default). The database work runs in a
    worker thread so the event loop stays free; tick timing is logged every
    60 ticks (see app/services/tick_timing.py)."""
    interval = settings.simulator_interval_seconds
    logger.info("Sensor simulator started (1 reading per asset every %g s)", interval)
    await run_fixed_rate(lambda: asyncio.to_thread(generate_sensor_readings), interval=interval)


async def repeat(job, every_s: float) -> None:
    """Run `job` in a worker thread every `every_s` seconds. An error is logged, never fatal."""
    while True:
        try:
            await asyncio.to_thread(job)
        except Exception:
            logger.exception("Background job %s failed", job.__name__)
        await asyncio.sleep(every_s)


def load_shared_libraries() -> None:
    """Import the big libraries once, before any background thread starts. The alert monitor, the
    ML scheduler and the Copilot all use them; when their threads did the first import at the same
    moment, numpy could stay half loaded and every score failed until a restart."""
    for name in ("numpy", "pandas", "scipy.sparse", "sklearn.ensemble"):
        try:
            importlib.import_module(name)
        except ImportError:  # ML packages are optional
            logger.info("%s is not installed", name)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Creates tables + additive columns/indexes, then seeds the 8 assets (idempotent).
    # Swap to Alembic migrations as the schema matures.
    init_db(engine)
    if settings.seed_on_startup:
        with SessionLocal() as db:
            seed_assets(db)
            seed_initial_readings(db)
    with SessionLocal() as db:
        seed_users(db)
    load_shared_libraries()
    if os.getenv("COPILOT_WARMUP", "true").lower() != "false":
        # Background thread: loading the embedding model takes a few seconds
        threading.Thread(target=copilot_warm_up, name="copilot-warmup", daemon=True).start()
    ml_scheduler = None
    try:  # Day 7: load models once + predictions every 60 s, forecast hourly
        from ml import scheduler as ml_scheduler

        ml_scheduler.start()
    except Exception as exc:  # ML packages missing: the rest of the API still works
        logger.warning("ML scheduler not started: %s", exc)
    tasks = []
    if settings.simulator_enabled:  # off by default; needs a single uvicorn worker
        tasks.append(asyncio.create_task(sensor_background_loop()))
        tasks.append(asyncio.create_task(repeat(prune_simulated_readings, PRUNE_EVERY_S)))
    else:
        logger.info("Sensor simulator disabled (SIMULATOR_ENABLED=false)")
    if settings.alert_monitor_enabled:
        tasks.append(asyncio.create_task(repeat(alert_engine.check_plant, alert_engine.CHECK_EVERY_S)))
        missing = mailer.missing_settings()
        logger.info("Alert monitor started. Emails: %s",
                    f"off, missing {', '.join(missing)}" if missing else f"on, {len(settings.alert_recipients)} recipient(s)")
    logger.info("%s started (env=%s)", settings.app_name, settings.env)
    yield
    logger.info("%s shutting down", settings.app_name)
    for task in tasks:
        task.cancel()
    await asyncio.gather(*tasks, return_exceptions=True)
    if ml_scheduler is not None:
        ml_scheduler.stop()
    engine.dispose()


app = FastAPI(title=settings.app_name, version="0.1.0", lifespan=lifespan)



@app.get("/", include_in_schema=False)
def root():
    return {"name": settings.app_name, "docs": "/docs", "health": "/health"}


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Open to everyone: health check, sign-up and sign-in. /ws/live checks the token itself.
app.include_router(health_router)
app.include_router(auth_router)
app.include_router(websocket_router)

# Everything else needs a signed-in user.
for router in (assets_router, readings_router, alerts_router, anomalies_router, pipeline_router,
               maintenance_router, ml_router, analytics_router, copilot_router, demo_router, audit_router):
    app.include_router(router, dependencies=[Depends(current_user)])
