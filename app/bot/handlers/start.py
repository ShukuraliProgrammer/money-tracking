"""/start, /help va /cancel."""

from __future__ import annotations

from collections.abc import Callable
from datetime import datetime

from aiogram import F, Router
from aiogram.filters import Command, CommandObject, CommandStart
from aiogram.fsm.context import FSMContext
from aiogram.types import CallbackQuery, InlineKeyboardButton, InlineKeyboardMarkup, Message
from sqlalchemy.ext.asyncio import AsyncSession

from app.bot import texts
from app.bot.render import esc
from app.models import User
from app.services import auth_service

LOGIN_PREFIX = "login_"


async def cmd_start(message: Message, state: FSMContext, user: User) -> None:
    await state.clear()
    await message.answer(texts.START.format(name=esc(user.first_name) or "do‘stim"))


async def cmd_start_login(
    message: Message, command: CommandObject, state: FSMContext, session: AsyncSession, clock: Callable[[], datetime]
) -> None:
    """Ilovadagi «Telegram orqali kirish» havolasi: kod ko‘rsatiladi va aniq tasdiq so‘raladi.

    Havolani begona odam yuborgan bo‘lishi mumkin, shuning uchun /start ning o‘zi hech narsani tasdiqlamaydi.
    """
    await state.clear()
    nonce = (command.args or "")[len(LOGIN_PREFIX) :]
    request = await auth_service.find_pending_login(session, nonce, clock())
    if request is None:
        await message.answer(texts.LOGIN_EXPIRED)
        return
    keyboard = InlineKeyboardMarkup(
        inline_keyboard=[
            [InlineKeyboardButton(text=texts.BTN_LOGIN_YES, callback_data=f"login:ok:{nonce}")],
            [InlineKeyboardButton(text=texts.BTN_LOGIN_NO, callback_data=f"login:no:{nonce}")],
        ]
    )
    await message.answer(texts.LOGIN_CONFIRM.format(code=request.code), reply_markup=keyboard)


async def on_login_answer(
    callback: CallbackQuery, session: AsyncSession, user: User, clock: Callable[[], datetime]
) -> None:
    _, answer, nonce = (callback.data or "").split(":", 2)
    approve = answer == "ok"
    done = await auth_service.answer_login(session, nonce, user.id, approve, clock())
    text = texts.LOGIN_EXPIRED if not done else texts.LOGIN_APPROVED if approve else texts.LOGIN_REJECTED
    if isinstance(callback.message, Message):
        await callback.message.edit_text(text)


async def cmd_help(message: Message, state: FSMContext) -> None:
    await state.clear()
    await message.answer(texts.HELP)


async def cmd_cancel(message: Message, state: FSMContext) -> None:
    had_state = await state.get_state() is not None
    await state.clear()
    await message.answer(texts.CANCELLED if had_state else texts.NOTHING_TO_CANCEL)


def create_router() -> Router:
    router = Router(name="start")
    router.message.register(cmd_start_login, CommandStart(deep_link=True, magic=F.args.startswith(LOGIN_PREFIX)))
    router.callback_query.register(on_login_answer, F.data.startswith("login:"))
    router.message.register(cmd_start, CommandStart())
    router.message.register(cmd_help, Command("help"))
    router.message.register(cmd_cancel, Command("cancel"))
    return router
