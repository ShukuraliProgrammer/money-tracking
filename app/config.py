"""Konfiguratsiya faqat muhit o‘zgaruvchilari / .env faylidan o‘qiladi."""

from __future__ import annotations

from functools import lru_cache
from typing import Literal

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    bot_token: SecretStr
    encryption_key: SecretStr
    # Docker compose bu qiymatni o‘zi beradi; lokal ishga tushirishda .env’da yoziladi.
    database_url: str = "postgresql+asyncpg://moneytrack@localhost:5432/moneytrack"
    redis_url: str | None = None

    llm_provider: Literal["anthropic", "openai", "none"] = "none"
    anthropic_api_key: SecretStr | None = None
    anthropic_model: str = "claude-opus-5-5"
    anthropic_effort: Literal["low", "medium", "high", "xhigh", "max"] = "low"
    openai_api_key: SecretStr | None = None
    openai_model: str = "gpt-5-mini"
    llm_timeout_seconds: float = 30.0
    llm_max_attempts: int = 3
    llm_note_analysis: bool = True

    # --- Mobil ilova API’si ---
    bot_username: str = "cards_track_bot"
    # Faqat lokal sinov uchun: parolsiz sinov hisobi bilan kirishga ruxsat beradi. Serverda yoqmang.
    api_dev_login: bool = False
    # Brauzerdan sinash uchun ruxsat etilgan manzillar (vergul bilan). Bo‘sh bo‘lsa, CORS yopiq.
    api_cors_origins: str = ""
    # «Apple bilan kirish» tokeni shu ilova identifikatorlari uchun berilgan bo‘lishi kerak (vergul bilan).
    apple_bundle_ids: str = ""
    apple_app_id: int | None = None
    apple_environment: Literal["Sandbox", "Production"] = "Sandbox"
    # Apple ildiz sertifikatlari (*.cer) turadigan papka: obuna cheklari shular bilan tekshiriladi.
    apple_root_cert_dir: str = "certs/apple"
    # Ovozni matnga aylantirish (OPENAI_API_KEY kerak). Til bo‘sh bo‘lsa, model o‘zi aniqlaydi.
    stt_model: str = "gpt-4o-mini-transcribe"
    stt_language: str = "uz"
    # Bepul tarif chegaralari
    free_ai_monthly: int = 10
    free_groups: int = 3
    free_cards: int = 3

    default_timezone: str = "Asia/Tashkent"
    default_currency: str = "UZS"
    log_level: str = "INFO"


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
