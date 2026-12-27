"""Add the details people keep with a paper: bank, number, note, price paid."""

import sqlalchemy as sa

from alembic import op

revision = "i3v4w5x6y7z8"
down_revision = "h2u3v4w5x6y7"
branch_labels = None
depends_on = None

TABLE = "money_holdings"


def upgrade() -> None:
    for name, length in (("institution", 60), ("account_no", 40), ("note", 200), ("size", 40)):
        op.add_column(TABLE, sa.Column(name, sa.String(length), nullable=False, server_default=""))
    op.add_column(TABLE, sa.Column("cost", sa.Numeric(16, 2)))
    op.add_column(TABLE, sa.Column("auto_renew", sa.Boolean()))
    op.add_column(TABLE, sa.Column("noted_on", sa.Date()))


def downgrade() -> None:
    for name in ("noted_on", "auto_renew", "cost", "size", "note", "account_no", "institution"):
        op.drop_column(TABLE, name)
