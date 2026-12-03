"""Premium tarif holati va App Store obunasini tasdiqlash."""

from __future__ import annotations

import asyncio

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import ApiContext, ApiError, current_user, get_ctx, get_session, plan_out
from app.models import User
from app.services import premium
from app.services.premium import ReceiptError

router = APIRouter(prefix="/v1", tags=["premium"])


class PurchaseIn(BaseModel):
    signed_transaction: str = Field(min_length=20, max_length=20000)


class NotificationIn(BaseModel):
    signedPayload: str = Field(min_length=20, max_length=50000)


@router.get("/premium")
async def status(
    user: User = Depends(current_user), session: AsyncSession = Depends(get_session), ctx: ApiContext = Depends(get_ctx)
) -> dict:
    return await plan_out(session, user, ctx)


@router.post("/premium/apple")
async def confirm_purchase(
    body: PurchaseIn,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
    ctx: ApiContext = Depends(get_ctx),
) -> dict:
    """Ilova StoreKit bergan imzolangan tranzaksiyani yuboradi; tarif faqat server tekshirgandan keyin yoqiladi."""
    if ctx.receipts is None:
        raise ApiError(503, "store_unavailable", "Obunani tekshirish serverda sozlanmagan")
    try:
        purchase = await asyncio.to_thread(ctx.receipts.verify_transaction, body.signed_transaction)
        await premium.apply_apple_transaction(session, user, purchase, ctx.clock())
    except ReceiptError as error:
        raise ApiError(422, "invalid_purchase", str(error)) from None
    return await plan_out(session, user, ctx)


@router.post("/webhooks/apple")
async def apple_notification(
    body: NotificationIn, session: AsyncSession = Depends(get_session), ctx: ApiContext = Depends(get_ctx)
) -> dict:
    """App Store Server Notifications (V2): yangilanish, bekor qilish va pulni qaytarish xabarlari."""
    if ctx.receipts is None:
        raise ApiError(503, "store_unavailable", "Obunani tekshirish serverda sozlanmagan")
    try:
        purchase = await asyncio.to_thread(ctx.receipts.verify_notification, body.signedPayload)
    except ReceiptError:
        raise ApiError(400, "invalid_signature", "Imzo tekshiruvdan o‘tmadi") from None
    if purchase is not None:
        user = await session.scalar(select(User).where(User.apple_original_tx == purchase.original_transaction_id))
        if user is not None:
            await premium.apply_apple_transaction(session, user, purchase, ctx.clock())
    return {"ok": True}
