"""Posted hours parsing, open-now, and extracting status from CBP's feed."""
from datetime import datetime, timezone

from app.services.hours import is_open_now, parse_hours
from app.services.ingestion import extract_port_status

UTC = timezone.utc


class TestParseHours:
    def test_all_cbp_formats_seen_in_the_feed(self):
        # Every distinct value in CBP's Mexican-border feed on 2026-12-18
        assert parse_hours("24 hrs/day") == (0, 1440)
        assert parse_hours("6 am-10 pm") == (360, 1320)
        assert parse_hours("6 am-2 pm") == (360, 840)
        assert parse_hours("6 am-Midnight") == (360, 1440)
        assert parse_hours("7 am-11 pm") == (420, 1380)
        assert parse_hours("8 am-Midnight") == (480, 1440)
        assert parse_hours("10 am-6 pm") == (600, 1080)
        assert parse_hours("9 am-5 pm") == (540, 1020)

    def test_minutes_and_noon(self):
        assert parse_hours("7:30 am-Noon") == (450, 720)

    def test_unknown(self):
        assert parse_hours(None) is None
        assert parse_hours("") is None
        assert parse_hours("Varies") is None


class TestIsOpenNow:
    # Tijuana is UTC-8 in December, UTC-7 in July
    def test_inside_and_outside_hours(self):
        assert is_open_now("6 am-10 pm", "America/Tijuana", datetime(2026, 12, 18, 14, 0, tzinfo=UTC)) is True   # 6:00
        assert is_open_now("6 am-10 pm", "America/Tijuana", datetime(2026, 12, 18, 13, 59, tzinfo=UTC)) is False  # 5:59
        assert is_open_now("6 am-10 pm", "America/Tijuana", datetime(2026, 12, 19, 6, 0, tzinfo=UTC)) is False    # 22:00

    def test_midnight_close(self):
        assert is_open_now("6 am-Midnight", "America/Tijuana", datetime(2026, 12, 19, 7, 30, tzinfo=UTC)) is True  # 23:30

    def test_daylight_saving(self):
        # 13:30 UTC is 6:30 PDT (open) in July but 5:30 PST (closed) in December
        assert is_open_now("6 am-10 pm", "America/Tijuana", datetime(2026, 7, 4, 13, 30, tzinfo=UTC)) is True
        assert is_open_now("6 am-10 pm", "America/Tijuana", datetime(2026, 12, 18, 13, 30, tzinfo=UTC)) is False

    def test_always_open_and_unknown(self):
        assert is_open_now("24 hrs/day", "America/Chicago", datetime(2026, 12, 18, 9, 0, tzinfo=UTC)) is True
        assert is_open_now(None, "America/Chicago", datetime(2026, 12, 18, 9, 0, tzinfo=UTC)) is None


class TestExtractPortStatus:
    def test_maps_tracked_ports_and_blanks_to_none(self):
        records = [
            {"port_number": "250401", "hours": "24 hrs/day", "port_status": "Open", "construction_notice": ""},
            {"port_number": "260801", "hours": "6 am-10 pm", "port_status": "Open",
             "construction_notice": "Lane 3 closed for repairs"},
            {"port_number": "999999", "hours": "24 hrs/day", "port_status": "Open"},
        ]
        out = extract_port_status(records, {"250401": 1, "260801": 7})
        assert out == {
            1: {"hours": "24 hrs/day", "port_status": "Open", "construction_notice": None},
            7: {"hours": "6 am-10 pm", "port_status": "Open", "construction_notice": "Lane 3 closed for repairs"},
        }


class TestSeedAreas:
    """Every seeded port belongs to a metro area, and an area's ports are close together."""

    def _ports(self):
        import json
        from pathlib import Path
        return json.loads((Path(__file__).parent.parent / "app/seed/ports.json").read_text(encoding="utf-8"))["ports"]

    def test_every_port_has_a_slug_area(self):
        import re
        for p in self._ports():
            assert re.fullmatch(r"[a-z]+(-[a-z]+)*", p.get("area") or ""), p["name_en"]

    def test_area_ports_within_130_km(self):
        from math import asin, cos, radians, sin, sqrt
        def km(a, b):
            la1, lo1, la2, lo2 = map(radians, (a["latitude"], a["longitude"], b["latitude"], b["longitude"]))
            h = sin((la2 - la1) / 2) ** 2 + cos(la1) * cos(la2) * sin((lo2 - lo1) / 2) ** 2
            return 2 * 6371 * asin(sqrt(h))
        by_area = {}
        for p in self._ports():
            by_area.setdefault(p["area"], []).append(p)
        assert len(by_area) == 15
        for area, ports in by_area.items():
            for a in ports:
                for b in ports:
                    assert km(a, b) < 130, f"{area}: {a['name_en']} - {b['name_en']} {km(a, b):.0f} km"


class TestCameraLinks:
    def test_cameras_point_at_seeded_ports_over_https(self):
        import json
        from pathlib import Path
        from app.seed.cameras import CAMERAS
        ports = {p["cbp_port_id"] for p in json.loads(
            (Path(__file__).parent.parent / "app/seed/ports.json").read_text(encoding="utf-8"))["ports"]}
        assert CAMERAS, "expected at least one camera"
        for port_id, cams in CAMERAS.items():
            assert port_id in ports, f"camera for unknown port {port_id}"
            for c in cams:
                assert c["url"].startswith("https://")
                assert c["name_en"] and c["name_es"]
