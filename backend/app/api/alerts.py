"""Wait alerts. No accounts: a device proves ownership with its push token (mobile) or push endpoint (web)."""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.database import get_db
from app.models.alert import AlertSubscription
from app.models.port import LaneType, PortOfEntry
from app.schemas.alert import AlertConfig, AlertCreate, AlertOut, AlertOwner
from app.services.alerts import (
    MAX_ALERTS_PER_DEVICE,
    ONE_SHOT_LIFETIME,
    REPEAT_LIFETIME,
    is_valid_expo_token,
    is_valid_webpush_subscription,
    owner_key,
)

router = APIRouter(prefix="/alerts", tags=["alerts"])
settings = get_settings()


def _out(sub: AlertSubscription, lane_code: str) -> AlertOut:
    return AlertOut(
        id=sub.id,
        crossingId=sub.port_id,
        laneType=lane_code,
        thresholdMinutes=sub.threshold_minutes,
        repeat=sub.repeat,
        createdAt=sub.created_at,
        expiresAt=sub.expires_at,
    )


@router.get("/config", response_model=AlertConfig)
async def alert_config():
    return AlertConfig(
        webPushPublicKey=settings.vapid_public_key if settings.web_push_enabled else None,
        maxPerDevice=MAX_ALERTS_PER_DEVICE,
    )


@router.post("", response_model=AlertOut, status_code=201)
async def create_alert(body: AlertCreate, db: AsyncSession = Depends(get_db)):
    """Create (or update, for the same device + crossing + lane) a wait alert."""
    if body.channel == "expo":
        if not body.token or not is_valid_expo_token(body.token):
            raise HTTPException(status_code=422, detail="A valid Expo push token is required")
        target, owner = body.token, body.token
    else:
        if not settings.web_push_enabled:
            raise HTTPException(status_code=503, detail="Web push is not configured on this server")
        sub = body.subscription.model_dump() if body.subscription else {}
        if not is_valid_webpush_subscription(sub):
            raise HTTPException(status_code=422, detail="A valid Web Push subscription is required")
        target, owner = body.subscription.model_dump_json(), body.subscription.endpoint

    port = (await db.execute(select(PortOfEntry.id).where(PortOfEntry.id == body.crossingId))).scalar_one_or_none()
    if port is None:
        raise HTTPException(status_code=404, detail="Crossing not found")
    lane = (await db.execute(select(LaneType).where(LaneType.code == body.laneType))).scalar_one_or_none()
    if lane is None:
        raise HTTPException(status_code=400, detail=f"Unknown lane type: {body.laneType}")

    key = owner_key(owner)
    now = datetime.now(timezone.utc)
    expires = now + (REPEAT_LIFETIME if body.repeat else ONE_SHOT_LIFETIME)
    existing = (await db.execute(
        select(AlertSubscription).where(
            AlertSubscription.owner_key == key,
            AlertSubscription.port_id == body.crossingId,
            AlertSubscription.lane_type_id == lane.id,
        )
    )).scalar_one_or_none()

    if existing:
        existing.target = target  # web push keys can rotate
        existing.threshold_minutes = body.thresholdMinutes
        existing.repeat = body.repeat
        existing.locale = body.locale
        existing.armed = True
        existing.expires_at = expires
        sub = existing
    else:
        count = (await db.execute(
            select(func.count()).select_from(AlertSubscription).where(
                AlertSubscription.owner_key == key, AlertSubscription.expires_at >= now
            )
        )).scalar_one()
        if count >= MAX_ALERTS_PER_DEVICE:
            raise HTTPException(status_code=409, detail=f"At most {MAX_ALERTS_PER_DEVICE} alerts per device")
        sub = AlertSubscription(
            channel=body.channel, target=target, owner_key=key, port_id=body.crossingId, lane_type_id=lane.id,
            threshold_minutes=body.thresholdMinutes, repeat=body.repeat, armed=True, locale=body.locale,
            created_at=now, expires_at=expires,
        )
        db.add(sub)
    await db.commit()
    await db.refresh(sub)
    return _out(sub, lane.code)


@router.post("/mine", response_model=list[AlertOut])
async def my_alerts(body: AlertOwner, db: AsyncSession = Depends(get_db)):
    """This device's active alerts (owner = its Expo token or Web Push endpoint)."""
    now = datetime.now(timezone.utc)
    rows = (await db.execute(
        select(AlertSubscription, LaneType.code)
        .join(LaneType, LaneType.id == AlertSubscription.lane_type_id)
        .where(AlertSubscription.owner_key == owner_key(body.owner), AlertSubscription.expires_at >= now)
        .order_by(AlertSubscription.created_at)
    )).all()
    return [_out(sub, code) for sub, code in rows]


@router.post("/{alert_id}/delete", status_code=204)
async def delete_alert(alert_id: int, body: AlertOwner, db: AsyncSession = Depends(get_db)):
    sub = (await db.execute(
        select(AlertSubscription).where(
            AlertSubscription.id == alert_id, AlertSubscription.owner_key == owner_key(body.owner)
        )
    )).scalar_one_or_none()
    if sub is None:
        raise HTTPException(status_code=404, detail="Alert not found")
    await db.delete(sub)
    await db.commit()
    return Response(status_code=204)
