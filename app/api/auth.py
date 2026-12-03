"""Kirish yo‘llari: Apple, Telegram (bot orqali tasdiqlash) va lokal sinov hisobi."""

from __future__ import annotations

import asyncio

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import ApiContext, ApiError, bearer_token, get_ctx, get_session, user_out
from app.services import auth_service
from app.services import transaction_service as ts
from app.services.auth_service import AuthError

router = APIRouter(prefix="/v1/auth", tags=["auth"])

DEV_TELEGRAM_ID = -1  # haqiqiy Telegram ID hech qachon manfiy bo‘lmaydi


class AppleIn(BaseModel):
    identity_token: str = Field(min_length=20, max_length=5000)
    name: str | None = Field(default=None, max_length=128)
    device: str | None = Field(default=None, max_length=64)


class NonceIn(BaseModel):
    nonce: str = Field(min_length=8, max_length=32)
    device: str | None = Field(default=None, max_length=64)


class DevIn(BaseModel):
    name: str = Field(default="Sinov", max_length=64)


async def _signed_in(session: AsyncSession, ctx: ApiContext, user, device: str | None) -> dict:
    token = await auth_service.create_session(session, user.id, device)
    return {"token": token, "user": await user_out(session, user, ctx)}


@router.post("/apple")
async def apple(body: AppleIn, session: AsyncSession = Depends(get_session), ctx: ApiContext = Depends(get_ctx)) -> dict:
    if ctx.apple_identity is None:
        raise ApiError(503, "apple_unavailable", "Apple orqali kirish serverda sozlanmagan")
    try:
        # Kalitlarni Apple’dan olish tarmoq so‘rovi bo‘lgani uchun alohida oqimda bajariladi.
        identity = await asyncio.to_thread(ctx.apple_identity.verify, body.identity_token)
    except AuthError:
        raise ApiError(401, "invalid_token", "Apple orqali kirib bo‘lmadi. Qayta urinib ko‘ring.") from None
    user = await auth_service.get_or_create_apple_user(
        session, identity, body.name, ctx.settings.default_timezone, ctx.settings.default_currency
    )
    return await _signed_in(session, ctx, user, body.device)


@router.post("/telegram/start")
async def telegram_start(session: AsyncSession = Depends(get_session), ctx: ApiContext = Depends(get_ctx)) -> dict:
    request = await auth_service.start_login(session, ctx.clock())
    return {
        "nonce": request.nonce,
        "code": request.code,
        "url": f"https://t.me/{ctx.settings.bot_username}?start=login_{request.nonce}",
        "expires_in": int(auth_service.LOGIN_TTL.total_seconds()),
    }


@router.post("/telegram/poll")
async def telegram_poll(
    body: NonceIn, session: AsyncSession = Depends(get_session), ctx: ApiContext = Depends(get_ctx)
) -> dict:
    status, user = await auth_service.poll_login(session, body.nonce, ctx.clock())
    if status == "ok" and user is not None:
        return {"status": "ok", **await _signed_in(session, ctx, user, body.device)}
    return {"status": status}


@router.post("/dev")
async def dev(body: DevIn, session: AsyncSession = Depends(get_session), ctx: ApiContext = Depends(get_ctx)) -> dict:
    if not ctx.settings.api_dev_login:
        raise ApiError(404, "not_found", "Topilmadi")
    user = await ts.get_or_create_user(
        session,
        telegram_user_id=DEV_TELEGRAM_ID,
        first_name=body.name,
        timezone=ctx.settings.default_timezone,
        currency=ctx.settings.default_currency,
    )
    return await _signed_in(session, ctx, user, "dev")


@router.post("/logout")
async def logout(request: Request, session: AsyncSession = Depends(get_session)) -> dict:
    token = bearer_token(request)
    if token:
        await auth_service.revoke_session(session, token)
    return {"ok": True}
