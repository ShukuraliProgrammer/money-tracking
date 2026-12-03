"""Profil, kartalar, amallar, matn/rasm/ovozni o‘qish va statistika."""

from __future__ import annotations

import asyncio
import csv
import io
from collections import defaultdict
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Query, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import ApiContext, ApiError, current_user, get_ctx, get_session, money, premium_required, user_out
from app.models import Card, Category, Transaction, User
from app.schemas import CardNetwork, NoteAnalysis, ParsedTransaction, Source
from app.services import group_service as gs
from app.services import premium
from app.services import report_service as rs
from app.services import transaction_service as ts
from app.services.llm import ImageInput, LLMError
from app.services.stt import SttError
from app.utils.dates import period_range
from app.utils.images import guess_image_type, to_supported_image
from app.utils.validators import contains_full_card_number, contains_secret_code, mask_card_numbers, normalize_text

router = APIRouter(prefix="/v1", tags=["finance"])

MAX_IMAGE_BYTES = 8 * 1024 * 1024
MAX_AUDIO_BYTES = 6 * 1024 * 1024
MAX_SEARCH_ROWS = 3000
SECRET_MESSAGE = "Matnda maxfiy kod bo‘lishi mumkin. Ilova PIN, CVV yoki SMS kodni qabul qilmaydi: bunday matnni yubormang."
CARD_NUMBER_MESSAGE = "To‘liq karta raqamini yozmang: faqat oxirgi 4 raqam kifoya."
TxType = Literal["income", "expense"]


# --------------------------------------------------------------------------- #
# Ko‘rinishlar
# --------------------------------------------------------------------------- #


def card_out(card: Card) -> dict:
    return {
        "id": card.id,
        "name": card.name,
        "last4": card.card_last4,
        "network": card.card_network,
        "bank": card.bank_name,
        "currency": card.currency,
        "active": card.is_active,
    }


def category_out(category: Category | None) -> dict | None:
    return {"id": category.id, "name": category.name, "emoji": category.emoji} if category else None


def tx_out(transaction: Transaction, split_group: str | None = None) -> dict:
    return {
        "id": transaction.id,
        "type": transaction.transaction_type,
        "amount": money(transaction.amount),
        "currency": transaction.currency,
        "merchant": transaction.merchant,
        "note": transaction.user_note,
        "category": category_out(transaction.category),
        "card": card_out(transaction.card) if transaction.card else None,
        "occurred_at": transaction.occurred_at.isoformat(),
        "source": transaction.source,
        "split_group": split_group,
    }


def safe_text(value: str | None) -> str | None:
    """Foydalanuvchi yozgan matn: maxfiy kod yoki to‘liq karta raqami bo‘lsa qabul qilinmaydi."""
    value = " ".join((value or "").split())
    if not value:
        return None
    if contains_secret_code(value):
        raise ApiError(422, "secret_code", SECRET_MESSAGE)
    if contains_full_card_number(value):
        raise ApiError(422, "card_number", CARD_NUMBER_MESSAGE)
    return value


# --------------------------------------------------------------------------- #
# Profil
# --------------------------------------------------------------------------- #


class MeIn(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=64)
    language: Literal["uz", "ru", "en"] | None = None
    notifications: bool | None = None
    timezone: str | None = Field(default=None, max_length=64)


@router.get("/me")
async def me(
    user: User = Depends(current_user), session: AsyncSession = Depends(get_session), ctx: ApiContext = Depends(get_ctx)
) -> dict:
    return await user_out(session, user, ctx)


@router.patch("/me")
async def update_me(
    body: MeIn,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
    ctx: ApiContext = Depends(get_ctx),
) -> dict:
    if body.name is not None:
        user.first_name = safe_text(body.name)
    if body.language is not None:
        user.language = body.language
    await ts.update_user(session, user, timezone=body.timezone, notifications_enabled=body.notifications)
    return await user_out(session, user, ctx)


@router.delete("/me")
async def delete_me(user: User = Depends(current_user), session: AsyncSession = Depends(get_session)) -> dict:
    """Hisob va unga tegishli hamma ma’lumot butunlay o‘chadi (App Store talabi ham shu)."""
    await ts.delete_user_data(session, user.id)
    return {"ok": True}


# --------------------------------------------------------------------------- #
# Kartalar va turlar
# --------------------------------------------------------------------------- #


class CardIn(BaseModel):
    last4: str = Field(min_length=4, max_length=4)
    network: CardNetwork = "Unknown"
    name: str | None = Field(default=None, max_length=64)
    bank: str | None = Field(default=None, max_length=64)


@router.get("/cards")
async def cards(user: User = Depends(current_user), session: AsyncSession = Depends(get_session)) -> dict:
    return {"cards": [card_out(card) for card in await ts.list_cards(session, user.id)]}


@router.post("/cards")
async def add_card(
    body: CardIn,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
    ctx: ApiContext = Depends(get_ctx),
) -> dict:
    limit = ctx.settings.free_cards
    if not premium.is_premium(user, ctx.clock()) and len(await ts.list_cards(session, user.id)) >= limit:
        raise premium_required(f"Bepul tarifda {limit} ta karta qo‘shish mumkin. Premiumda kartalar cheksiz.")
    name = safe_text(body.name) or (f"{body.network} {body.last4}" if body.network != "Unknown" else f"Karta {body.last4}")
    try:
        card = await ts.add_card(session, user.id, name, body.last4, body.network, bank_name=safe_text(body.bank))
    except ts.DuplicateError as error:
        raise ApiError(409, "duplicate", str(error)) from None
    return card_out(card)


@router.delete("/cards/{card_id}")
async def delete_card(card_id: int, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)) -> dict:
    if not await ts.delete_card(session, user.id, card_id):
        raise ApiError(404, "not_found", "Karta topilmadi")
    return {"ok": True}


@router.get("/categories")
async def categories(user: User = Depends(current_user), session: AsyncSession = Depends(get_session)) -> dict:
    return {"categories": [category_out(item) for item in await ts.list_categories(session, user.id)]}


# --------------------------------------------------------------------------- #
# Amallar
# --------------------------------------------------------------------------- #


class TxIn(BaseModel):
    type: TxType
    amount: Decimal = Field(gt=0, max_digits=18, decimal_places=2)
    merchant: str | None = Field(default=None, max_length=128)
    note: str | None = Field(default=None, max_length=500)
    category_id: int | None = None
    card_id: int | None = None
    occurred_at: datetime | None = None
    source: Source = "manual"
    raw_text: str | None = Field(default=None, max_length=4000)
    # Xuddi shunday amal bor bo‘lsa ham saqlash
    force: bool = False


class TxPatch(BaseModel):
    note: str | None = Field(default=None, max_length=500)
    category_id: int | None = None
    clear_category: bool = False


@router.get("/transactions")
async def transactions(
    type: TxType | None = None,
    card_id: int | None = None,
    category_id: int | None = None,
    pending: bool = False,
    q: str | None = Query(default=None, max_length=64),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> dict:
    query = select(Transaction).where(Transaction.user_id == user.id)
    if type is not None:
        query = query.where(Transaction.transaction_type == type)
    if card_id is not None:
        query = query.where(Transaction.card_id == card_id)
    if category_id is not None:
        query = query.where(Transaction.category_id == category_id)
    if pending:
        query = query.where(Transaction.user_note.is_(None))
    ordered = query.order_by(Transaction.occurred_at.desc(), Transaction.id.desc())
    needle = normalize_text(q.strip()) if q and q.strip() else ""
    if needle:
        # Izohlar shifrlangan holda saqlanadi, shuning uchun qidiruv bazada emas, shu yerda bajariladi.
        found = [
            item
            for item in await session.scalars(ordered.limit(MAX_SEARCH_ROWS))
            if needle in normalize_text(" ".join(filter(None, (item.merchant, item.user_note, item.category and item.category.name))))
        ]
        total, rows = len(found), found[offset : offset + limit]
    else:
        total = await session.scalar(select(func.count()).select_from(query.subquery())) or 0
        rows = list(await session.scalars(ordered.limit(limit).offset(offset)))
    splits = await gs.split_names(session, [item.id for item in rows])
    return {"items": [tx_out(item, splits.get(item.id)) for item in rows], "total": total}


MAX_EXPORT_ROWS = 20000


def _csv_cell(value: object) -> str:
    """Jadval dasturi formulaga aylantirib yubormasligi uchun xavfli boshlanishlar zararsizlantiriladi."""
    text = "" if value is None else str(value)
    return "'" + text if text[:1] in ("=", "+", "-", "@") else text


@router.get("/export")
async def export(
    user: User = Depends(current_user), session: AsyncSession = Depends(get_session), ctx: ApiContext = Depends(get_ctx)
) -> dict:
    """Hamma amallar CSV ko‘rinishida (Premium)."""
    if not premium.is_premium(user, ctx.clock()):
        raise premium_required("Hisobotni yuklab olish Premium tarifda ishlaydi.")
    rows = await session.scalars(
        select(Transaction)
        .where(Transaction.user_id == user.id)
        .order_by(Transaction.occurred_at.desc(), Transaction.id.desc())
        .limit(MAX_EXPORT_ROWS)
    )
    tz = ZoneInfo(user.timezone)
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["Sana", "Vaqt", "Tur", "Summa", "Valyuta", "Joy", "Toifa", "Karta", "Izoh"])
    for item in rows:
        local = item.occurred_at.astimezone(tz)
        writer.writerow(
            [
                local.strftime("%Y-%m-%d"),
                local.strftime("%H:%M"),
                "Kirim" if item.transaction_type == "income" else "Chiqim",
                f"{item.amount:.2f}",
                item.currency,
                _csv_cell(item.merchant),
                _csv_cell(item.category and item.category.name),
                f"{item.card.network} *{item.card.last4}" if item.card else "",
                _csv_cell(item.user_note),
            ]
        )
    return {"filename": f"karta-nazoratchi-{ctx.clock().astimezone(tz):%Y-%m-%d}.csv", "csv": out.getvalue()}


@router.post("/transactions")
async def create_transaction(
    body: TxIn,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
    ctx: ApiContext = Depends(get_ctx),
) -> dict:
    now = ctx.clock()
    occurred = body.occurred_at or now
    if occurred.tzinfo is None:
        occurred = occurred.replace(tzinfo=user.tz)
    note, merchant = safe_text(body.note), safe_text(body.merchant)
    raw = body.raw_text or ""
    if raw and contains_secret_code(raw):
        raise ApiError(422, "secret_code", SECRET_MESSAGE)
    parsed = ParsedTransaction(
        transaction_type=body.type,
        amount=body.amount,
        currency=user.preferred_currency,
        merchant=merchant,
        occurred_at=occurred,
        source=body.source,
        raw_text=mask_card_numbers(raw)[0] if raw else "",
        confidence=1.0,
    )
    if not body.force and body.source != "manual":
        duplicate = await ts.find_duplicate(session, user.id, parsed)
        if duplicate is not None:
            raise ApiError(409, "duplicate", "Bu amal avval saqlangan")
    analysis = NoteAnalysis()
    if note:
        names = [item.name for item in await ts.list_categories(session, user.id)]
        analysis = await ctx.note_analyzer.analyze(note, merchant, body.type, names)
    transaction = await ts.create_transaction(session, user, parsed, note, body.category_id, body.card_id, analysis)
    return tx_out(transaction)


async def _own_transaction(session: AsyncSession, user_id: int, transaction_id: int) -> Transaction:
    transaction = await session.scalar(
        select(Transaction).where(Transaction.id == transaction_id, Transaction.user_id == user_id)
    )
    if transaction is None:
        raise ApiError(404, "not_found", "Amal topilmadi")
    return transaction


@router.patch("/transactions/{transaction_id}")
async def update_transaction(
    transaction_id: int,
    body: TxPatch,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> dict:
    transaction = await _own_transaction(session, user.id, transaction_id)
    if "note" in body.model_fields_set:
        transaction.user_note = safe_text(body.note)
    if body.clear_category:
        transaction.category = None
    elif body.category_id is not None:
        category = await ts.get_category(session, user.id, body.category_id)
        if category is None:
            raise ApiError(422, "invalid", "Tur topilmadi")
        transaction.category = category
    await session.commit()
    splits = await gs.split_names(session, [transaction.id])
    return tx_out(transaction, splits.get(transaction.id))


@router.delete("/transactions/{transaction_id}")
async def delete_transaction(
    transaction_id: int, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)
) -> dict:
    if not await ts.delete_transaction(session, user.id, transaction_id):
        raise ApiError(404, "not_found", "Amal topilmadi")
    return {"ok": True}


# --------------------------------------------------------------------------- #
# Matn, rasm va ovozni o‘qish (natija — qoralama; foydalanuvchi tekshirib saqlaydi)
# --------------------------------------------------------------------------- #


class TextIn(BaseModel):
    text: str = Field(min_length=1, max_length=2000)


async def draft_out(
    session: AsyncSession, user: User, parsed: ParsedTransaction, now: datetime, note: str | None = None
) -> dict:
    active = await ts.list_cards(session, user.id, only_active=True)
    if parsed.transaction_type is None and parsed.transfer is not None:
        # O‘tkazma cheki: qabul qiluvchi karta foydalanuvchiniki bo‘lsa kirim, aks holda chiqim.
        mine = {card.card_last4 for card in active}
        incoming = parsed.transfer.receiver_last4 in mine and parsed.transfer.sender_last4 not in mine
        parsed.apply_direction("income" if incoming else "expense")
    card = await ts.find_card_by_last4(session, user.id, parsed.card_last4) if parsed.card_last4 else None
    if card is None and not parsed.card_last4 and len(active) == 1:
        card = active[0]
    category = await ts.suggest_category(session, user.id, parsed.merchant, parsed.category_guess)
    duplicate = await ts.find_duplicate(session, user.id, parsed)
    return {
        "type": parsed.transaction_type or "expense",
        "amount": money(parsed.amount),
        "currency": parsed.currency,
        "merchant": parsed.merchant,
        "card_id": card.id if card else None,
        "card_last4": parsed.card_last4,
        "card_network": parsed.card_network,
        "category_id": category.id if category else None,
        "occurred_at": (parsed.occurred_at or now).isoformat(),
        "note": note,
        "source": parsed.source,
        "raw_text": parsed.raw_text,
        "confidence": parsed.confidence,
        "missing": [name for name in parsed.missing_fields if name in ("amount", "transaction_type")],
        "duplicate_id": duplicate.id if duplicate else None,
    }


async def _draft_from_text(ctx: ApiContext, session: AsyncSession, user: User, text: str) -> dict:
    if contains_secret_code(text):
        raise ApiError(422, "secret_code", SECRET_MESSAGE)
    now = ctx.clock()
    names = [item.name for item in await ts.list_categories(session, user.id)]
    parsed = await ctx.parser.parse(text, user.tz, now, categories=names)
    # Erkin yozilgan gap izoh sifatida ham saqlanadi; bank xabari esa faqat asl matn sifatida.
    note = " ".join(parsed.raw_text.split())[:500] if parsed.source == "manual" else None
    return await draft_out(session, user, parsed, now, note)


async def _require_ai_quota(ctx: ApiContext, session: AsyncSession, user: User) -> str:
    """Bepul tarifdagi oylik ovoz/rasm chegarasini tekshiradi; hisob yuritiladigan oy kalitini qaytaradi."""
    now = ctx.clock()
    month = premium.month_key(now, user.tz)
    limit = ctx.settings.free_ai_monthly
    if not premium.is_premium(user, now) and await premium.ai_used(session, user.id, month) >= limit:
        raise premium_required(f"Bu oygi {limit} ta bepul ovozli va rasmli kiritish tugadi. Premiumda cheksiz.")
    return month


async def _read_upload(file: UploadFile, limit: int) -> bytes:
    data = await file.read(limit + 1)
    if not data:
        raise ApiError(422, "invalid", "Fayl bo‘sh")
    if len(data) > limit:
        raise ApiError(413, "too_large", f"Fayl juda katta: {limit // (1024 * 1024)} MB dan oshmasin")
    return data


@router.post("/parse/text")
async def parse_text(
    body: TextIn,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
    ctx: ApiContext = Depends(get_ctx),
) -> dict:
    return await _draft_from_text(ctx, session, user, body.text)


@router.post("/parse/image")
async def parse_image(
    file: UploadFile,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
    ctx: ApiContext = Depends(get_ctx),
) -> dict:
    if not ctx.parser.supports_screenshots:
        raise ApiError(503, "ai_unavailable", "Rasmni o‘qish xizmati hozircha sozlanmagan")
    month = await _require_ai_quota(ctx, session, user)
    data = await _read_upload(file, MAX_IMAGE_BYTES)
    converted = await asyncio.to_thread(to_supported_image, data, guess_image_type(file.content_type, file.filename))
    if converted is None:
        raise ApiError(422, "bad_image", "Bu rasmni ochib bo‘lmadi. Boshqa rasm tanlang.")
    now = ctx.clock()
    names = [item.name for item in await ts.list_categories(session, user.id)]
    try:
        parsed = await ctx.parser.parse_screenshot(ImageInput(*converted), user.tz, now, names)
    except LLMError:
        raise ApiError(502, "ai_failed", "Rasmni o‘qib bo‘lmadi. Birozdan keyin qayta urinib ko‘ring.") from None
    if contains_secret_code(parsed.raw_text):
        raise ApiError(422, "secret_code", SECRET_MESSAGE)
    if parsed.amount is None and parsed.transaction_type is None and parsed.card_last4 is None:
        raise ApiError(422, "no_transaction", "Rasmda to‘lov ma’lumoti topilmadi")
    await premium.add_ai_use(session, user.id, month)
    return await draft_out(session, user, parsed, now)


@router.post("/parse/voice")
async def parse_voice(
    file: UploadFile,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
    ctx: ApiContext = Depends(get_ctx),
) -> dict:
    if ctx.stt is None:
        raise ApiError(503, "ai_unavailable", "Ovozni o‘qish xizmati hozircha sozlanmagan")
    month = await _require_ai_quota(ctx, session, user)
    data = await _read_upload(file, MAX_AUDIO_BYTES)
    try:
        text = await ctx.stt.transcribe(data, file.filename or "voice.m4a", file.content_type)
    except SttError:
        raise ApiError(502, "ai_failed", "Ovozni o‘qib bo‘lmadi. Birozdan keyin qayta urinib ko‘ring.") from None
    if not text.strip():
        raise ApiError(422, "no_speech", "Ovozda so‘z topilmadi. Yaqinroqdan, aniqroq ayting.")
    draft = await _draft_from_text(ctx, session, user, text[:2000])
    await premium.add_ai_use(session, user.id, month)
    return {**draft, "source": "voice", "transcript": text[:2000]}


# --------------------------------------------------------------------------- #
# Statistika va bosh sahifa
# --------------------------------------------------------------------------- #


def _total(rows: list[Transaction], kind: str) -> Decimal:
    return sum((item.amount for item in rows if item.transaction_type == kind), Decimal(0))


@router.get("/stats")
async def stats(
    period: str = Query(default="30", max_length=10),
    type: TxType = "expense",
    card_id: int | None = None,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
    ctx: ApiContext = Depends(get_ctx),
) -> dict:
    now, tz = ctx.clock(), user.tz
    try:
        span = period_range(period, tz, now)
    except ValueError:
        raise ApiError(422, "invalid", "Davr noto‘g‘ri") from None
    rows = await rs.fetch_transactions(session, user.id, rs.ReportFilter(start=span.start, end=span.end, card_id=card_id))
    rows = [item for item in rows if item.currency == user.preferred_currency]
    chosen = [item for item in rows if item.transaction_type == type]
    total = _total(rows, type)

    by_day: dict = defaultdict(Decimal)
    by_category: dict = {}
    by_merchant: dict = {}
    for item in chosen:
        by_day[item.occurred_at.astimezone(tz).date()] += item.amount
        key = item.category.id if item.category else 0
        slot = by_category.setdefault(key, {"category": category_out(item.category), "amount": Decimal(0), "count": 0})
        slot["amount"] += item.amount
        slot["count"] += 1
        place = by_merchant.setdefault(item.merchant or "Noma’lum", {"amount": Decimal(0), "count": 0})
        place["amount"] += item.amount
        place["count"] += 1

    today = now.astimezone(tz).date()
    last = min((span.end.astimezone(tz) - timedelta(days=1)).date(), today)
    first = span.start.astimezone(tz).date() if span.start else (min(by_day) if by_day else today)
    first = max(first, last - timedelta(days=365))
    days = []
    day = first
    while day <= last:
        days.append({"date": day.isoformat(), "amount": money(by_day.get(day, Decimal(0)))})
        day += timedelta(days=1)
    peak = max(days, key=lambda item: item["amount"]) if days and total > 0 else None

    def share(amount: Decimal) -> float:
        return round(float(amount / total * 100), 1) if total > 0 else 0.0

    return {
        "period": {"code": period, "label": span.label},
        "type": type,
        "income": money(_total(rows, "income")),
        "expense": money(_total(rows, "expense")),
        "total": money(total),
        "count": len(chosen),
        "average_per_day": money((total / len(days)).quantize(Decimal("0.01"))) if days else 0.0,
        "peak_day": peak,
        "days": days,
        "by_category": [
            {**slot, "amount": money(slot["amount"]), "share": share(slot["amount"])}
            for slot in sorted(by_category.values(), key=lambda item: item["amount"], reverse=True)
        ],
        "by_merchant": [
            {"name": name, "amount": money(slot["amount"]), "count": slot["count"], "share": share(slot["amount"])}
            for name, slot in sorted(by_merchant.items(), key=lambda item: item[1]["amount"], reverse=True)[:10]
        ],
    }


@router.get("/summary")
async def summary(
    user: User = Depends(current_user), session: AsyncSession = Depends(get_session), ctx: ApiContext = Depends(get_ctx)
) -> dict:
    """Bosh sahifa uchun: shu oy, izoh kutayotgan amallar, kartalar, oxirgi amallar va guruhlar hisobi."""
    now, tz = ctx.clock(), user.tz
    month = period_range("m", tz, now)
    rows = await rs.fetch_transactions(session, user.id, rs.ReportFilter(start=month.start, end=month.end))
    rows = [item for item in rows if item.currency == user.preferred_currency]
    per_card: dict[int, dict[str, Decimal]] = defaultdict(lambda: {"income": Decimal(0), "expense": Decimal(0)})
    for item in rows:
        if item.card_id is not None:
            per_card[item.card_id][item.transaction_type] += item.amount

    waiting = select(Transaction).where(Transaction.user_id == user.id, Transaction.user_note.is_(None))
    pending_count = await session.scalar(select(func.count()).select_from(waiting.subquery())) or 0
    pending = list(await session.scalars(waiting.order_by(Transaction.occurred_at.desc(), Transaction.id.desc()).limit(3)))
    recent = await rs.fetch_transactions(
        session, user.id, rs.ReportFilter(start=None, end=now + timedelta(days=1)), limit=6
    )
    splits = await gs.split_names(session, [item.id for item in recent])
    owed, owe = await gs.totals_for_user(session, user.id)
    return {
        "month": {
            "label": month.label,
            "income": money(_total(rows, "income")),
            "expense": money(_total(rows, "expense")),
            "expense_count": sum(1 for item in rows if item.transaction_type == "expense"),
        },
        "pending": {"count": pending_count, "items": [tx_out(item) for item in pending]},
        "cards": [
            {**card_out(card), "income": money(per_card[card.id]["income"]), "expense": money(per_card[card.id]["expense"])}
            for card in await ts.list_cards(session, user.id, only_active=True)
        ],
        "recent": [tx_out(item, splits.get(item.id)) for item in recent],
        "groups": {"owed": money(owed), "owe": money(owe)},
    }
