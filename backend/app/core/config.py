from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """Environment-backed configuration. Secrets never reach the frontend."""

    model_config = SettingsConfigDict(
        env_file=(BACKEND_DIR / ".env", BACKEND_DIR.parent / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Vegetable Kart API"
    environment: Literal["development", "test", "production"] = "development"
    api_v1_prefix: str = "/api/v1"
    secret_key: str = "dev-only-secret-change-me-vegetable-kart-0001"
    access_token_expire_minutes: int = 60 * 24 * 7
    database_url: str = f"sqlite:///{(BACKEND_DIR / 'vegetable_kart.db').as_posix()}"
    redis_url: str | None = None
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    cookie_secure: bool = False
    auto_seed: bool = True
    rate_limit_per_minute: int = 240

    admin_email: str = "admin@vegetablekart.in"
    admin_password: str = "Admin@12345"
    demo_customer_email: str = "demo@vegetablekart.in"
    demo_customer_password: str = "Demo@12345"
    demo_partner_email: str = "rider@vegetablekart.in"
    demo_partner_password: str = "Rider@12345"

    razorpay_key_id: str | None = None
    razorpay_key_secret: str | None = None
    razorpay_webhook_secret: str | None = None
    allow_mock_payments: bool = True

    free_delivery_threshold_paise: int = 19_900
    delivery_fee_paise: int = 1_900
    packaging_fee_paise: int = 500
    gst_rate_bps: int = 500

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def razorpay_enabled(self) -> bool:
        return bool(self.razorpay_key_id and self.razorpay_key_secret)

    @model_validator(mode="after")
    def _production_guards(self) -> "Settings":
        if self.environment == "production":
            if len(self.secret_key) < 32 or self.secret_key.startswith("dev-only"):
                raise ValueError("SECRET_KEY must be a strong 32+ character value in production")
            if not self.cookie_secure:
                raise ValueError("COOKIE_SECURE must be true in production")
            if self.allow_mock_payments and not self.razorpay_enabled:
                raise ValueError("Mock payments cannot be enabled in production without Razorpay")
            if "*" in self.cors_origin_list:
                raise ValueError("Wildcard CORS is not allowed in production")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
