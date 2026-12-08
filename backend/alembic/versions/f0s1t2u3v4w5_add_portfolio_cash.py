"""Add one current portfolio cash balance per user."""

import sqlalchemy as sa
from alembic import op

revision = "f0s1t2u3v4w5"
down_revision = "e9r0s1t2u3v4"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("portfolio_cash_bdt", sa.Numeric(16, 2), server_default="0", nullable=False))
    op.create_check_constraint("ck_users_portfolio_cash_nonnegative", "users", "portfolio_cash_bdt >= 0")


def downgrade() -> None:
    op.drop_constraint("ck_users_portfolio_cash_nonnegative", "users", type_="check")
    op.drop_column("users", "portfolio_cash_bdt")
