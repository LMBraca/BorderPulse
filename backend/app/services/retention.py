"""
Nightly data retention.

Railway's free plan caps the Postgres volume at 500 MB, and with nothing ever
deleted the database filled it in Dec 2026 and stopped starting. Nothing reads
observations older than the 90-day prediction lookback (prediction.LOOKBACK_DAYS)
or the 90-day history endpoint, so anything older than RETENTION_DAYS is deleted.
"""
import structlog
from datetime import datetime, timedelta, timezone
from sqlalchemy import delete, text

from app.database import AsyncSessionLocal, engine
from app.models.observation import WaitTimeObservation

logger = structlog.get_logger()

RETENTION_DAYS = 120  # keep above prediction.LOOKBACK_DAYS (90) or predictions lose data


async def prune_old_observations(retention_days: int = RETENTION_DAYS) -> int:
    log = logger.bind(service="retention")
    cutoff = datetime.now(timezone.utc) - timedelta(days=retention_days)

    async with AsyncSessionLocal() as session:
        result = await session.execute(
            delete(WaitTimeObservation).where(WaitTimeObservation.observed_at < cutoff)
        )
        await session.commit()
    deleted = result.rowcount

    # Plain VACUUM (not FULL) lets Postgres reuse the freed space right away, so the
    # files stop growing instead of waiting for autovacuum's 20% dead-row threshold.
    # Best effort: autovacuum reclaims the space eventually if this fails.
    try:
        async with engine.connect() as conn:
            await conn.execution_options(isolation_level="AUTOCOMMIT")
            await conn.execute(text("VACUUM (ANALYZE) wait_time_observations"))
    except Exception as e:
        log.warning("retention_vacuum_failed", error=str(e))

    log.info("retention_complete", deleted=deleted, cutoff=cutoff.isoformat())
    return deleted
