from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint, func
from app.database import Base


class AlertSubscription(Base):
    """"Tell me when <crossing> <lane> drops to <threshold> minutes or less."

    No accounts: whoever holds the push token (mobile) or push endpoint (web) owns the alert.
    owner_key is the SHA-256 of that token/endpoint, used to list and delete a device's alerts.
    """
    __tablename__ = "alert_subscriptions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    channel = Column(String(10), nullable=False)          # "expo" | "webpush"
    target = Column(Text, nullable=False)                 # Expo push token, or Web Push subscription JSON
    owner_key = Column(String(64), nullable=False, index=True)
    port_id = Column(Integer, ForeignKey("ports_of_entry.id", ondelete="CASCADE"), nullable=False)
    lane_type_id = Column(Integer, ForeignKey("lane_types.id", ondelete="CASCADE"), nullable=False)
    threshold_minutes = Column(Integer, nullable=False)
    repeat = Column(Boolean, nullable=False, default=False)   # False: notify once, then delete
    armed = Column(Boolean, nullable=False, default=True)     # re-armed when the wait climbs back up
    locale = Column(String(5), nullable=False, default="en")
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    last_notified_at = Column(DateTime(timezone=True), nullable=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)

    __table_args__ = (UniqueConstraint("owner_key", "port_id", "lane_type_id", name="uq_alert_owner_port_lane"),)
