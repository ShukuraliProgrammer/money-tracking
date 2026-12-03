"""Xarajatni bo‘lishish guruhlari."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import ApiContext, ApiError, current_user, get_ctx, get_session, money, premium_required
from app.models import Group, GroupMember, User
from app.services import group_service as gs
from app.services import premium

router = APIRouter(prefix="/v1/groups", tags=["groups"])


class PersonIn(BaseModel):
    name: str = Field(min_length=1, max_length=64)
    phone: str | None = Field(default=None, max_length=20)


class GroupIn(BaseModel):
    name: str = Field(min_length=1, max_length=64)
    icon: str = Field(default="ppl", max_length=16)
    members: list[PersonIn] = Field(min_length=1, max_length=gs.MAX_MEMBERS - 1)


class ExpenseIn(BaseModel):
    title: str = Field(min_length=1, max_length=128)
    amount: Decimal = Field(gt=0, max_digits=18, decimal_places=2)
    paid_by: int
    split: Literal["equal", "exact"] = "equal"
    # equal: kimlar orasida bo‘linadi; exact: har kimning aniq ulushi
    member_ids: list[int] = Field(default_factory=list, max_length=gs.MAX_MEMBERS)
    shares: dict[int, Decimal] = Field(default_factory=dict)
    transaction_id: int | None = None
    occurred_at: datetime | None = None


class PaymentIn(BaseModel):
    from_member: int
    to_member: int
    amount: Decimal = Field(gt=0, max_digits=18, decimal_places=2)


class JoinIn(BaseModel):
    code: str = Field(min_length=4, max_length=16)
    member_id: int | None = None


def brief_out(data: gs.GroupData, me: GroupMember) -> dict:
    balances = data.balances()
    mine = next((item for item in gs.simplify(balances) if item.from_member == me.id), None)
    return {
        "id": data.group.id,
        "name": data.group.name,
        "icon": data.group.icon,
        "member_count": len(data.members),
        "expense_count": len(data.expenses),
        "members": [{"id": member.id, "name": member.name, "is_me": member.id == me.id} for member in data.members[:6]],
        "my_balance": money(balances.get(me.id, Decimal(0))),
        "my_transfer": {"to": mine.to_member, "amount": money(mine.amount)} if mine else None,
    }


def detail_out(data: gs.GroupData, me: GroupMember) -> dict:
    balances = data.balances()
    group = data.group
    return {
        "id": group.id,
        "name": group.name,
        "icon": group.icon,
        "invite_code": group.invite_code,
        "is_owner": group.owner_id == me.user_id,
        "me": me.id,
        "members": [
            {
                "id": member.id,
                "name": member.name,
                "registered": member.user_id is not None,
                "is_me": member.id == me.id,
                "balance": money(balances.get(member.id, Decimal(0))),
            }
            for member in data.members
        ],
        "my_balance": money(balances.get(me.id, Decimal(0))),
        "total": money(sum((expense.amount for expense in data.expenses), Decimal(0))),
        "my_share": money(sum((shares.get(me.id, Decimal(0)) for shares in data.shares.values()), Decimal(0))),
        "transfers": [
            {"from": item.from_member, "to": item.to_member, "amount": money(item.amount)}
            for item in gs.simplify(balances)
        ],
        "expenses": [
            {
                "id": expense.id,
                "title": expense.title,
                "amount": money(expense.amount),
                "paid_by": expense.paid_by,
                "shares": {str(member): money(share) for member, share in data.shares.get(expense.id, {}).items()},
                "occurred_at": expense.occurred_at.isoformat(),
                "from_card": expense.transaction_id is not None,
                "can_delete": expense.created_by == me.user_id or group.owner_id == me.user_id,
            }
            for expense in data.expenses
        ],
        "payments": [
            {
                "id": payment.id,
                "from": payment.from_member,
                "to": payment.to_member,
                "amount": money(payment.amount),
                "created_at": payment.created_at.isoformat(),
            }
            for payment in data.payments
        ],
    }


async def _mine(session: AsyncSession, group_id: int, user: User) -> tuple[Group, GroupMember]:
    found = await gs.get_group(session, group_id, user.id)
    if found is None:
        raise ApiError(404, "not_found", "Guruh topilmadi")
    return found


async def _detail(session: AsyncSession, group: Group, me: GroupMember) -> dict:
    return detail_out(await gs.load(session, group), me)


@router.get("")
async def list_groups(user: User = Depends(current_user), session: AsyncSession = Depends(get_session)) -> dict:
    items = []
    owed = owe = Decimal(0)
    for group in await gs.list_groups(session, user.id):
        me = await session.scalar(select(GroupMember).where(GroupMember.group_id == group.id, GroupMember.user_id == user.id))
        if me is None:
            continue
        brief = brief_out(await gs.load(session, group), me)
        items.append(brief)
        balance = Decimal(str(brief["my_balance"]))
        if balance > 0:
            owed += balance
        else:
            owe -= balance
    return {"groups": items, "owed": money(owed), "owe": money(owe)}


@router.post("")
async def create_group(
    body: GroupIn,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
    ctx: ApiContext = Depends(get_ctx),
) -> dict:
    limit = ctx.settings.free_groups
    if not premium.is_premium(user, ctx.clock()) and await gs.owned_count(session, user.id) >= limit:
        raise premium_required(f"Bepul tarifda {limit} ta guruh ochish mumkin. Premiumda guruhlar cheksiz.")
    group = await gs.create_group(session, user, body.name, body.icon, [(item.name, item.phone) for item in body.members])
    return await _detail(session, *await _mine(session, group.id, user))


@router.get("/preview")
async def preview(
    code: str = Query(min_length=4, max_length=16),
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> dict:
    """Taklif kodi bo‘yicha guruh: qo‘shilishdan oldin nomi va «men shu odamman» tanlovi uchun a’zolar."""
    group = await gs.find_by_code(session, code)
    if group is None:
        raise ApiError(404, "not_found", "Taklif kodi noto‘g‘ri yoki eskirgan")
    data = await gs.load(session, group)
    return {
        "id": group.id,
        "name": group.name,
        "joined": any(member.user_id == user.id for member in data.members),
        "members": [{"id": member.id, "name": member.name, "registered": member.user_id is not None} for member in data.members],
    }


@router.post("/join")
async def join(body: JoinIn, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)) -> dict:
    group = await gs.find_by_code(session, body.code)
    if group is None:
        raise ApiError(404, "not_found", "Taklif kodi noto‘g‘ri yoki eskirgan")
    me = await gs.join(session, user, group, body.member_id)
    return await _detail(session, group, me)


@router.get("/{group_id}")
async def group_detail(group_id: int, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)) -> dict:
    return await _detail(session, *await _mine(session, group_id, user))


@router.post("/{group_id}/members")
async def add_member(
    group_id: int, body: PersonIn, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)
) -> dict:
    group, me = await _mine(session, group_id, user)
    await gs.add_member(session, group, body.name, body.phone)
    return await _detail(session, group, me)


@router.post("/{group_id}/expenses")
async def add_expense(
    group_id: int,
    body: ExpenseIn,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
    ctx: ApiContext = Depends(get_ctx),
) -> dict:
    group, me = await _mine(session, group_id, user)
    if body.split == "equal":
        shares = gs.split_equal(body.amount, list(dict.fromkeys(body.member_ids)))
    else:
        shares = body.shares
    occurred = body.occurred_at or ctx.clock()
    if occurred.tzinfo is None:
        occurred = occurred.replace(tzinfo=user.tz)
    await gs.add_expense(
        session,
        group,
        user,
        title=body.title,
        amount=body.amount,
        paid_by=body.paid_by,
        shares=shares,
        occurred_at=occurred,
        transaction_id=body.transaction_id,
    )
    return await _detail(session, group, me)


@router.delete("/{group_id}/expenses/{expense_id}")
async def delete_expense(
    group_id: int, expense_id: int, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)
) -> dict:
    group, me = await _mine(session, group_id, user)
    if not await gs.delete_expense(session, group, user.id, expense_id):
        raise ApiError(404, "not_found", "Xarajat topilmadi yoki uni o‘chirishga ruxsat yo‘q")
    return await _detail(session, group, me)


@router.post("/{group_id}/payments")
async def add_payment(
    group_id: int, body: PaymentIn, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)
) -> dict:
    group, me = await _mine(session, group_id, user)
    await gs.add_payment(session, group, user.id, body.from_member, body.to_member, body.amount)
    return await _detail(session, group, me)


@router.delete("/{group_id}")
async def leave_or_delete(group_id: int, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)) -> dict:
    """Egasi guruhni o‘chiradi; boshqa a’zo chiqib ketadi (hisob-kitobdagi o‘rni ism bilan qoladi)."""
    group, me = await _mine(session, group_id, user)
    if group.owner_id == user.id:
        await gs.delete_group(session, group)
        return {"ok": True, "deleted": True}
    me.user_id = None
    await session.commit()
    return {"ok": True, "deleted": False}
