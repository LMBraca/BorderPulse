from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    # Database
    database_url: str = "postgresql+asyncpg://borderpulse:borderpulse@localhost:5432/borderpulse"
    database_url_sync: str = "postgresql://borderpulse:borderpulse@localhost:5432/borderpulse"

    # Redis
    redis_url: str = "redis://localhost:6379/0"

    # CBP API
    cbp_api_url: str = "https://bwt.cbp.gov/api/waittimes"
    cbp_rss_base_url: str = "https://bwt.cbp.gov/api/bwtRss/rssbyportnum/HTML"
    ingestion_interval_seconds: int = 300

    # App
    env: str = "development"
    log_level: str = "INFO"
    api_prefix: str = "/api/v1"
    cors_origins: str = "http://localhost:3000"

    # Wait alerts (push notifications)
    expo_push_url: str = "https://exp.host/--/api/v2/push/send"
    # Web Push (VAPID). Web alerts are off unless all three are set; generate with scripts/generate_vapid_keys.py
    vapid_public_key: str = ""    # base64url, uncompressed P-256 point (given to browsers)
    vapid_private_key: str = ""   # base64url raw private key (secret)
    vapid_subject: str = ""       # "mailto:you@example.com" or your site's https URL

    @property
    def web_push_enabled(self) -> bool:
        return bool(self.vapid_public_key and self.vapid_private_key and self.vapid_subject)

    model_config = {"env_prefix": "BP_", "env_file": ".env", "extra": "ignore"}


@lru_cache
def get_settings() -> Settings:
    return Settings()
