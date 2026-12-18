"""Delivery for wait alerts: Expo push (mobile app) and Web Push (browsers)."""
import asyncio
import json

import httpx
import structlog

from app.config import get_settings

logger = structlog.get_logger()
settings = get_settings()

EXPO_BATCH = 100  # Expo accepts up to 100 messages per request


async def send_expo(messages: list[dict]) -> list[dict]:
    """Send Expo push messages; returns one ticket per message, in order.

    A ticket looks like {"status": "ok"} or {"status": "error", "details": {"error": "DeviceNotRegistered"}}.
    On a transport failure every message in the batch gets an error ticket.
    """
    tickets: list[dict] = []
    async with httpx.AsyncClient(timeout=15) as client:
        for i in range(0, len(messages), EXPO_BATCH):
            batch = messages[i:i + EXPO_BATCH]
            try:
                r = await client.post(
                    settings.expo_push_url,
                    json=batch,
                    headers={"Accept": "application/json", "Content-Type": "application/json"},
                )
                r.raise_for_status()
                data = r.json().get("data", [])
                tickets.extend(data if len(data) == len(batch) else [{"status": "error"}] * len(batch))
            except Exception as e:
                logger.warning("expo_push_failed", error=str(e), batch=len(batch))
                tickets.extend([{"status": "error", "details": {"error": "TransportError"}}] * len(batch))
    return tickets


def expo_ticket_is_dead(ticket: dict) -> bool:
    """The token will never work again (app uninstalled / token revoked)."""
    return (ticket.get("details") or {}).get("error") == "DeviceNotRegistered"


def _send_webpush_sync(subscription: dict, payload: dict) -> int:
    from pywebpush import WebPushException, webpush

    try:
        resp = webpush(
            subscription_info=subscription,
            data=json.dumps(payload),
            vapid_private_key=settings.vapid_private_key,
            vapid_claims={"sub": settings.vapid_subject},
            ttl=3600,
            timeout=10,
        )
        return resp.status_code
    except WebPushException as e:
        return e.response.status_code if e.response is not None else 0
    except Exception as e:
        logger.warning("webpush_failed", error=str(e))
        return 0


async def send_webpush(subscription: dict, payload: dict) -> int:
    """Send one Web Push message; returns the push service's HTTP status (0 on transport failure)."""
    return await asyncio.to_thread(_send_webpush_sync, subscription, payload)


def webpush_status_is_dead(status: int) -> bool:
    """404/410 from the push service: the browser unsubscribed or the subscription expired."""
    return status in (404, 410)
