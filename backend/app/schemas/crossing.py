from pydantic import BaseModel
from datetime import datetime
from typing import Optional


class LaneWaitTime(BaseModel):
    laneType: str
    laneTypeId: int
    laneTypeLabel: str
    waitMinutes: Optional[int] = None
    lanesOpen: Optional[int] = None
    maxLanes: Optional[int] = None
    isClosed: bool = False
    updatedAt: Optional[datetime] = None
    updateTime: Optional[str] = None


class CrossingSummary(BaseModel):
    id: int
    name: str
    cityUs: str
    cityMx: str
    stateUs: str
    stateMx: str
    latitude: float
    longitude: float
    isActive: bool
    lanes: list[LaneWaitTime] = []
    trend: Optional[str] = None  # "rising", "falling", "stable"
    lastUpdated: Optional[datetime] = None
    area: Optional[str] = None         # metro-area slug, e.g. "el-paso-juarez"
    hours: Optional[str] = None        # CBP's posted hours, e.g. "6 am-10 pm"
    portStatus: Optional[str] = None   # CBP's port status, e.g. "Open"
    openNow: Optional[bool] = None     # posted hours cover the port's local time now
    notice: Optional[str] = None       # CBP construction notice


class CameraLink(BaseModel):
    url: str
    nameEn: str
    nameEs: str


class CrossingDetail(CrossingSummary):
    nameEs: str
    stateMx: str
    timezone: str
    recentHistory: list[dict] = []  # Last 24h observations
    cameras: list[CameraLink] = []  # official live-camera pages (app/seed/cameras.py)


class CrossingMapMarker(BaseModel):
    id: int
    name: str
    latitude: float
    longitude: float
    worstWait: Optional[int] = None  # Highest wait across lanes
    status: str = "unknown"  # "green", "yellow", "red", "unknown"


class HistoryPoint(BaseModel):
    hour: int
    dayOfWeek: int
    medianWait: Optional[float] = None
    p25Wait: Optional[float] = None
    p75Wait: Optional[float] = None
    sampleCount: int = 0


class HistoryResponse(BaseModel):
    portId: int
    laneTypeId: int
    data: list[HistoryPoint] = []
    timezone: Optional[str] = None  # hours and weekdays are in this (the port's) time zone
    days: Optional[int] = None      # length of the window the medians cover


class LaneComparison(BaseModel):
    fastLane: str              # e.g. "sentri"
    baseLane: str              # the regular lane it is compared with, e.g. "standard_vehicle"
    samples: int               # moments when both lanes reported a wait
    medianSavedMinutes: float  # median of (base wait - fast wait)
    slowerShare: float         # share of those moments when the fast lane was slower (0-1)


class LaneComparisonResponse(BaseModel):
    portId: int
    days: int
    pairs: list[LaneComparison] = []
