"""Mobil ilova API’si — ishga tushirish: ``python -m app.api.main``."""

from __future__ import annotations

import logging
from datetime import UTC, datetime
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api import auth, finance, groups
from app.api import premium as premium_routes
from app.api.deps import ApiContext, ApiError
from app.config import Settings, get_settings
from app.database import create_engine, create_session_factory
from app.services.auth_service import AppleIdentityVerifier
from app.services.llm import build_llm_service
from app.services.notes import NoteAnalyzer
from app.services.parser import TransactionParser
from app.services.premium import AppStoreVerifier, ReceiptVerifier
from app.services.stt import build_stt
from app.services.transaction_service import ServiceError
from app.utils.crypto import get_cipher
from app.utils.logging import setup_logging

logger = logging.getLogger(__name__)


def _error(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse({"error": {"code": code, "message": message}}, status_code=status)


def create_app(ctx: ApiContext) -> FastAPI:
    dev = ctx.settings.api_dev_login
    app = FastAPI(
        title="Karta nazoratchi API",
        docs_url="/docs" if dev else None,
        redoc_url=None,
        openapi_url="/openapi.json" if dev else None,
    )
    app.state.ctx = ctx

    origins = [item.strip() for item in ctx.settings.api_cors_origins.split(",") if item.strip()]
    if origins:
        app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["*"], allow_headers=["*"])

    @app.exception_handler(ApiError)
    async def _api_error(_: Request, error: ApiError) -> JSONResponse:
        return _error(error.status, error.code, error.message)

    @app.exception_handler(ServiceError)
    async def _service_error(_: Request, error: ServiceError) -> JSONResponse:
        return _error(422, "invalid", str(error))

    @app.exception_handler(RequestValidationError)
    async def _validation_error(_: Request, __: RequestValidationError) -> JSONResponse:
        # Tafsilotlar qaytarilmaydi: unda foydalanuvchi yuborgan matn bo‘lishi mumkin.
        return _error(422, "invalid", "Ma’lumot noto‘g‘ri to‘ldirilgan")

    @app.get("/health")
    async def health() -> dict:
        return {"ok": True}

    for module in (auth, finance, groups, premium_routes):
        app.include_router(module.router)
    return app


def _build_receipts(settings: Settings, bundle_ids: list[str]) -> ReceiptVerifier | None:
    if not bundle_ids or not any(Path(settings.apple_root_cert_dir).glob("*.cer")):
        return None
    try:
        return AppStoreVerifier(
            settings.apple_root_cert_dir, bundle_ids[0], settings.apple_app_id, settings.apple_environment
        )
    except Exception as error:  # noqa: BLE001 - obuna tekshiruvi ishlamasa ham API qolgan qismi ishlashi kerak
        logger.warning("App Store verifier is off: %s", type(error).__name__)
        return None


def build_context(settings: Settings) -> ApiContext:
    engine = create_engine(settings.database_url, hide_parameters=True)
    llm = build_llm_service(settings)
    bundle_ids = [item.strip() for item in settings.apple_bundle_ids.split(",") if item.strip()]
    return ApiContext(
        settings=settings,
        session_factory=create_session_factory(engine),
        parser=TransactionParser(llm),
        note_analyzer=NoteAnalyzer(llm if settings.llm_note_analysis else None),
        clock=lambda: datetime.now(UTC),
        stt=build_stt(settings),
        apple_identity=AppleIdentityVerifier(bundle_ids) if bundle_ids else None,
        receipts=_build_receipts(settings, bundle_ids),
    )


def main() -> None:
    import uvicorn

    settings = get_settings()
    setup_logging(settings.log_level)
    get_cipher()  # kalit noto‘g‘ri bo‘lsa, API ishga tushmasdan oldin aniq xato beradi
    ctx = build_context(settings)
    logger.info(
        "API: LLM=%s, ovoz=%s, Apple kirish=%s, obuna tekshiruvi=%s",
        settings.llm_provider,
        "bor" if ctx.stt else "yo‘q",
        "bor" if ctx.apple_identity else "yo‘q",
        "bor" if ctx.receipts else "yo‘q",
    )
    # Kirish jurnali o‘chirilgan: so‘rov manzillarida qidiruv matni kabi shaxsiy ma’lumot bo‘lishi mumkin.
    uvicorn.run(create_app(ctx), host="0.0.0.0", port=8000, access_log=False, proxy_headers=True)  # noqa: S104


if __name__ == "__main__":
    main()
