import structlog
from datetime import datetime, timezone, timedelta
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, and_, case, func, extract, desc
from sqlalchemy.orm import aliased
from sqlalchemy.ext.asyncio import AsyncSession
from app.database import get_db
from app.models.port import PortOfEntry, LaneType
from app.models.observation import WaitTimeObservation
from app.schemas.crossing import (
    CrossingSummary,
    CrossingDetail,
    CrossingMapMarker,
    LaneWaitTime,
    HistoryPoint,
    CameraLink,
    HistoryResponse,
    LaneComparison,
    LaneComparisonResponse,
)
from app.services.cache import cache_json, get_all_live_waits, get_cached_json, get_live_wait
from app.services.hours import is_open_now
from app.seed.cameras import CAMERAS

logger = structlog.get_logger()
router = APIRouter(prefix="/crossings", tags=["crossings"])


def port_extra_fields(port: PortOfEntry) -> dict:
    """Area, hours and status fields shared by the summary and detail responses."""
    open_now = is_open_now(port.hours, port.timezone, datetime.now(timezone.utc))
    if port.port_status and port.port_status.strip().lower() == "closed":
        open_now = False
    return {
        "area": port.area,
        "hours": port.hours,
        "portStatus": port.port_status,
        "openNow": open_now,
        "notice": port.construction_notice,
    }


def wait_to_status(wait_minutes: Optional[int]) -> str:
    if wait_minutes is None:
        return "unknown"
    if wait_minutes <= 20:
        return "green"
    if wait_minutes <= 45:
        return "yellow"
    return "red"


def compute_trend(recent: list[Optional[int]]) -> Optional[str]:
    """Compute trend from a list of recent wait times (newest first)."""
    values = [v for v in recent if v is not None]
    if len(values) < 3:
        return None
    # Compare average of first 3 vs last 3
    recent_avg = sum(values[:3]) / 3
    older_avg = sum(values[-3:]) / 3
    diff = recent_avg - older_avg
    if diff > 5:
        return "rising"
    if diff < -5:
        return "falling"
    return "stable"


async def get_latest_from_db(
    db: AsyncSession, lane_map: dict[int, LaneType]
) -> dict[int, dict[int, dict]]:
    """When Redis is empty, grab the latest observation per port+lane directly from PG."""
    cutoff = datetime.now(timezone.utc) - timedelta(hours=48)

    # Subquery: latest observed_at per (port, lane)
    latest_sq = (
        select(
            WaitTimeObservation.port_id,
            WaitTimeObservation.lane_type_id,
            func.max(WaitTimeObservation.observed_at).label("max_at"),
        )
        .where(WaitTimeObservation.observed_at >= cutoff)
        .group_by(WaitTimeObservation.port_id, WaitTimeObservation.lane_type_id)
        .subquery()
    )

    rows = await db.execute(
        select(WaitTimeObservation).join(
            latest_sq,
            and_(
                WaitTimeObservation.port_id == latest_sq.c.port_id,
                WaitTimeObservation.lane_type_id == latest_sq.c.lane_type_id,
                WaitTimeObservation.observed_at == latest_sq.c.max_at,
            ),
        )
    )

    result: dict[int, dict[int, dict]] = {}
    for obs in rows.scalars().all():
        if obs.port_id not in result:
            result[obs.port_id] = {}
        result[obs.port_id][obs.lane_type_id] = {
            "waitMinutes": obs.wait_minutes,
            "lanesOpen": obs.lanes_open,
            "isClosed": obs.is_closed,
            "updatedAt": obs.observed_at.isoformat(),
            "cbpUpdatedAt": obs.cbp_updated_at.isoformat() if obs.cbp_updated_at else None,
        }
    return result


@router.get("", response_model=list[CrossingSummary])
async def list_crossings(db: AsyncSession = Depends(get_db)):
    """List all crossings with current wait times."""
    ports_result = await db.execute(
        select(PortOfEntry).where(PortOfEntry.is_active == True).order_by(PortOfEntry.state_us, PortOfEntry.name_en)
    )
    ports = ports_result.scalars().all()

    lanes_result = await db.execute(select(LaneType))
    lanes = {lt.id: lt for lt in lanes_result.scalars().all()}

    std_lane_id = next((lt.id for lt in lanes.values() if lt.code == "standard_vehicle"), None)

    # Try Redis first, fall back to DB
    live_data = await get_all_live_waits()
    if not live_data:
        logger.info("redis_empty_falling_back_to_db")
        live_data = await get_latest_from_db(db, lanes)

    # Batch-query last 3 hours of standard_vehicle observations for trend computation
    trend_cutoff = datetime.now(timezone.utc) - timedelta(hours=3)
    trend_data: dict[int, list[Optional[int]]] = {}
    if std_lane_id:
        trend_result = await db.execute(
            select(
                WaitTimeObservation.port_id,
                WaitTimeObservation.wait_minutes,
            ).where(
                and_(
                    WaitTimeObservation.lane_type_id == std_lane_id,
                    WaitTimeObservation.observed_at >= trend_cutoff,
                    WaitTimeObservation.is_closed == False,
                )
            ).order_by(
                WaitTimeObservation.port_id,
                WaitTimeObservation.observed_at.desc(),
            )
        )
        for row in trend_result.all():
            trend_data.setdefault(row[0], []).append(row[1])

    summaries = []
    for port in ports:
        port_live = live_data.get(port.id, {})
        lane_waits = []
        last_updated = None

        for lane_id, lane in lanes.items():
            live = port_live.get(lane_id, {})
            wait = live.get("waitMinutes")
            updated = live.get("cbpUpdatedAt") or live.get("updatedAt")

            lane_waits.append(LaneWaitTime(
                laneType=lane.code,
                laneTypeId=lane_id,
                laneTypeLabel=lane.name_en,
                waitMinutes=wait,
                lanesOpen=live.get("lanesOpen"),
                maxLanes=live.get("maxLanes"),
                isClosed=live.get("isClosed", False),
                updatedAt=updated,
                updateTime=live.get("updateTime"),
            ))

            if updated and (last_updated is None or updated > str(last_updated or "")):
                last_updated = updated

        trend = compute_trend(trend_data.get(port.id, []))

        summaries.append(CrossingSummary(
            id=port.id,
            name=port.name_en,
            cityUs=port.city_us or "",
            cityMx=port.city_mx or "",
            stateUs=port.state_us or "",
            stateMx=port.state_mx or "",
            latitude=float(port.latitude),
            longitude=float(port.longitude),
            isActive=port.is_active,
            lanes=lane_waits,
            trend=trend,
            lastUpdated=last_updated,
            **port_extra_fields(port),
        ))

    return summaries


@router.get("/map", response_model=list[CrossingMapMarker])
async def map_crossings(db: AsyncSession = Depends(get_db)):
    """Get crossing data formatted for map markers."""
    ports_result = await db.execute(
        select(PortOfEntry).where(PortOfEntry.is_active == True)
    )
    ports = ports_result.scalars().all()

    lanes_result = await db.execute(select(LaneType))
    lanes = {lt.id: lt for lt in lanes_result.scalars().all()}

    live_data = await get_all_live_waits()
    if not live_data:
        live_data = await get_latest_from_db(db, lanes)

    markers = []
    for port in ports:
        port_live = live_data.get(port.id, {})
        worst_wait = None
        for lane_data in port_live.values():
            w = lane_data.get("waitMinutes")
            if w is not None and (worst_wait is None or w > worst_wait):
                worst_wait = w

        markers.append(CrossingMapMarker(
            id=port.id,
            name=port.name_en,
            latitude=float(port.latitude),
            longitude=float(port.longitude),
            worstWait=worst_wait,
            status=wait_to_status(worst_wait),
        ))

    return markers


@router.get("/{crossing_id}", response_model=CrossingDetail)
async def get_crossing(crossing_id: int, db: AsyncSession = Depends(get_db)):
    """Get detailed crossing info with recent history."""
    port = await db.get(PortOfEntry, crossing_id)
    if not port:
        raise HTTPException(status_code=404, detail="Crossing not found")

    lanes_result = await db.execute(select(LaneType))
    lanes = {lt.id: lt for lt in lanes_result.scalars().all()}

    # Get live data — try Redis, then fall back to DB for this port
    live_data = await get_all_live_waits()
    port_live = live_data.get(port.id, {})
    if not port_live:
        db_data = await get_latest_from_db(db, lanes)
        port_live = db_data.get(port.id, {})

    lane_waits = []
    for lane_id, lane in lanes.items():
        live = port_live.get(lane_id, {})
        if live:
            lane_waits.append(LaneWaitTime(
                laneType=lane.code,
                laneTypeId=lane_id,
                laneTypeLabel=lane.name_en,
                waitMinutes=live.get("waitMinutes"),
                lanesOpen=live.get("lanesOpen"),
                maxLanes=live.get("maxLanes"),
                isClosed=live.get("isClosed", False),
                updatedAt=live.get("updatedAt"),
                updateTime=live.get("updateTime"),
            ))
        else:
            lane_waits.append(LaneWaitTime(
                laneType=lane.code,
                laneTypeId=lane_id,
                laneTypeLabel=lane.name_en,
            ))

    # Get recent 48h history (wide enough to survive CBP data stalls)
    cutoff = datetime.now(timezone.utc) - timedelta(hours=48)
    history_result = await db.execute(
        select(
            WaitTimeObservation.observed_at,
            WaitTimeObservation.lane_type_id,
            WaitTimeObservation.wait_minutes,
        ).where(
            and_(
                WaitTimeObservation.port_id == crossing_id,
                WaitTimeObservation.observed_at >= cutoff,
            )
        ).order_by(WaitTimeObservation.observed_at.desc())
        .limit(500)
    )
    recent_rows = history_result.all()
    recent_history = [
        {
            "observedAt": row[0].isoformat(),
            "laneTypeId": row[1],
            "waitMinutes": row[2],
        }
        for row in recent_rows
    ]

    return CrossingDetail(
        id=port.id,
        name=port.name_en,
        nameEs=port.name_es,
        cityUs=port.city_us or "",
        cityMx=port.city_mx or "",
        stateUs=port.state_us or "",
        stateMx=port.state_mx or "",
        latitude=float(port.latitude),
        longitude=float(port.longitude),
        isActive=port.is_active,
        timezone=port.timezone,
        lanes=lane_waits,
        recentHistory=recent_history,
        cameras=[
            CameraLink(url=c["url"], nameEn=c["name_en"], nameEs=c["name_es"])
            for c in CAMERAS.get(port.cbp_port_id, [])
        ],
        **port_extra_fields(port),
    )


@router.get("/{crossing_id}/history", response_model=HistoryResponse)
async def get_crossing_history(
    crossing_id: int,
    lane_type: str = Query(default="standard_vehicle"),
    days: int = Query(default=56, ge=7, le=120),
    db: AsyncSession = Depends(get_db),
):
    """Typical wait by weekday and hour, in the port's local time.

    dayOfWeek follows Postgres: 0 = Sunday … 6 = Saturday. Medians over the last `days` days.
    """
    port = (await db.execute(select(PortOfEntry).where(PortOfEntry.id == crossing_id))).scalar_one_or_none()
    if not port:
        raise HTTPException(status_code=404, detail="Crossing not found")

    # Resolve lane type
    lane_result = await db.execute(
        select(LaneType).where(LaneType.code == lane_type)
    )
    lane = lane_result.scalar_one_or_none()
    if not lane:
        raise HTTPException(status_code=400, detail=f"Unknown lane type: {lane_type}")

    cache_key = f"hist:{crossing_id}:{lane.id}:{days}"
    cached = await get_cached_json(cache_key)
    if cached:
        return HistoryResponse(**cached)

    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    local_time = func.timezone(port.timezone, WaitTimeObservation.observed_at)

    result = await db.execute(
        select(
            extract("dow", local_time).label("dow"),
            extract("hour", local_time).label("hour"),
            func.count().label("cnt"),
            func.percentile_cont(0.5).within_group(
                WaitTimeObservation.wait_minutes
            ).label("median"),
            func.percentile_cont(0.25).within_group(
                WaitTimeObservation.wait_minutes
            ).label("p25"),
            func.percentile_cont(0.75).within_group(
                WaitTimeObservation.wait_minutes
            ).label("p75"),
        ).where(
            and_(
                WaitTimeObservation.port_id == crossing_id,
                WaitTimeObservation.lane_type_id == lane.id,
                WaitTimeObservation.wait_minutes.isnot(None),
                WaitTimeObservation.is_closed == False,
                WaitTimeObservation.observed_at >= cutoff,
            )
        ).group_by("dow", "hour")
        .order_by("dow", "hour")
    )

    rows = result.all()
    data = [
        HistoryPoint(
            hour=int(row[1]),
            dayOfWeek=int(row[0]),
            medianWait=float(row[3]) if row[3] is not None else None,
            p25Wait=float(row[4]) if row[4] is not None else None,
            p75Wait=float(row[5]) if row[5] is not None else None,
            sampleCount=int(row[2]),
        )
        for row in rows
    ]

    response = HistoryResponse(
        portId=crossing_id,
        laneTypeId=lane.id,
        data=data,
        timezone=port.timezone,
        days=days,
    )
    await cache_json(cache_key, response.model_dump(mode="json"), ttl=3600)
    return response


# Fast lanes and the regular lane each one is meant to beat
LANE_PAIRS = [
    ("sentri", "standard_vehicle"),
    ("ready_lane", "standard_vehicle"),
    ("pedestrian_ready", "pedestrian"),
]
MIN_PAIR_SAMPLES = 20


@router.get("/{crossing_id}/lane-comparison", response_model=LaneComparisonResponse)
async def get_lane_comparison(
    crossing_id: int,
    days: int = Query(default=30, ge=7, le=120),
    db: AsyncSession = Depends(get_db),
):
    """How much SENTRI / Ready Lane / Ped Ready save versus the regular lane, and how often they were slower.

    Compares the two lanes at the same moments (each ingestion run stamps all lanes with one observed_at).
    Pairs with fewer than MIN_PAIR_SAMPLES matched moments are left out.
    """
    port = (await db.execute(select(PortOfEntry.id).where(PortOfEntry.id == crossing_id))).scalar_one_or_none()
    if port is None:
        raise HTTPException(status_code=404, detail="Crossing not found")

    cache_key = f"lanecmp:{crossing_id}:{days}"
    cached = await get_cached_json(cache_key)
    if cached:
        return LaneComparisonResponse(**cached)

    lane_ids = dict((await db.execute(select(LaneType.code, LaneType.id))).all())
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    fast, base = aliased(WaitTimeObservation), aliased(WaitTimeObservation)

    pairs = []
    for fast_code, base_code in LANE_PAIRS:
        if fast_code not in lane_ids or base_code not in lane_ids:
            continue
        saved = base.wait_minutes - fast.wait_minutes
        row = (await db.execute(
            select(
                func.count().label("n"),
                func.percentile_cont(0.5).within_group(saved).label("median_saved"),
                func.avg(case((fast.wait_minutes > base.wait_minutes, 1.0), else_=0.0)).label("slower"),
            )
            .select_from(fast)
            .join(base, and_(base.port_id == fast.port_id, base.observed_at == fast.observed_at))
            .where(
                fast.port_id == crossing_id,
                fast.lane_type_id == lane_ids[fast_code],
                base.lane_type_id == lane_ids[base_code],
                fast.observed_at >= cutoff,
                fast.wait_minutes.isnot(None), base.wait_minutes.isnot(None),
                fast.is_closed.is_(False), base.is_closed.is_(False),
            )
        )).one()
        if row.n >= MIN_PAIR_SAMPLES:
            pairs.append(LaneComparison(
                fastLane=fast_code,
                baseLane=base_code,
                samples=row.n,
                medianSavedMinutes=round(float(row.median_saved), 1),
                slowerShare=round(float(row.slower), 3),
            ))

    response = LaneComparisonResponse(portId=crossing_id, days=days, pairs=pairs)
    await cache_json(cache_key, response.model_dump(mode="json"), ttl=3600)
    return response
