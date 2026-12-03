"""Mobil ilova API’si: kirish, amallar, ovoz, guruhlar, Premium va hisobni o‘chirish."""

from datetime import datetime, timedelta
from decimal import Decimal

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy import func, select

from app.api.deps import ApiContext
from app.api.main import create_app
from app.config import get_settings
from app.models import Group, Transaction
from app.services import auth_service
from app.services import group_service as gs
from app.services.auth_service import AppleIdentity, AuthError
from app.services.notes import NoteAnalyzer
from app.services.parser import TransactionParser
from app.services.premium import AppleTransaction, ReceiptError
from app.utils.validators import contains_secret_code
from tests.bot_harness import BotHarness
from tests.conftest import TZ
from tests.samples import HUMO_EXPENSE, MANUAL_FOOD

NOW = datetime(2026, 12, 3, 10, 0, tzinfo=TZ)


class FakeApple:
    def verify(self, token: str) -> AppleIdentity:
        if not token.startswith("apple-ok-"):
            raise AuthError("bad token")
        return AppleIdentity(sub=token)


class FakeStt:
    text = MANUAL_FOOD

    async def transcribe(self, data: bytes, file_name: str, media_type: str | None) -> str:
        return self.text


class FakeReceipts:
    """Soxta chek: ``jws:<mahsulot>:<birinchi tranzaksiya>:<necha kundan keyin tugaydi>``."""

    def verify_transaction(self, signed: str) -> AppleTransaction:
        if not signed.startswith("jws:"):
            raise ReceiptError("bad receipt")
        _, product, original, days = signed.split(":")
        return AppleTransaction(product, original, NOW + timedelta(days=int(days)))

    def verify_notification(self, signed: str) -> AppleTransaction | None:
        return self.verify_transaction(signed)


@pytest.fixture
def ctx(session_factory):
    return ApiContext(
        settings=get_settings().model_copy(update={"api_dev_login": True}),
        session_factory=session_factory,
        parser=TransactionParser(None),
        note_analyzer=NoteAnalyzer(None),
        clock=lambda: NOW,
        stt=FakeStt(),
        apple_identity=FakeApple(),
        receipts=FakeReceipts(),
    )


@pytest_asyncio.fixture
async def client(ctx):
    async with AsyncClient(transport=ASGITransport(app=create_app(ctx)), base_url="http://api") as http:
        yield http


async def sign_in(client: AsyncClient, who: str = "ali", name: str = "Ali") -> dict[str, str]:
    answer = await client.post("/v1/auth/apple", json={"identity_token": f"apple-ok-{who:0>16}", "name": name})
    assert answer.status_code == 200, answer.text
    return {"Authorization": f"Bearer {answer.json()['token']}"}


def code_of(answer) -> str:
    return answer.json()["error"]["code"]


async def test_apple_login_and_logout(client):
    assert (await client.get("/v1/me")).status_code == 401
    bad = await client.post("/v1/auth/apple", json={"identity_token": "x" * 30})
    assert bad.status_code == 401 and code_of(bad) == "invalid_token"

    headers = await sign_in(client)
    me = (await client.get("/v1/me", headers=headers)).json()
    assert (me["name"], me["apple"], me["telegram"], me["plan"], me["premium"]) == ("Ali", True, False, "free", False)
    again = await sign_in(client)
    assert (await client.get("/v1/me", headers=again)).json()["id"] == me["id"]
    assert len((await client.get("/v1/categories", headers=headers)).json()["categories"]) == 9

    await client.post("/v1/auth/logout", headers=headers)
    assert (await client.get("/v1/me", headers=headers)).status_code == 401
    assert (await client.get("/v1/me", headers=again)).status_code == 200


async def test_dev_login_is_off_unless_enabled(client, ctx):
    assert (await client.post("/v1/auth/dev", json={})).status_code == 200
    ctx.settings = ctx.settings.model_copy(update={"api_dev_login": False})
    assert (await client.post("/v1/auth/dev", json={})).status_code == 404


async def test_telegram_login_needs_confirmation_in_the_bot(client, session_factory):
    started = (await client.post("/v1/auth/telegram/start")).json()
    nonce = started["nonce"]
    assert started["url"].endswith(f"?start=login_{nonce}")
    assert (await client.post("/v1/auth/telegram/poll", json={"nonce": nonce})).json() == {"status": "pending"}

    bot = BotHarness(session_factory, NOW)
    await bot.send(f"/start login_{nonce}")
    assert started["code"] in bot.last_text()
    # Havolani ochishning o‘zi hech narsani tasdiqlamaydi.
    assert (await client.post("/v1/auth/telegram/poll", json={"nonce": nonce})).json() == {"status": "pending"}

    await bot.click_data(f"login:ok:{nonce}")
    done = (await client.post("/v1/auth/telegram/poll", json={"nonce": nonce})).json()
    assert done["status"] == "ok" and done["user"]["telegram"] is True
    assert (await client.get("/v1/me", headers={"Authorization": f"Bearer {done['token']}"})).status_code == 200
    # Bir so‘rov bilan ikkinchi marta kirib bo‘lmaydi.
    assert (await client.post("/v1/auth/telegram/poll", json={"nonce": nonce})).json() == {"status": "expired"}


async def test_telegram_login_can_be_rejected_and_expires(client, session_factory, ctx):
    nonce = (await client.post("/v1/auth/telegram/start")).json()["nonce"]
    bot = BotHarness(session_factory, NOW)
    await bot.send(f"/start login_{nonce}")
    await bot.click_data(f"login:no:{nonce}")
    assert (await client.post("/v1/auth/telegram/poll", json={"nonce": nonce})).json() == {"status": "rejected"}

    late = (await client.post("/v1/auth/telegram/start")).json()["nonce"]
    ctx.clock = lambda: NOW + auth_service.LOGIN_TTL + timedelta(seconds=1)
    assert (await client.post("/v1/auth/telegram/poll", json={"nonce": late})).json() == {"status": "expired"}


async def test_cards_keep_only_last4_and_respect_the_free_limit(client):
    headers = await sign_in(client)
    card = (await client.post("/v1/cards", headers=headers, json={"last4": "1234", "network": "Humo"})).json()
    assert (card["name"], card["last4"]) == ("Humo 1234", "1234")
    assert (await client.post("/v1/cards", headers=headers, json={"last4": "1234", "network": "Humo"})).status_code == 409
    assert (await client.post("/v1/cards", headers=headers, json={"last4": "8600123412341234"})).status_code == 422
    for last4 in ("0002", "0003"):
        assert (await client.post("/v1/cards", headers=headers, json={"last4": last4})).status_code == 200
    over = await client.post("/v1/cards", headers=headers, json={"last4": "0004"})
    assert over.status_code == 402 and code_of(over) == "premium_required"
    assert (await client.delete(f"/v1/cards/{card['id']}", headers=headers)).status_code == 200
    assert len((await client.get("/v1/cards", headers=headers)).json()["cards"]) == 2


async def test_bank_message_becomes_a_reviewed_transaction(client):
    headers = await sign_in(client)
    card = (await client.post("/v1/cards", headers=headers, json={"last4": "1234", "network": "Humo"})).json()

    draft = (await client.post("/v1/parse/text", headers=headers, json={"text": HUMO_EXPENSE})).json()
    assert (draft["type"], draft["amount"], draft["merchant"], draft["card_id"]) == ("expense", 54000.0, "YANDEX GO", card["id"])
    assert draft["note"] is None and draft["duplicate_id"] is None

    body = {key: draft[key] for key in ("type", "amount", "merchant", "card_id", "occurred_at", "source", "raw_text")}
    saved = await client.post("/v1/transactions", headers=headers, json=body)
    assert saved.status_code == 200, saved.text
    tx = saved.json()
    assert (tx["amount"], tx["card"]["last4"], tx["note"]) == (54000.0, "1234", None)
    assert (await client.post("/v1/transactions", headers=headers, json=body)).status_code == 409

    food = next(c for c in (await client.get("/v1/categories", headers=headers)).json()["categories"] if c["name"] == "Boshqa")
    patched = await client.patch(
        f"/v1/transactions/{tx['id']}", headers=headers, json={"note": "Ishga taksi", "category_id": food["id"]}
    )
    assert (patched.json()["note"], patched.json()["category"]["name"]) == ("Ishga taksi", "Boshqa")

    found = (await client.get("/v1/transactions", headers=headers, params={"q": "taksi"})).json()
    assert found["total"] == 1 and (await client.get("/v1/transactions", headers=headers, params={"q": "zzz"})).json()["total"] == 0

    november = (await client.get("/v1/stats", headers=headers, params={"period": "2026-11"})).json()
    assert (november["total"], november["count"], november["peak_day"]["date"]) == (54000.0, 1, "2026-11-19")
    assert november["by_category"][0]["share"] == 100.0 and len(november["days"]) == 30

    home = (await client.get("/v1/summary", headers=headers)).json()
    assert home["month"]["expense"] == 0 and home["pending"]["count"] == 0 and len(home["recent"]) == 1

    # Boshqa foydalanuvchi bu amalni ko‘rmaydi ham, o‘zgartira olmaydi ham.
    other = await sign_in(client, "vali", "Vali")
    assert (await client.get("/v1/transactions", headers=other)).json()["total"] == 0
    assert (await client.delete(f"/v1/transactions/{tx['id']}", headers=other)).status_code == 404


async def test_secret_codes_and_full_card_numbers_are_refused(client, session):
    headers = await sign_in(client)
    secret = "Tasdiqlash kodi: 482913. Hech kimga bermang"
    assert contains_secret_code(secret)
    refused = await client.post("/v1/parse/text", headers=headers, json={"text": secret})
    assert refused.status_code == 422 and code_of(refused) == "secret_code"
    full = await client.post(
        "/v1/transactions", headers=headers, json={"type": "expense", "amount": 1000, "note": "karta 8600 1234 5678 9012"}
    )
    assert full.status_code == 422 and code_of(full) == "card_number"
    assert await session.scalar(select(func.count()).select_from(Transaction)) == 0


async def test_voice_counts_against_the_free_limit_until_premium(client, ctx):
    headers = await sign_in(client)
    files = {"file": ("voice.m4a", b"\x00" * 64, "audio/m4a")}
    draft = (await client.post("/v1/parse/voice", headers=headers, files=files)).json()
    assert (draft["amount"], draft["source"], draft["transcript"]) == (250000.0, "voice", MANUAL_FOOD)
    assert draft["note"]

    for _ in range(9):
        assert (await client.post("/v1/parse/voice", headers=headers, files=files)).status_code == 200
    assert (await client.get("/v1/premium", headers=headers)).json()["usage"]["ai"] == 10
    over = await client.post("/v1/parse/voice", headers=headers, files=files)
    assert over.status_code == 402 and code_of(over) == "premium_required"

    bought = await client.post("/v1/premium/apple", headers=headers, json={"signed_transaction": "jws:premium_yearly:orig-0001:365"})
    assert (bought.json()["plan"], bought.json()["premium"]) == ("year", True)
    assert (await client.post("/v1/parse/voice", headers=headers, files=files)).status_code == 200

    # Rasmni o‘qish LLM sozlanmagan serverda aniq xato beradi.
    image = await client.post("/v1/parse/image", headers=headers, files={"file": ("a.png", b"x", "image/png")})
    assert image.status_code == 503 and code_of(image) == "ai_unavailable"


async def test_premium_expires_and_cannot_be_shared(client):
    headers = await sign_in(client)
    await client.post("/v1/premium/apple", headers=headers, json={"signed_transaction": "jws:premium_monthly:orig-0002:30"})
    assert (await client.get("/v1/me", headers=headers)).json()["plan"] == "month"

    other = await sign_in(client, "vali", "Vali")
    stolen = await client.post("/v1/premium/apple", headers=other, json={"signed_transaction": "jws:premium_monthly:orig-0002:30"})
    assert stolen.status_code == 422 and code_of(stolen) == "invalid_purchase"
    bad = await client.post("/v1/premium/apple", headers=other, json={"signed_transaction": "not-a-real-receipt-000"})
    assert bad.status_code == 422

    # App Store muddati tugaganini xabar qiladi.
    await client.post("/v1/webhooks/apple", json={"signedPayload": "jws:premium_monthly:orig-0002:-1"})
    assert (await client.get("/v1/me", headers=headers)).json()["plan"] == "free"


async def test_shared_group_balances_and_joining(client):
    ali = await sign_in(client)
    created = await client.post(
        "/v1/groups", headers=ali, json={"name": "Kvartira", "members": [{"name": "Aziz"}, {"name": "Sardor", "phone": "+998 90 000 00 00"}]}
    )
    assert created.status_code == 200, created.text
    group = created.json()
    me, aziz, sardor = (member["id"] for member in group["members"])
    assert group["me"] == me and [m["registered"] for m in group["members"]] == [True, False, False]

    url = f"/v1/groups/{group['id']}"
    spent = await client.post(
        f"{url}/expenses", headers=ali, json={"title": "Ijara", "amount": 300000, "paid_by": me, "member_ids": [me, aziz, sardor]}
    )
    assert spent.json()["my_balance"] == 200000.0
    assert sorted((t["from"], t["to"], t["amount"]) for t in spent.json()["transfers"]) == [(aziz, me, 100000.0), (sardor, me, 100000.0)]
    wrong = await client.post(
        f"{url}/expenses", headers=ali, json={"title": "Svet", "amount": 100, "paid_by": me, "split": "exact", "shares": {str(aziz): 60}}
    )
    assert wrong.status_code == 422

    paid = await client.post(f"{url}/payments", headers=ali, json={"from_member": aziz, "to_member": me, "amount": 100000})
    assert paid.json()["my_balance"] == 100000.0 and len(paid.json()["transfers"]) == 1

    # Sardor ilovani o‘rnatib, taklif kodi bilan o‘z o‘rnini egallaydi.
    vali = await sign_in(client, "vali", "Sardor")
    assert (await client.get(url, headers=vali)).status_code == 404
    seen = (await client.get("/v1/groups/preview", headers=vali, params={"code": group["invite_code"]})).json()
    assert seen["name"] == "Kvartira" and seen["joined"] is False
    joined = (await client.post("/v1/groups/join", headers=vali, json={"code": group["invite_code"], "member_id": sardor})).json()
    assert (joined["me"], joined["my_balance"], len(joined["members"])) == (sardor, -100000.0, 3)
    mine = (await client.get("/v1/groups", headers=vali)).json()
    assert (mine["owe"], mine["groups"][0]["my_transfer"]) == (100000.0, {"to": me, "amount": 100000.0})
    assert (await client.get("/v1/summary", headers=ali)).json()["groups"] == {"owed": 100000.0, "owe": 0.0}

    # Begona odam guruhni ko‘rmaydi; a’zo esa boshqaning yozgan xarajatini o‘chira olmaydi.
    stranger = await sign_in(client, "guli", "Guli")
    assert (await client.get(url, headers=stranger)).status_code == 404
    expense_id = joined["expenses"][0]["id"]
    assert (await client.delete(f"{url}/expenses/{expense_id}", headers=vali)).status_code == 404
    assert (await client.delete(f"{url}/expenses/{expense_id}", headers=ali)).json()["my_balance"] == -100000.0


async def test_free_plan_limits_owned_groups(client):
    headers = await sign_in(client)
    for index in range(3):
        answer = await client.post("/v1/groups", headers=headers, json={"name": f"Guruh {index}", "members": [{"name": "Aziz"}]})
        assert answer.status_code == 200
    over = await client.post("/v1/groups", headers=headers, json={"name": "To‘rtinchi", "members": [{"name": "Aziz"}]})
    assert over.status_code == 402 and code_of(over) == "premium_required"


async def test_deleting_the_account_removes_data_but_keeps_shared_history(client, session):
    ali = await sign_in(client)
    await client.post("/v1/cards", headers=ali, json={"last4": "1234"})
    await client.post("/v1/transactions", headers=ali, json={"type": "expense", "amount": 5000, "merchant": "Non"})
    shared = (await client.post("/v1/groups", headers=ali, json={"name": "Safar", "members": [{"name": "Vali"}]})).json()
    await client.post("/v1/groups", headers=ali, json={"name": "Yolg‘iz", "members": [{"name": "Aziz"}]})
    vali = await sign_in(client, "vali", "Vali")
    await client.post("/v1/groups/join", headers=vali, json={"code": shared["invite_code"], "member_id": shared["members"][1]["id"]})

    assert (await client.delete("/v1/me", headers=ali)).status_code == 200
    assert (await client.get("/v1/me", headers=ali)).status_code == 401
    assert await session.scalar(select(func.count()).select_from(Transaction)) == 0
    assert list(await session.scalars(select(Group.name))) == ["Safar"]
    left = (await client.get(f"/v1/groups/{shared['id']}", headers=vali)).json()
    assert left["is_owner"] is True and left["members"][0]["name"] == "O‘chirilgan foydalanuvchi"


async def test_export_is_premium_and_cannot_inject_formulas(client):
    headers = await sign_in(client)
    await client.post("/v1/transactions", headers=headers, json={"type": "expense", "amount": 5000, "merchant": "=SUM(A1)", "note": "Non"})
    assert (await client.get("/v1/export", headers=headers)).status_code == 402
    await client.post("/v1/premium/apple", headers=headers, json={"signed_transaction": "jws:premium_monthly:orig-0003:30"})
    data = (await client.get("/v1/export", headers=headers)).json()
    assert data["filename"] == "karta-nazoratchi-2026-12-03.csv"
    assert data["csv"].splitlines()[1].split(",")[2:] == ["Chiqim", "5000.00", "UZS", "'=SUM(A1)", "", "", "Non"]


def test_equal_split_and_settlement_plan():
    assert gs.split_equal(Decimal("100"), [1, 2, 3]) == {1: Decimal("33.34"), 2: Decimal("33.33"), 3: Decimal("33.33")}
    with pytest.raises(Exception):
        gs.split_equal(Decimal("100"), [])
    plan = gs.simplify({1: Decimal("300"), 2: Decimal("-100"), 3: Decimal("-200"), 4: Decimal("0")})
    assert [(t.from_member, t.to_member, t.amount) for t in plan] == [(3, 1, Decimal("200")), (2, 1, Decimal("100"))]
