"""Mobil ilova: Apple orqali kirish, sessiyalar, tarif va xarajatni bo‘lishish guruhlari.

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-03
"""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def _user_fk(nullable: bool, ondelete: str = "CASCADE") -> sa.Column:
    return sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete=ondelete), nullable=nullable)


def upgrade() -> None:
    with op.batch_alter_table("users") as batch:
        batch.alter_column("telegram_user_id", existing_type=sa.BigInteger(), nullable=True)
        batch.add_column(sa.Column("apple_sub", sa.String(128), nullable=True))
        batch.add_column(sa.Column("plan", sa.String(8), nullable=False, server_default="free"))
        batch.add_column(sa.Column("plan_until", sa.DateTime(), nullable=True))
        batch.add_column(sa.Column("apple_original_tx", sa.String(64), nullable=True))
        batch.create_index("ix_users_apple_sub", ["apple_sub"], unique=True)
        batch.create_index("ix_users_apple_original_tx", ["apple_original_tx"])

    op.create_table(
        "app_sessions",
        sa.Column("id", sa.Integer(), primary_key=True),
        _user_fk(nullable=False),
        sa.Column("token_hash", sa.String(64), nullable=False),
        sa.Column("device", sa.String(64), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_app_sessions_user_id", "app_sessions", ["user_id"])
    op.create_index("ix_app_sessions_token_hash", "app_sessions", ["token_hash"], unique=True)

    op.create_table(
        "login_requests",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("nonce", sa.String(32), nullable=False),
        sa.Column("code", sa.String(4), nullable=False),
        sa.Column("status", sa.String(10), nullable=False),
        _user_fk(nullable=True),
        sa.Column("expires_at", sa.DateTime(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_login_requests_nonce", "login_requests", ["nonce"], unique=True)

    op.create_table(
        "ai_usage",
        sa.Column("id", sa.Integer(), primary_key=True),
        _user_fk(nullable=False),
        sa.Column("month", sa.String(7), nullable=False),
        sa.Column("count", sa.Integer(), nullable=False),
        sa.UniqueConstraint("user_id", "month", name="uq_ai_usage_user_month"),
    )
    op.create_index("ix_ai_usage_user_id", "ai_usage", ["user_id"])

    op.create_table(
        "split_groups",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(64), nullable=False),
        sa.Column("icon", sa.String(16), nullable=False),
        sa.Column("owner_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("invite_code", sa.String(16), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_split_groups_owner_id", "split_groups", ["owner_id"])
    op.create_index("ix_split_groups_invite_code", "split_groups", ["invite_code"], unique=True)

    op.create_table(
        "split_members",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("group_id", sa.Integer(), sa.ForeignKey("split_groups.id", ondelete="CASCADE"), nullable=False),
        _user_fk(nullable=True, ondelete="SET NULL"),
        sa.Column("name", sa.String(64), nullable=False),
        sa.Column("phone", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.UniqueConstraint("group_id", "user_id", name="uq_split_members_group_user"),
    )
    op.create_index("ix_split_members_group_id", "split_members", ["group_id"])
    op.create_index("ix_split_members_user_id", "split_members", ["user_id"])

    op.create_table(
        "split_expenses",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("group_id", sa.Integer(), sa.ForeignKey("split_groups.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(128), nullable=False),
        sa.Column("amount", sa.Numeric(18, 2), nullable=False),
        sa.Column("currency", sa.String(3), nullable=False),
        sa.Column("paid_by", sa.Integer(), sa.ForeignKey("split_members.id", ondelete="CASCADE"), nullable=False),
        sa.Column("created_by", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("transaction_id", sa.Integer(), sa.ForeignKey("transactions.id", ondelete="SET NULL"), nullable=True),
        sa.Column("occurred_at", sa.DateTime(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_split_expenses_group_id", "split_expenses", ["group_id"])

    op.create_table(
        "split_shares",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("expense_id", sa.Integer(), sa.ForeignKey("split_expenses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("member_id", sa.Integer(), sa.ForeignKey("split_members.id", ondelete="CASCADE"), nullable=False),
        sa.Column("amount", sa.Numeric(18, 2), nullable=False),
        sa.UniqueConstraint("expense_id", "member_id", name="uq_split_shares_expense_member"),
    )
    op.create_index("ix_split_shares_expense_id", "split_shares", ["expense_id"])

    op.create_table(
        "split_payments",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("group_id", sa.Integer(), sa.ForeignKey("split_groups.id", ondelete="CASCADE"), nullable=False),
        sa.Column("from_member", sa.Integer(), sa.ForeignKey("split_members.id", ondelete="CASCADE"), nullable=False),
        sa.Column("to_member", sa.Integer(), sa.ForeignKey("split_members.id", ondelete="CASCADE"), nullable=False),
        sa.Column("amount", sa.Numeric(18, 2), nullable=False),
        sa.Column("created_by", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_split_payments_group_id", "split_payments", ["group_id"])


def downgrade() -> None:
    for table in ("split_payments", "split_shares", "split_expenses", "split_members", "split_groups", "ai_usage",
                  "login_requests", "app_sessions"):
        op.drop_table(table)
    # Telegram ID’siz (faqat ilovadan kirgan) foydalanuvchilar eski sxemaga sig‘maydi.
    op.execute("DELETE FROM users WHERE telegram_user_id IS NULL")
    with op.batch_alter_table("users") as batch:
        batch.drop_index("ix_users_apple_original_tx")
        batch.drop_index("ix_users_apple_sub")
        batch.drop_column("apple_original_tx")
        batch.drop_column("plan_until")
        batch.drop_column("plan")
        batch.drop_column("apple_sub")
        batch.alter_column("telegram_user_id", existing_type=sa.BigInteger(), nullable=False)
