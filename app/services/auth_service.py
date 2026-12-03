"""Ilovaga kirish: sessiya tokenlari, «Apple bilan kirish» va Telegram orqali tasdiqlash."""

from __future__ import annotations

import hashlib
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta

import jwt
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AppSession, LoginRequest, User
from app.services import transaction_service as ts

LOGIN_TTL = timedelta(minutes=10)
APPLE_ISSUER = "https://appleid.apple.com"
APPLE_KEYS_URL = "https://appleid.apple.com/auth/keys"


class AuthError(Exception):
    """Kirish ma’lumoti yaroqsiz."""


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


async def create_session(session: AsyncSession, user_id: int, device: str | None = None) -> str:
    """Yangi sessiya ochadi va tokenni qaytaradi. Bazaga faqat tokenning izi yoziladi."""
    token = secrets.token_urlsafe(32)
    session.add(AppSession(user_id=user_id, token_hash=hash_token(token), device=(device or "").strip()[:64] or None))
    await session.commit()
    return token


async def user_for_token(session: AsyncSession, token: str) -> User | None:
    return await session.scalar(
        select(User).join(AppSession, AppSession.user_id == User.id).where(AppSession.token_hash == hash_token(token))
    )


async def revoke_session(session: AsyncSession, token: str) -> None:
    await session.execute(delete(AppSession).where(AppSession.token_hash == hash_token(token)))
    await session.commit()


# --------------------------------------------------------------------------- #
# Apple
# --------------------------------------------------------------------------- #


@dataclass(frozen=True)
class AppleIdentity:
    sub: str
    email: str | None = None


class AppleIdentityVerifier:
    """Ilova yuborgan Apple identityToken (JWT) imzosini Apple’ning ochiq kalitlari bilan tekshiradi."""

    def __init__(self, audiences: list[str], keys_url: str = APPLE_KEYS_URL) -> None:
        self._audiences = audiences
        self._keys = jwt.PyJWKClient(keys_url, cache_keys=True, lifespan=3600)

    def _signing_key(self, token: str) -> object:
        return self._keys.get_signing_key_from_jwt(token).key

    def verify(self, token: str) -> AppleIdentity:
        try:
            claims = jwt.decode(
                token,
                self._signing_key(token),  # type: ignore[arg-type]
                algorithms=["RS256"],
                audience=self._audiences,
                issuer=APPLE_ISSUER,
            )
        except jwt.PyJWTError as error:
            raise AuthError("Apple tokeni yaroqsiz") from error
        sub = claims.get("sub")
        if not sub:
            raise AuthError("Apple tokenida foydalanuvchi yo‘q")
        return AppleIdentity(sub=str(sub), email=claims.get("email"))


async def get_or_create_apple_user(
    session: AsyncSession, identity: AppleIdentity, name: str | None, timezone: str, currency: str
) -> User:
    user = await session.scalar(select(User).where(User.apple_sub == identity.sub))
    if user is not None:
        return user
    clean = " ".join((name or "").split())[:128] or None
    return await ts.create_user(session, apple_sub=identity.sub, first_name=clean, timezone=timezone, currency=currency)


# --------------------------------------------------------------------------- #
# Telegram orqali kirish
# --------------------------------------------------------------------------- #


async def start_login(session: AsyncSession, now: datetime) -> LoginRequest:
    await session.execute(delete(LoginRequest).where(LoginRequest.expires_at < now))
    request = LoginRequest(
        nonce=secrets.token_urlsafe(16), code=f"{secrets.randbelow(10000):04d}", expires_at=now + LOGIN_TTL
    )
    session.add(request)
    await session.commit()
    return request


async def find_pending_login(session: AsyncSession, nonce: str, now: datetime) -> LoginRequest | None:
    request = await session.scalar(select(LoginRequest).where(LoginRequest.nonce == nonce))
    if request is None or request.status != "pending" or request.expires_at <= now:
        return None
    return request


async def answer_login(session: AsyncSession, nonce: str, user_id: int, approve: bool, now: datetime) -> bool:
    """Bot tomoni: foydalanuvchi kirishni tasdiqladi yoki rad etdi. So‘rov eskirgan bo‘lsa ``False``."""
    request = await find_pending_login(session, nonce, now)
    if request is None:
        return False
    request.status = "confirmed" if approve else "rejected"
    request.user_id = user_id if approve else None
    await session.commit()
    return True


async def poll_login(session: AsyncSession, nonce: str, now: datetime) -> tuple[str, User | None]:
    """Ilova tomoni. Holat: pending | rejected | expired | ok (bir marta ishlatiladi)."""
    request = await session.scalar(select(LoginRequest).where(LoginRequest.nonce == nonce))
    if request is None or request.expires_at <= now or request.status == "used":
        return "expired", None
    if request.status == "rejected":
        return "rejected", None
    if request.status == "confirmed" and request.user_id is not None:
        user = await session.get(User, request.user_id)
        request.status = "used"
        await session.commit()
        return ("ok", user) if user is not None else ("expired", None)
    return "pending", None
