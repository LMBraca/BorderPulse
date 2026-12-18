
import structlog
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from apscheduler.schedulers.asyncio import AsyncIOScheduler

from app.config import get_settings
from app.services.cache import close_redis
from app.services.ingestion import run_ingestion
from app.services.retention import prune_old_observations
from app.api.crossings import router as crossings_router
from app.api.predictions import router as predictions_router
from app.api.health import router as health_router
from app.api.alerts import router as alerts_router

structlog.configure(
    processors=[
        structlog.stdlib.add_log_level,
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.processors.JSONRenderer(),
    ],
)
logger = structlog.get_logger()
settings = get_settings()

scheduler = AsyncIOScheduler()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup and shutdown lifecycle."""
    logger.info("starting_api", env=settings.env)

    # Ingest every 5 minutes, first run immediately. It runs in the background:
    # awaiting it here kept uvicorn from accepting requests (502s) until it finished.
    scheduler.add_job(
        run_ingestion,
        "interval",
        seconds=settings.ingestion_interval_seconds,
        id="cbp_ingestion",
        max_instances=1,
        misfire_grace_time=60,
        next_run_time=datetime.now(timezone.utc),
    )

    # Nightly retention so the DB stays under Railway's 500 MB volume cap.
    # 09:30 UTC is roughly 1:30-4:30 AM across the border's time zones.
    scheduler.add_job(
        prune_old_observations,
        "cron",
        hour=9,
        minute=30,
        timezone="UTC",
        id="retention",
        max_instances=1,
    )

    scheduler.start()
    logger.info("scheduler_started")

    yield

    # Shutdown
    scheduler.shutdown(wait=False)
    await close_redis()
    logger.info("api_stopped")


app = FastAPI(title="CronoBorder", version="0.1.0", lifespan=lifespan)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins.split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health_router, prefix=settings.api_prefix)
app.include_router(crossings_router, prefix=settings.api_prefix)
app.include_router(predictions_router, prefix=settings.api_prefix)
app.include_router(alerts_router, prefix=settings.api_prefix)


@app.get("/")
async def root():
    return {
        "app": "CronoBorder",
        "version": "0.1.0",
        "docs": "/docs",
    }
