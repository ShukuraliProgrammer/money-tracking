"""Xarajatni bo‘lishish guruhlari: ulushlar, qoldiqlar va «kim kimga to‘laydi» hisobi."""

from __future__ import annotations

import re
import secrets
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Group, GroupExpense, GroupMember, GroupPayment, GroupShare, Transaction, User
from app.services.transaction_service import InvalidInputError

CENT = Decimal("0.01")
MAX_MEMBERS = 50
GROUP_ICONS = ("ppl", "uy", "safar", "ovq", "ish")
_PHONE = re.compile(r"\+?[\d ()\-]{5,20}")


@dataclass(frozen=True)
class Transfer:
    from_member: int
    to_member: int
    amount: Decimal


@dataclass
class GroupData:
    group: Group
    members: list[GroupMember]
    expenses: list[GroupExpense] = field(default_factory=list)
    shares: dict[int, dict[int, Decimal]] = field(default_factory=dict)
    payments: list[GroupPayment] = field(default_factory=list)

    def balances(self) -> dict[int, Decimal]:
        return compute_balances(
            [member.id for member in self.members],
            [(expense.paid_by, expense.amount, self.shares.get(expense.id, {})) for expense in self.expenses],
            [(payment.from_member, payment.to_member, payment.amount) for payment in self.payments],
        )


# --------------------------------------------------------------------------- #
# Sof hisob-kitob (bazasiz)
# --------------------------------------------------------------------------- #


def split_equal(amount: Decimal, member_ids: Sequence[int]) -> dict[int, Decimal]:
    """Summani teng bo‘ladi; bo‘linmay qolgan tiyinlar ro‘yxat boshidagilarga bittadan qo‘shiladi."""
    if not member_ids:
        raise InvalidInputError("Kamida bir kishini belgilang")
    cents = int((amount / CENT).to_integral_value())
    base, extra = divmod(cents, len(member_ids))
    return {member: Decimal(base + (1 if index < extra else 0)) * CENT for index, member in enumerate(member_ids)}


def compute_balances(
    member_ids: Iterable[int],
    expenses: Iterable[tuple[int, Decimal, dict[int, Decimal]]],
    payments: Iterable[tuple[int, int, Decimal]],
) -> dict[int, Decimal]:
    """Har bir a’zoning qoldig‘i: musbat — unga qarzdorlar, manfiy — u qarzdor."""
    balance = {member: Decimal(0) for member in member_ids}
    for paid_by, amount, shares in expenses:
        balance[paid_by] = balance.get(paid_by, Decimal(0)) + amount
        for member, share in shares.items():
            balance[member] = balance.get(member, Decimal(0)) - share
    for sender, receiver, amount in payments:
        balance[sender] = balance.get(sender, Decimal(0)) + amount
        balance[receiver] = balance.get(receiver, Decimal(0)) - amount
    return balance


def simplify(balances: dict[int, Decimal]) -> list[Transfer]:
    """Qarzlarni eng kam o‘tkazma bilan yopadigan ro‘yxat (eng katta qarzdor eng katta haqdorga to‘laydi)."""
    debtors = sorted(((-value, member) for member, value in balances.items() if value < 0), reverse=True)
    creditors = sorted(((value, member) for member, value in balances.items() if value > 0), reverse=True)
    transfers: list[Transfer] = []
    i = j = 0
    owe = debtors[0][0] if debtors else Decimal(0)
    due = creditors[0][0] if creditors else Decimal(0)
    while i < len(debtors) and j < len(creditors):
        amount = min(owe, due)
        if amount > 0:
            transfers.append(Transfer(debtors[i][1], creditors[j][1], amount))
        owe -= amount
        due -= amount
        if owe <= 0:
            i += 1
            owe = debtors[i][0] if i < len(debtors) else Decimal(0)
        if due <= 0:
            j += 1
            due = creditors[j][0] if j < len(creditors) else Decimal(0)
    return transfers


# --------------------------------------------------------------------------- #
# Baza bilan ishlash
# --------------------------------------------------------------------------- #


def _clean_name(name: str, what: str = "Ism") -> str:
    name = " ".join(name.split())
    if not 1 <= len(name) <= 64:
        raise InvalidInputError(f"{what} 1 dan 64 belgigacha bo‘lishi kerak")
    return name


def _clean_phone(phone: str | None) -> str | None:
    phone = " ".join((phone or "").split())
    if not phone:
        return None
    if not _PHONE.fullmatch(phone):
        raise InvalidInputError("Telefon raqami noto‘g‘ri ko‘rinishda")
    return phone


def display_name(user: User) -> str:
    return (user.first_name or user.username or "Foydalanuvchi")[:64]


async def owned_count(session: AsyncSession, user_id: int) -> int:
    return await session.scalar(select(func.count()).select_from(Group).where(Group.owner_id == user_id)) or 0


async def list_groups(session: AsyncSession, user_id: int) -> list[Group]:
    return list(
        await session.scalars(
            select(Group)
            .join(GroupMember, GroupMember.group_id == Group.id)
            .where(GroupMember.user_id == user_id)
            .order_by(Group.id.desc())
        )
    )


async def get_group(session: AsyncSession, group_id: int, user_id: int) -> tuple[Group, GroupMember] | None:
    """Guruh va undagi «men». Foydalanuvchi a’zo bo‘lmasa ``None`` (begona guruh ko‘rinmaydi)."""
    row = (
        await session.execute(
            select(Group, GroupMember)
            .join(GroupMember, GroupMember.group_id == Group.id)
            .where(Group.id == group_id, GroupMember.user_id == user_id)
        )
    ).first()
    return (row[0], row[1]) if row else None


async def load(session: AsyncSession, group: Group) -> GroupData:
    members = list(await session.scalars(select(GroupMember).where(GroupMember.group_id == group.id).order_by(GroupMember.id)))
    expenses = list(
        await session.scalars(
            select(GroupExpense).where(GroupExpense.group_id == group.id).order_by(GroupExpense.occurred_at.desc(), GroupExpense.id.desc())
        )
    )
    shares: dict[int, dict[int, Decimal]] = {}
    if expenses:
        rows = await session.scalars(select(GroupShare).where(GroupShare.expense_id.in_([e.id for e in expenses])))
        for share in rows:
            shares.setdefault(share.expense_id, {})[share.member_id] = share.amount
    payments = list(
        await session.scalars(select(GroupPayment).where(GroupPayment.group_id == group.id).order_by(GroupPayment.id.desc()))
    )
    return GroupData(group=group, members=members, expenses=expenses, shares=shares, payments=payments)


async def create_group(
    session: AsyncSession, user: User, name: str, icon: str, people: Sequence[tuple[str, str | None]]
) -> Group:
    group = Group(
        name=_clean_name(name, "Guruh nomi"),
        icon=icon if icon in GROUP_ICONS else "ppl",
        owner_id=user.id,
        invite_code=secrets.token_urlsafe(8),
    )
    cleaned = [(_clean_name(person_name), _clean_phone(phone)) for person_name, phone in people]
    if not cleaned:
        raise InvalidInputError("Kamida bir a’zoni qo‘shing")
    if len(cleaned) + 1 > MAX_MEMBERS:
        raise InvalidInputError(f"Guruhda {MAX_MEMBERS} kishidan ko‘p bo‘lmasligi kerak")
    session.add(group)
    await session.flush()
    session.add(GroupMember(group_id=group.id, user_id=user.id, name=display_name(user)))
    session.add_all(GroupMember(group_id=group.id, name=person_name, phone=phone) for person_name, phone in cleaned)
    await session.commit()
    return group


async def add_member(session: AsyncSession, group: Group, name: str, phone: str | None) -> GroupMember:
    count = await session.scalar(select(func.count()).select_from(GroupMember).where(GroupMember.group_id == group.id))
    if (count or 0) >= MAX_MEMBERS:
        raise InvalidInputError(f"Guruhda {MAX_MEMBERS} kishidan ko‘p bo‘lmasligi kerak")
    member = GroupMember(group_id=group.id, name=_clean_name(name), phone=_clean_phone(phone))
    session.add(member)
    await session.commit()
    return member


async def add_expense(
    session: AsyncSession,
    group: Group,
    user: User,
    *,
    title: str,
    amount: Decimal,
    paid_by: int,
    shares: dict[int, Decimal],
    occurred_at: datetime,
    transaction_id: int | None = None,
) -> GroupExpense:
    member_ids = set(await session.scalars(select(GroupMember.id).where(GroupMember.group_id == group.id)))
    if paid_by not in member_ids:
        raise InvalidInputError("To‘lagan odam guruhda yo‘q")
    shares = {member: share for member, share in shares.items() if share > 0}
    if not shares or not set(shares) <= member_ids:
        raise InvalidInputError("Ulushlar guruh a’zolari orasida bo‘linishi kerak")
    if sum(shares.values()) != amount:
        raise InvalidInputError("Ulushlar yig‘indisi xarajat summasiga teng bo‘lishi kerak")
    if transaction_id is not None:
        owner = await session.scalar(select(Transaction.user_id).where(Transaction.id == transaction_id))
        if owner != user.id:
            raise InvalidInputError("Amal topilmadi")
    expense = GroupExpense(
        group_id=group.id,
        title=_clean_name(title, "Xarajat nomi")[:128],
        amount=amount,
        currency=user.preferred_currency,
        paid_by=paid_by,
        created_by=user.id,
        transaction_id=transaction_id,
        occurred_at=occurred_at,
    )
    session.add(expense)
    await session.flush()
    session.add_all(GroupShare(expense_id=expense.id, member_id=member, amount=share) for member, share in shares.items())
    await session.commit()
    return expense


async def delete_expense(session: AsyncSession, group: Group, user_id: int, expense_id: int) -> bool:
    """Xarajatni faqat uni yozgan odam yoki guruh egasi o‘chira oladi."""
    expense = await session.scalar(
        select(GroupExpense).where(GroupExpense.id == expense_id, GroupExpense.group_id == group.id)
    )
    if expense is None or (expense.created_by != user_id and group.owner_id != user_id):
        return False
    await session.execute(delete(GroupShare).where(GroupShare.expense_id == expense.id))
    await session.delete(expense)
    await session.commit()
    return True


async def add_payment(
    session: AsyncSession, group: Group, user_id: int, from_member: int, to_member: int, amount: Decimal
) -> GroupPayment:
    member_ids = set(await session.scalars(select(GroupMember.id).where(GroupMember.group_id == group.id)))
    if from_member == to_member or not {from_member, to_member} <= member_ids:
        raise InvalidInputError("To‘lovchi va oluvchi guruhning ikki xil a’zosi bo‘lishi kerak")
    payment = GroupPayment(
        group_id=group.id, from_member=from_member, to_member=to_member, amount=amount, created_by=user_id
    )
    session.add(payment)
    await session.commit()
    return payment


async def find_by_code(session: AsyncSession, code: str) -> Group | None:
    return await session.scalar(select(Group).where(Group.invite_code == code.strip()))


async def join(session: AsyncSession, user: User, group: Group, member_id: int | None) -> GroupMember:
    """Taklif kodi bilan qo‘shilish. member_id berilsa, ism bilan qo‘shilgan o‘sha a’zoning o‘rnini egallaydi."""
    existing = await session.scalar(
        select(GroupMember).where(GroupMember.group_id == group.id, GroupMember.user_id == user.id)
    )
    if existing is not None:
        return existing
    if member_id is not None:
        guest = await session.scalar(
            select(GroupMember).where(
                GroupMember.id == member_id, GroupMember.group_id == group.id, GroupMember.user_id.is_(None)
            )
        )
        if guest is None:
            raise InvalidInputError("Bu a’zo allaqachon ilovaga ulangan yoki topilmadi")
        guest.user_id = user.id
        guest.phone = None
        await session.commit()
        return guest
    count = await session.scalar(select(func.count()).select_from(GroupMember).where(GroupMember.group_id == group.id))
    if (count or 0) >= MAX_MEMBERS:
        raise InvalidInputError(f"Guruhda {MAX_MEMBERS} kishidan ko‘p bo‘lmasligi kerak")
    member = GroupMember(group_id=group.id, user_id=user.id, name=display_name(user))
    session.add(member)
    await session.commit()
    return member


async def delete_group(session: AsyncSession, group: Group) -> None:
    await session.execute(delete(Group).where(Group.id == group.id))
    await session.commit()
    session.expunge_all()


async def split_names(session: AsyncSession, transaction_ids: Sequence[int]) -> dict[int, str]:
    """Qaysi karta amali qaysi guruhda bo‘linganini qaytaradi."""
    if not transaction_ids:
        return {}
    rows = await session.execute(
        select(GroupExpense.transaction_id, Group.name)
        .join(Group, Group.id == GroupExpense.group_id)
        .where(GroupExpense.transaction_id.in_(list(transaction_ids)))
    )
    return {transaction_id: name for transaction_id, name in rows}


async def totals_for_user(session: AsyncSession, user_id: int) -> tuple[Decimal, Decimal]:
    """Barcha guruhlar bo‘yicha: (foydalanuvchiga qarzdorlar summasi, foydalanuvchining qarzi)."""
    owed = owe = Decimal(0)
    rows = await session.execute(
        select(Group, GroupMember.id)
        .join(GroupMember, GroupMember.group_id == Group.id)
        .where(GroupMember.user_id == user_id)
    )
    for group, member_id in rows.all():
        balance = (await load(session, group)).balances().get(member_id, Decimal(0))
        if balance > 0:
            owed += balance
        else:
            owe -= balance
    return owed, owe
