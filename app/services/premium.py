"""Premium tarif: bepul chegaralar, ovoz/rasm hisobi va App Store obunasini tekshirish."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Protocol
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AiUsage, User

# App Store Connect’da shu identifikatorlar bilan obuna ochiladi.
PRODUCTS: dict[str, str] = {"premium_monthly": "month", "premium_yearly": "year"}


class ReceiptError(Exception):
    """Xarid cheki yaroqsiz yoki boshqa hisobga tegishli."""


def is_premium(user: User, now: datetime) -> bool:
    return user.plan != "free" and (user.plan_until is None or user.plan_until > now)


def month_key(now: datetime, tz: ZoneInfo) -> str:
    return f"{now.astimezone(tz):%Y-%m}"


async def ai_used(session: AsyncSession, user_id: int, month: str) -> int:
    count = await session.scalar(select(AiUsage.count).where(AiUsage.user_id == user_id, AiUsage.month == month))
    return count or 0


async def add_ai_use(session: AsyncSession, user_id: int, month: str) -> None:
    row = await session.scalar(select(AiUsage).where(AiUsage.user_id == user_id, AiUsage.month == month))
    if row is None:
        session.add(AiUsage(user_id=user_id, month=month, count=1))
    else:
        row.count += 1
    await session.commit()


@dataclass(frozen=True)
class AppleTransaction:
    product_id: str
    original_transaction_id: str
    expires_at: datetime | None
    revoked: bool = False


class ReceiptVerifier(Protocol):
    def verify_transaction(self, signed: str) -> AppleTransaction: ...

    def verify_notification(self, signed: str) -> AppleTransaction | None: ...


def _from_millis(value: Any) -> datetime | None:
    return datetime.fromtimestamp(int(value) / 1000, tz=UTC) if value else None


class AppStoreVerifier:
    """StoreKit 2 imzolangan tranzaksiyasini (JWS) Apple ildiz sertifikatlari bilan tekshiradi."""

    def __init__(self, cert_dir: str, bundle_id: str, app_apple_id: int | None, environment: str) -> None:
        from appstoreserverlibrary.models.Environment import Environment
        from appstoreserverlibrary.signed_data_verifier import SignedDataVerifier

        roots = [path.read_bytes() for path in sorted(Path(cert_dir).glob("*.cer"))]
        if not roots:
            raise ValueError(f"Apple ildiz sertifikatlari topilmadi: {cert_dir}")
        self._verifier = SignedDataVerifier(roots, True, Environment(environment), bundle_id, app_apple_id)

    def verify_transaction(self, signed: str) -> AppleTransaction:
        from appstoreserverlibrary.signed_data_verifier import VerificationException

        try:
            payload = self._verifier.verify_and_decode_signed_transaction(signed)
        except VerificationException as error:
            raise ReceiptError("Xarid cheki tekshiruvdan o‘tmadi") from error
        if not payload.productId or not payload.originalTransactionId:
            raise ReceiptError("Xarid chekida mahsulot yo‘q")
        return AppleTransaction(
            product_id=payload.productId,
            original_transaction_id=payload.originalTransactionId,
            expires_at=_from_millis(payload.expiresDate),
            revoked=payload.revocationDate is not None,
        )

    def verify_notification(self, signed: str) -> AppleTransaction | None:
        from appstoreserverlibrary.signed_data_verifier import VerificationException

        try:
            payload = self._verifier.verify_and_decode_notification(signed)
        except VerificationException as error:
            raise ReceiptError("App Store xabari tekshiruvdan o‘tmadi") from error
        info = payload.data.signedTransactionInfo if payload.data else None
        return self.verify_transaction(info) if info else None


async def apply_apple_transaction(session: AsyncSession, user: User, purchase: AppleTransaction, now: datetime) -> None:
    """Tekshirilgan xaridga ko‘ra tarifni yoqadi yoki (muddati o‘tgan/qaytarilgan bo‘lsa) bepulga qaytaradi."""
    if purchase.product_id not in PRODUCTS:
        raise ReceiptError("Noma’lum mahsulot")
    other = await session.scalar(
        select(User.id).where(User.apple_original_tx == purchase.original_transaction_id, User.id != user.id)
    )
    if other is not None:
        raise ReceiptError("Bu obuna boshqa hisobga biriktirilgan")
    active = not purchase.revoked and purchase.expires_at is not None and purchase.expires_at > now
    user.plan = PRODUCTS[purchase.product_id] if active else "free"
    user.plan_until = purchase.expires_at if active else None
    user.apple_original_tx = purchase.original_transaction_id
    await session.commit()
