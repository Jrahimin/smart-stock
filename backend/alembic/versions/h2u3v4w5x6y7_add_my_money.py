"""Add My Money: papers, answers, settings and the email log."""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "h2u3v4w5x6y7"
down_revision = "g1t2u3v4w5x6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    uuid = postgresql.UUID(as_uuid=True)
    moment = sa.DateTime(timezone=True)
    money = sa.Numeric(16, 2)
    owner = sa.ForeignKey("users.id", ondelete="CASCADE")
    no = sa.text("false")
    op.create_table(
        "money_holdings",
        sa.Column("id", uuid, primary_key=True),
        sa.Column("user_id", uuid, owner, nullable=False),
        sa.Column("type", sa.String(16), nullable=False),
        sa.Column("name", sa.String(40), nullable=False, server_default=""),
        sa.Column("amount", money),
        sa.Column("balance", money),
        sa.Column("start_on", sa.Date()),
        sa.Column("start_approx", sa.Boolean(), nullable=False, server_default=no),
        sa.Column("months", sa.Integer()),
        sa.Column("annual_rate", sa.Numeric(7, 4)),
        sa.Column("promised_total", money),
        sa.Column("tax_rate", sa.Numeric(5, 2), nullable=False, server_default=sa.text("10")),
        sa.Column("payout_months", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("certificate_type", sa.String(32)),
        sa.Column("gold_ana", sa.Numeric(10, 2)),
        sa.Column("gold_purity", sa.String(4), nullable=False, server_default="22k"),
        sa.Column("from_portfolio", sa.Boolean(), nullable=False, server_default=no),
        sa.Column("checked_at", moment),
        sa.Column("added_on", sa.Date(), nullable=False),
        sa.Column("past_unchecked", sa.Boolean(), nullable=False, server_default=no),
        sa.Column("renewed_from_id", uuid),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("created_at", moment, nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", moment, nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint(
            "type IN ('dps','fdr','sanchayapatra','loan','cash','gold','stock','property','other')",
            name=op.f("ck_money_holdings_type"),
        ),
        sa.CheckConstraint("amount >= 0 AND balance >= 0", name=op.f("ck_money_holdings_amounts")),
        sa.CheckConstraint("months BETWEEN 1 AND 480", name=op.f("ck_money_holdings_months")),
    )
    op.create_index("ix_money_holdings_user_id", "money_holdings", ["user_id"])
    op.create_table(
        "money_events",
        sa.Column(
            "holding_id", uuid, sa.ForeignKey("money_holdings.id", ondelete="CASCADE"), primary_key=True
        ),
        sa.Column("key", sa.String(24), primary_key=True),
        sa.Column("status", sa.String(8), nullable=False),
        sa.Column("happened_on", sa.Date(), nullable=False),
        sa.Column("amount", money, nullable=False),
        sa.Column("recorded_at", moment, nullable=False),
        sa.CheckConstraint("status IN ('ok','no','later')", name=op.f("ck_money_events_status")),
        sa.CheckConstraint("amount >= 0", name=op.f("ck_money_events_amount")),
    )
    op.create_table(
        "money_settings",
        sa.Column("user_id", uuid, sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("emails", sa.Boolean(), nullable=False, server_default=no),
        sa.Column("places", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'")),
    )
    op.create_table(
        "money_email_log",
        sa.Column("user_id", uuid, sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("key", sa.String(64), primary_key=True),
        sa.Column("sent_at", moment, nullable=False, server_default=sa.func.now()),
    )


def downgrade() -> None:
    for table in ("money_email_log", "money_settings", "money_events", "money_holdings"):
        op.drop_table(table)
