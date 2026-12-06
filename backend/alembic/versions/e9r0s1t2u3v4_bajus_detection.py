"""Retain the latest observed BAJUS document independently of verification failures."""

import sqlalchemy as sa
from alembic import op

revision = "e9r0s1t2u3v4"
down_revision = "d8q9r0s1t2u3"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("global_assets", sa.Column("detected_notice_url", sa.Text()))
    op.add_column("global_assets", sa.Column("detected_notice_at", sa.DateTime(timezone=True)))
    op.add_column("global_assets", sa.Column("detected_rate", sa.Numeric(24, 8)))
    op.add_column(
        "global_assets",
        sa.Column("notice_pending", sa.Boolean(), nullable=False, server_default=sa.false()),
    )


def downgrade() -> None:
    for name in ("notice_pending", "detected_rate", "detected_notice_at", "detected_notice_url"):
        op.drop_column("global_assets", name)
