"""Wait alerts: decide who to notify after each ingestion, and send the notifications."""
import hashlib
import json
import re
from datetime import datetime, timedelta, timezone
from typing import Optional

import structlog
from sqlalchemy import delete, select, update

from app.database import AsyncSessionLocal
from app.models.alert import AlertSubscription
from app.models.port import LaneType, PortOfEntry
from app.services import push

logger = structlog.get_logger()

ONE_SHOT_LIFETIME = timedelta(hours=24)   # a one-time alert that never fires disappears after a day
REPEAT_LIFETIME = timedelta(days=30)      # a repeating alert lasts a month unless saved again
REPEAT_COOLDOWN = timedelta(hours=3)      # a repeating alert fires at most once per 3 hours
REARM_MARGIN = 5                          # re-arm only once the wait is this many minutes above the threshold
MAX_DATA_AGE = timedelta(minutes=45)      # never alert on stale CBP data
MAX_ALERTS_PER_DEVICE = 10

EXPO_TOKEN = re.compile(r"^Expo(nent)?PushToken\[[A-Za-z0-9_\-]+\]$")

LANE_NAMES = {
    "standard_vehicle": ("Standard", "Estándar"),
    "sentri": ("SENTRI", "SENTRI"),
    "ready_lane": ("Ready Lane", "Ready Lane"),
    "pedestrian": ("Pedestrian", "Peatonal"),
    "pedestrian_ready": ("Pedestrian Ready Lane", "Peatonal Ready Lane"),
    "commercial": ("Commercial", "Comercial"),
}


def owner_key(owner: str) -> str:
    """Stable id for a device: SHA-256 of its Expo token or Web Push endpoint."""
    return hashlib.sha256(owner.strip().encode("utf-8")).hexdigest()


def is_valid_expo_token(token: str) -> bool:
    return bool(EXPO_TOKEN.match(token or ""))


def is_valid_webpush_subscription(sub: dict) -> bool:
    keys = sub.get("keys") or {}
    endpoint = sub.get("endpoint") or ""
    return endpoint.startswith("https://") and bool(keys.get("p256dh")) and bool(keys.get("auth"))


def decide(
    armed: bool,
    wait: int,
    threshold: int,
    repeat: bool,
    last_notified_at: Optional[datetime],
    now: datetime,
) -> tuple[bool, bool]:
    """(notify, armed_after). Fires when an armed alert's wait is at or under the threshold;
    re-arms once the wait climbs REARM_MARGIN above it, so a wait hovering at the line doesn't spam."""
    if armed and wait <= threshold:
        if repeat and last_notified_at is not None and now - last_notified_at < REPEAT_COOLDOWN:
            return False, armed
        return True, False
    if not armed and wait > threshold + REARM_MARGIN:
        return False, True
    return False, armed


def alert_message(locale: str, port_name: str, lane_code: str, wait: int, threshold: int) -> tuple[str, str]:
    en, es = LANE_NAMES.get(lane_code, (lane_code, lane_code))
    title = f"{port_name}: {wait} min"
    if locale == "es":
        return title, f"La espera en {es} bajó a {wait} min, dentro de tu alerta de {threshold} min."
    return title, f"{en} wait is down to {wait} min, within your {threshold}-min alert."


def is_fresh(obs: dict, now: datetime) -> bool:
    cbp = obs.get("cbp_updated_at")
    return cbp is None or now - cbp <= MAX_DATA_AGE


async def evaluate_alerts(latest: dict[tuple[int, int], dict], now: Optional[datetime] = None) -> int:
    """Check every alert against the observations just ingested; returns notifications sent.

    `latest` maps (port_id, lane_type_id) to a normalized observation (wait_minutes, is_closed, cbp_updated_at).
    """
    now = now or datetime.now(timezone.utc)
    log = logger.bind(service="alerts")
    outgoing: list[tuple[AlertSubscription, str, str, dict]] = []

    async with AsyncSessionLocal() as session:
        await session.execute(delete(AlertSubscription).where(AlertSubscription.expires_at < now))
        subs = (await session.execute(select(AlertSubscription))).scalars().all()
        if not subs:
            await session.commit()
            return 0
        ports = {p.id: p for p in (await session.execute(select(PortOfEntry))).scalars().all()}
        lanes = {lt.id: lt.code for lt in (await session.execute(select(LaneType))).scalars().all()}

        for sub in subs:
            obs = latest.get((sub.port_id, sub.lane_type_id))
            if not obs or obs.get("is_closed") or obs.get("wait_minutes") is None or not is_fresh(obs, now):
                continue
            wait = int(obs["wait_minutes"])
            notify, sub.armed = decide(sub.armed, wait, sub.threshold_minutes, sub.repeat, sub.last_notified_at, now)
            if not notify:
                continue
            port = ports.get(sub.port_id)
            name = (port.name_es if sub.locale == "es" else port.name_en) if port else "Border crossing"
            title, body = alert_message(sub.locale, name, lanes.get(sub.lane_type_id, ""), wait, sub.threshold_minutes)
            data = {"crossingId": sub.port_id, "url": f"/{sub.locale}/crossing/{sub.port_id}"}
            outgoing.append((sub, title, body, data))
            sub.last_notified_at = now
        await session.commit()

        if not outgoing:
            return 0

        dead: set[int] = set()
        delivered: set[int] = set()
        expo = [o for o in outgoing if o[0].channel == "expo"]
        if expo:
            tickets = await push.send_expo([
                {"to": s.target, "title": t, "body": b, "data": d, "sound": "default", "priority": "high"}
                for s, t, b, d in expo
            ])
            for (s, *_), ticket in zip(expo, tickets):
                if ticket.get("status") == "ok":
                    delivered.add(s.id)
                elif push.expo_ticket_is_dead(ticket):
                    dead.add(s.id)
        for s, t, b, d in (o for o in outgoing if o[0].channel == "webpush"):
            status = await push.send_webpush(json.loads(s.target), {"title": t, "body": b, **d})
            if 200 <= status < 300:
                delivered.add(s.id)
            elif push.webpush_status_is_dead(status):
                dead.add(s.id)

        # One-time alerts are done once delivered; dead devices are dropped;
        # anything that failed for another reason (network, push service hiccup) tries again next run.
        finished = dead | {s.id for s, *_ in outgoing if not s.repeat and s.id in delivered}
        retry = {s.id for s, *_ in outgoing} - delivered - dead
        if finished:
            await session.execute(delete(AlertSubscription).where(AlertSubscription.id.in_(finished)))
        if retry:
            await session.execute(
                update(AlertSubscription).where(AlertSubscription.id.in_(retry)).values(armed=True, last_notified_at=None)
            )
        await session.commit()

    log.info("alerts_evaluated", candidates=len(outgoing), sent=len(delivered), removed=len(finished), retry=len(retry))
    return len(delivered)
