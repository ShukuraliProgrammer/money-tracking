"""Ovozni matnga aylantirish (ilovadagi ovozli kiritish uchun)."""

from __future__ import annotations

import logging
from typing import Protocol

from app.config import Settings

logger = logging.getLogger(__name__)


class SttError(Exception):
    """Ovozni matnga aylantirib bo‘lmadi."""


class SpeechToText(Protocol):
    async def transcribe(self, data: bytes, file_name: str, media_type: str | None) -> str: ...


class OpenAISpeechToText:
    def __init__(self, api_key: str, model: str, language: str, timeout: float) -> None:
        from openai import AsyncOpenAI

        self._client = AsyncOpenAI(api_key=api_key, timeout=timeout, max_retries=1)
        self._model = model
        self._language = language

    async def transcribe(self, data: bytes, file_name: str, media_type: str | None) -> str:
        from openai import OpenAIError

        extra = {"language": self._language} if self._language else {}
        try:
            answer = await self._client.audio.transcriptions.create(
                model=self._model, file=(file_name, data, media_type or "audio/m4a"), **extra
            )
        except OpenAIError as error:
            # Xato matnida foydalanuvchi ovozi bo‘lmaydi, lekin ehtiyot uchun faqat turi yoziladi.
            logger.warning("Speech-to-text failed: %s", type(error).__name__)
            raise SttError("speech-to-text request failed") from error
        return (getattr(answer, "text", "") or "").strip()


def build_stt(settings: Settings) -> SpeechToText | None:
    """Ovozli kiritish faqat OPENAI_API_KEY berilganda ishlaydi."""
    if settings.openai_api_key is None:
        return None
    return OpenAISpeechToText(
        api_key=settings.openai_api_key.get_secret_value(),
        model=settings.stt_model,
        language=settings.stt_language,
        timeout=settings.llm_timeout_seconds,
    )
