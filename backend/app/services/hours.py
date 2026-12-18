"""Interpret CBP's posted-hours strings ("24 hrs/day", "6 am-10 pm", "8 am-Midnight")."""
import re
from datetime import datetime
from typing import Optional
from zoneinfo import ZoneInfo

_TIME = r"(\d{1,2})(?::(\d{2}))?\s*(am|pm)|(midnight|noon)"
_RANGE = re.compile(rf"^\s*(?:{_TIME})\s*-\s*(?:{_TIME})\s*$", re.IGNORECASE)


def _to_minutes(hour, minute, ampm, word) -> int:
    if word:
        return 0 if word.lower() == "midnight" else 12 * 60
    h = int(hour) % 12 + (12 if ampm.lower() == "pm" else 0)
    return h * 60 + int(minute or 0)


def parse_hours(hours: Optional[str]) -> Optional[tuple[int, int]]:
    """(open, close) in minutes after local midnight; (0, 1440) for 24h. None if unknown.
    A close of "Midnight" is 1440 (end of day), not 0."""
    if not hours:
        return None
    if "24" in hours and ("hr" in hours.lower() or "hour" in hours.lower()):
        return (0, 24 * 60)
    m = _RANGE.match(hours)
    if not m:
        return None
    start = _to_minutes(*m.group(1, 2, 3, 4))
    end = _to_minutes(*m.group(5, 6, 7, 8))
    if end == 0:
        end = 24 * 60
    return (start, end)


def is_open_now(hours: Optional[str], tz_name: str, now: datetime) -> Optional[bool]:
    """Whether the posted hours cover `now` in the port's local time. None if unparseable."""
    span = parse_hours(hours)
    if span is None:
        return None
    start, end = span
    local = now.astimezone(ZoneInfo(tz_name))
    minute = local.hour * 60 + local.minute
    if start <= end:
        return start <= minute < end
    return minute >= start or minute < end  # overnight span, e.g. "10 pm-6 am"
