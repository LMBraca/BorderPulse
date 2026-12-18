"""Tests for the CBP ingestion service."""
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import pytest
from app.services.ingestion import (
    parse_wait_minutes,
    parse_lanes_open,
    is_closed,
    normalize_cbp_record,
    parse_cbp_timestamp,
    cbp_feed_timezone,
    _get_json_age_seconds,
)

PACIFIC = ZoneInfo("America/Tijuana")
ARIZONA = ZoneInfo("America/Phoenix")
MOUNTAIN = ZoneInfo("America/Denver")
CENTRAL = ZoneInfo("America/Chicago")


class TestParseCbpTimestamp:
    """CBP's JSON date/time fields are in the port's local time, not UTC."""

    def test_same_instant_reported_in_each_zone(self):
        # Real CBP feed, 2026-12-18: one update read differently per port.
        expected = datetime(2026, 12, 18, 18, 11, 13, tzinfo=timezone.utc)
        assert parse_cbp_timestamp("12/18/2026", "10:11:13", PACIFIC) == expected
        assert parse_cbp_timestamp("12/18/2026", "11:11:13", ARIZONA) == expected
        assert parse_cbp_timestamp("12/18/2026", "11:11:13", MOUNTAIN) == expected
        assert parse_cbp_timestamp("12/18/2026", "12:11:13", CENTRAL) == expected

    def test_daylight_saving_time(self):
        # July: Pacific is UTC-7 (PDT) ...
        assert parse_cbp_timestamp("7/4/2026", "10:00:00", PACIFIC) == datetime(
            2026, 7, 4, 17, 0, tzinfo=timezone.utc
        )
        # ... and Arizona stays UTC-7 (no DST).
        assert parse_cbp_timestamp("7/4/2026", "10:00:00", ARIZONA) == datetime(
            2026, 7, 4, 17, 0, tzinfo=timezone.utc
        )

    def test_returns_utc(self):
        ts = parse_cbp_timestamp("12/18/2026", "10:11:13", PACIFIC)
        assert ts.tzinfo == timezone.utc

    def test_missing_or_invalid(self):
        assert parse_cbp_timestamp("", "10:11:13", PACIFIC) is None
        assert parse_cbp_timestamp("12/18/2026", "", PACIFIC) is None
        assert parse_cbp_timestamp("not a date", "10:11:13", PACIFIC) is None


class TestJsonAge:
    @staticmethod
    def _cbp_record(port_number, tz, when):
        local = when.astimezone(tz)
        return {
            "port_number": port_number,
            "date": f"{local.month}/{local.day}/{local.year}",
            "time": local.strftime("%H:%M:%S"),
        }

    def test_fresh_feed_is_not_stale(self):
        # Before the fix this read as 6-8 hours old and forced the RSS fallback.
        now = datetime.now(timezone.utc)
        port_tz = {"250401": PACIFIC, "240201": MOUNTAIN, "230501": CENTRAL}
        records = [self._cbp_record(p, tz, now) for p, tz in port_tz.items()]
        age = _get_json_age_seconds(records, port_tz)
        assert age is not None and 0 <= age < 60

    def test_untracked_ports_are_ignored(self):
        now = datetime.now(timezone.utc)
        records = [
            self._cbp_record("250401", PACIFIC, now),
            {"port_number": "999999", "date": "1/1/2020", "time": "00:00:00"},
        ]
        age = _get_json_age_seconds(records, {"250401": PACIFIC})
        assert age is not None and age < 60

    def test_no_tracked_ports(self):
        records = [{"port_number": "999999", "date": "1/1/2020", "time": "00:00:00"}]
        assert _get_json_age_seconds(records, {"250401": PACIFIC}) is None

    def test_one_mislabelled_port_cannot_hide_a_stale_feed(self):
        # Feed is 3h old, but one port's time reads as 1h in the future.
        now = datetime.now(timezone.utc)
        stale = now - timedelta(hours=3)
        port_tz = {"250401": PACIFIC, "240201": MOUNTAIN, "230501": CENTRAL}
        records = [self._cbp_record(p, tz, stale) for p, tz in port_tz.items()]
        records[2] = self._cbp_record("230501", CENTRAL, now + timedelta(hours=1))
        age = _get_json_age_seconds(records, port_tz)
        assert age > timedelta(hours=2).total_seconds()


class TestCbpFeedTimezone:
    def test_ports_cbp_reports_in_another_zone(self):
        # Douglas and Naco (AZ) come through in Pacific, Paso Del Norte (El Paso) in Central.
        same_instant = datetime(2026, 12, 18, 18, 11, 13, tzinfo=timezone.utc)
        douglas = cbp_feed_timezone("260101", "America/Phoenix")
        naco = cbp_feed_timezone("260305", "America/Phoenix")
        pdn = cbp_feed_timezone("202401", "America/Denver")
        assert parse_cbp_timestamp("12/18/2026", "10:11:13", douglas) == same_instant
        assert parse_cbp_timestamp("12/18/2026", "10:11:13", naco) == same_instant
        assert parse_cbp_timestamp("12/18/2026", "12:11:13", pdn) == same_instant

    def test_other_ports_use_their_own_zone(self):
        assert cbp_feed_timezone("250401", "America/Tijuana") == PACIFIC
        assert cbp_feed_timezone("260401", "America/Phoenix") == ARIZONA


class TestParseWaitMinutes:
    def test_normal_integer(self):
        assert parse_wait_minutes("45") == 45

    def test_with_min_suffix(self):
        assert parse_wait_minutes("30 min") == 30

    def test_zero(self):
        assert parse_wait_minutes("0") == 0

    def test_na(self):
        assert parse_wait_minutes("N/A") is None

    def test_empty(self):
        assert parse_wait_minutes("") is None

    def test_none(self):
        assert parse_wait_minutes(None) is None

    def test_no_delay(self):
        assert parse_wait_minutes("no delay") is None

    def test_lanes_closed(self):
        assert parse_wait_minutes("Lanes Closed") is None

    def test_negative_clamps_to_zero(self):
        assert parse_wait_minutes("-5") == 0


class TestParseLanesOpen:
    def test_normal(self):
        assert parse_lanes_open(4) == 4

    def test_string_number(self):
        assert parse_lanes_open("3") == 3

    def test_none(self):
        assert parse_lanes_open(None) is None

    def test_invalid(self):
        assert parse_lanes_open("abc") is None


class TestIsClosed:
    def test_closed_string(self):
        assert is_closed("Lanes Closed", None) is True

    def test_zero_lanes(self):
        assert is_closed("0", 0) is True

    def test_normal(self):
        assert is_closed("30", 4) is False


class TestNormalizeCbpRecord:
    @pytest.fixture
    def port_map(self):
        return {"250401": 1}  # San Ysidro

    @pytest.fixture
    def lane_map(self):
        return {
            "standard_vehicle": 1,
            "sentri": 2,
            "ready_lane": 3,
            "pedestrian": 4,
            "pedestrian_ready": 5,
            "commercial": 6,
        }

    @pytest.fixture
    def port_tz(self):
        return {"250401": PACIFIC}

    def test_known_port_produces_observations(self, port_map, lane_map, port_tz):
        record = {
            "port_number": "250401",
            "date": "3/18/2026",
            "time": "10:22:17",
            "passenger_vehicle_lanes": {
                "standard_lanes": {
                    "delay_minutes": "45",
                    "lanes_open": "6",
                    "operational_status": "45",
                },
                "NEXUS_SENTRI_lanes": {
                    "delay_minutes": "10",
                    "lanes_open": "2",
                    "operational_status": "10",
                },
            },
            "pedestrian_lanes": {
                "standard_lanes": {
                    "delay_minutes": "15",
                    "lanes_open": "3",
                    "operational_status": "15",
                },
            },
        }
        observations = normalize_cbp_record(record, port_map, lane_map, port_tz)
        assert len(observations) >= 3
        vehicle_obs = [o for o in observations if o["lane_type_id"] == 1]
        assert len(vehicle_obs) == 1
        assert vehicle_obs[0]["wait_minutes"] == 45
        assert vehicle_obs[0]["port_id"] == 1
        # 10:22:17 Pacific on 3/18/2026 is PDT (UTC-7), not UTC
        assert vehicle_obs[0]["cbp_updated_at"] == datetime(
            2026, 3, 18, 17, 22, 17, tzinfo=timezone.utc
        )

    def test_unknown_port_returns_empty(self, port_map, lane_map, port_tz):
        record = {"port_number": "999999"}
        assert normalize_cbp_record(record, port_map, lane_map, port_tz) == []

    def test_closed_lanes(self, port_map, lane_map, port_tz):
        record = {
            "port_number": "250401",
            "passenger_vehicle_lanes": {
                "standard_lanes": {
                    "delay_minutes": "Lanes Closed",
                    "lanes_open": "0",
                    "operational_status": "Lanes Closed",
                },
            },
        }
        observations = normalize_cbp_record(record, port_map, lane_map, port_tz)
        vehicle_obs = [o for o in observations if o["lane_type_id"] == 1]
        assert len(vehicle_obs) == 1
        assert vehicle_obs[0]["is_closed"] is True
        assert vehicle_obs[0]["wait_minutes"] is None

    def test_empty_lane_data_skipped(self, port_map, lane_map, port_tz):
        record = {
            "port_number": "250401",
            "passenger_vehicle_lanes": {},
        }
        observations = normalize_cbp_record(record, port_map, lane_map, port_tz)
        vehicle_obs = [o for o in observations if o["lane_type_id"] == 1]
        assert len(vehicle_obs) == 0

    def test_pedestrian_ready_lane(self, port_map, lane_map, port_tz):
        record = {
            "port_number": "250401",
            "pedestrian_lanes": {
                "standard_lanes": {
                    "delay_minutes": "20",
                    "lanes_open": "4",
                    "operational_status": "20",
                },
                "ready_lanes": {
                    "delay_minutes": "5",
                    "lanes_open": "2",
                    "operational_status": "5",
                },
            },
        }
        observations = normalize_cbp_record(record, port_map, lane_map, port_tz)
        ped_obs = [o for o in observations if o["lane_type_id"] == 4]
        ped_ready_obs = [o for o in observations if o["lane_type_id"] == 5]
        assert len(ped_obs) == 1
        assert ped_obs[0]["wait_minutes"] == 20
        assert len(ped_ready_obs) == 1
        assert ped_ready_obs[0]["wait_minutes"] == 5
