"""Wait alert rules: when to fire, when to re-arm, message text, input validation."""
from datetime import datetime, timedelta, timezone

from app.services.alerts import (
    REARM_MARGIN,
    alert_message,
    decide,
    is_fresh,
    is_valid_expo_token,
    is_valid_webpush_subscription,
    owner_key,
)
from app.services.push import expo_ticket_is_dead, webpush_status_is_dead

NOW = datetime(2026, 12, 18, 18, 0, tzinfo=timezone.utc)


class TestDecide:
    def test_fires_when_armed_and_at_or_under_threshold(self):
        assert decide(True, 30, 30, False, None, NOW) == (True, False)
        assert decide(True, 12, 30, False, None, NOW) == (True, False)

    def test_does_not_fire_above_threshold(self):
        assert decide(True, 31, 30, False, None, NOW) == (False, True)

    def test_stays_disarmed_while_hovering_near_threshold(self):
        # Fired at 30; the wait wobbles between 28 and 35: no repeat notifications
        for wait in (28, 33, 30, 35):
            assert decide(False, wait, 30, True, NOW, NOW) == (False, False)

    def test_rearms_once_clearly_above(self):
        assert decide(False, 30 + REARM_MARGIN + 1, 30, True, NOW, NOW) == (False, True)

    def test_repeat_cooldown(self):
        recent = NOW - timedelta(hours=1)
        old = NOW - timedelta(hours=4)
        assert decide(True, 10, 30, True, recent, NOW) == (False, True)   # too soon, stays armed
        assert decide(True, 10, 30, True, old, NOW) == (True, False)


class TestFreshness:
    def test_stale_cbp_data_never_alerts(self):
        assert is_fresh({"cbp_updated_at": NOW - timedelta(minutes=10)}, NOW)
        assert not is_fresh({"cbp_updated_at": NOW - timedelta(hours=2)}, NOW)
        assert is_fresh({"cbp_updated_at": None}, NOW)


class TestMessages:
    def test_english(self):
        assert alert_message("en", "San Ysidro", "sentri", 15, 20) == (
            "San Ysidro: 15 min", "SENTRI wait is down to 15 min, within your 20-min alert.")

    def test_spanish(self):
        title, body = alert_message("es", "San Ysidro", "standard_vehicle", 25, 30)
        assert title == "San Ysidro: 25 min"
        assert body == "La espera en Estándar bajó a 25 min, dentro de tu alerta de 30 min."


class TestValidation:
    def test_expo_tokens(self):
        assert is_valid_expo_token("ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]")
        assert is_valid_expo_token("ExpoPushToken[abc-DEF_123]")
        assert not is_valid_expo_token("ExponentPushToken[]")
        assert not is_valid_expo_token("hello")
        assert not is_valid_expo_token("")

    def test_webpush_subscriptions(self):
        good = {"endpoint": "https://fcm.googleapis.com/fcm/send/abc", "keys": {"p256dh": "k", "auth": "a"}}
        assert is_valid_webpush_subscription(good)
        assert not is_valid_webpush_subscription({**good, "endpoint": "http://insecure.example/x"})
        assert not is_valid_webpush_subscription({**good, "keys": {"p256dh": "k"}})

    def test_owner_key_is_stable_and_trimmed(self):
        assert owner_key("ExpoPushToken[abc]") == owner_key(" ExpoPushToken[abc] ")
        assert len(owner_key("x")) == 64


class TestDeadTargets:
    def test_expo_device_not_registered(self):
        assert expo_ticket_is_dead({"status": "error", "details": {"error": "DeviceNotRegistered"}})
        assert not expo_ticket_is_dead({"status": "error", "details": {"error": "MessageRateExceeded"}})
        assert not expo_ticket_is_dead({"status": "ok"})

    def test_webpush_gone(self):
        assert webpush_status_is_dead(410) and webpush_status_is_dead(404)
        assert not webpush_status_is_dead(201) and not webpush_status_is_dead(500)
