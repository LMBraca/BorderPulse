from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field


class WebPushKeys(BaseModel):
    p256dh: str
    auth: str


class WebPushSubscription(BaseModel):
    endpoint: str
    keys: WebPushKeys
    expirationTime: Optional[float] = None


class AlertCreate(BaseModel):
    channel: Literal["expo", "webpush"]
    token: Optional[str] = None                        # Expo push token (channel "expo")
    subscription: Optional[WebPushSubscription] = None  # PushSubscription.toJSON() (channel "webpush")
    crossingId: int
    laneType: str = "standard_vehicle"
    thresholdMinutes: int = Field(ge=0, le=240)
    repeat: bool = False
    locale: Literal["en", "es"] = "en"


class AlertOwner(BaseModel):
    """Proves which device is asking: its Expo token, or its Web Push endpoint."""
    owner: str = Field(min_length=10, max_length=2000)


class AlertOut(BaseModel):
    id: int
    crossingId: int
    laneType: str
    thresholdMinutes: int
    repeat: bool
    createdAt: datetime
    expiresAt: datetime


class AlertConfig(BaseModel):
    webPushPublicKey: Optional[str] = None  # null when the server has no VAPID keys (web alerts off)
    maxPerDevice: int
