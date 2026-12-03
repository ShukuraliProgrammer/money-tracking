"""API uchun umumiy narsalar: kontekst, xatolar va «kim so‘rayapti»ni aniqlash."""

from __future__ import annotations

from collections.abc import AsyncIterator, Callable
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal

from fastapi import Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.config import Settings
from app.models import User
from app.services import auth_service, premium
from app.services import group_service as gs
from app.services import transaction_service as ts
from app.services.auth_service import AppleIdentityVerifier
from app.services.notes import NoteAnalyzer
from app.services.parser import TransactionParser
from app.services.premium import ReceiptVerifier
from app.services.stt import SpeechToText


@dataclass
class ApiContext:
    settings: Settings
    session_factory: async_sessionmaker[AsyncSession]
    parser: TransactionParser
    note_analyzer: NoteAnalyzer
    clock: Callable[[], datetime]
    stt: SpeechToText | None = None
    apple_identity: AppleIdentityVerifier | None = None
    receipts: ReceiptVerifier | None = None


class ApiError(Exception):
    """Mijozga qaytariladigan xato: HTTP holati, mashina o‘qiydigan kod va o‘zbekcha matn."""

    def __init__(self, status: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


def premium_required(message: str) -> ApiError:
    return ApiError(402, "premium_required", message)


def get_ctx(request: Request) -> ApiContext:
    return request.app.state.ctx


async def get_session(ctx: ApiContext = Depends(get_ctx)) -> AsyncIterator[AsyncSession]:
    async with ctx.session_factory() as session:
        yield session


def bearer_token(request: Request) -> str | None:
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    return token.strip() if scheme.lower() == "bearer" and token.strip() else None


async def current_user(request: Request, session: AsyncSession = Depends(get_session)) -> User:
    token = bearer_token(request)
    user = await auth_service.user_for_token(session, token) if token else None
    if user is None:
        raise ApiError(401, "unauthorized", "Avval ilovaga kiring")
    return user


def money(value: Decimal | None) -> float | None:
    return float(value) if value is not None else None


async def plan_out(session: AsyncSession, user: User, ctx: ApiContext) -> dict:
    now = ctx.clock()
    settings = ctx.settings
    active = premium.is_premium(user, now)
    return {
        "plan": user.plan if active else "free",
        "premium": active,
        "until": user.plan_until.isoformat() if active and user.plan_until else None,
        "limits": {"ai_monthly": settings.free_ai_monthly, "groups": settings.free_groups, "cards": settings.free_cards},
        "usage": {
            "ai": await premium.ai_used(session, user.id, premium.month_key(now, user.tz)),
            "groups": await gs.owned_count(session, user.id),
            "cards": len(await ts.list_cards(session, user.id)),
        },
        "products": [{"id": product, "period": period} for product, period in premium.PRODUCTS.items()],
    }


async def user_out(session: AsyncSession, user: User, ctx: ApiContext) -> dict:
    return {
        "id": user.id,
        "name": user.first_name or "",
        "username": user.username,
        "telegram": user.telegram_user_id is not None,
        "apple": user.apple_sub is not None,
        "language": user.language,
        "timezone": user.timezone,
        "currency": user.preferred_currency,
        "notifications": user.notifications_enabled,
        **await plan_out(session, user, ctx),
    }
