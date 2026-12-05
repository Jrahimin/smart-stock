"""Independent global market instruments, observations and request budgets."""

import sqlalchemy as sa

from alembic import op

revision = "d8q9r0s1t2u3"
down_revision = "c7p8q9r0s1t2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    stamp = sa.DateTime(timezone=True)
    amount = sa.Numeric(24, 8)
    op.create_table(
        "global_assets",
        sa.Column("slug", sa.String(40), primary_key=True),
        *[
            sa.Column(name, sa.String(size), nullable=False)
            for name, size in (
                ("symbol", 24),
                ("category", 16),
                ("currency", 3),
                ("unit", 16),
                ("provider", 80),
            )
        ],
        sa.Column("last_success_at", stamp),
        sa.Column("last_attempt_at", stamp),
        sa.Column("retry_at", stamp),
        sa.Column("last_error", sa.String(120)),
    )
    op.create_table(
        "global_asset_prices",
        sa.Column("asset", sa.String(40), sa.ForeignKey("global_assets.slug"), primary_key=True),
        sa.Column("kind", sa.String(8), primary_key=True),
        sa.Column("period_at", stamp, primary_key=True),
        sa.Column("source_at", stamp, nullable=False),
        sa.Column("ingested_at", stamp, nullable=False, server_default=sa.func.now()),
        sa.Column("price", amount, nullable=False),
        *[sa.Column(name, amount) for name in ("open", "high", "low")],
        sa.Column("volume", sa.Numeric(30, 8)),
        sa.Column("provider", sa.String(80), nullable=False),
        sa.Column("quality", sa.String(16), nullable=False),
        sa.Column("source_url", sa.String(512), nullable=False),
        sa.Column("vat", sa.String(16)),
        sa.CheckConstraint("price > 0", name="positive_price"),
        sa.CheckConstraint("kind IN ('quote','daily','event')", name="observation_kind"),
        sa.CheckConstraint("volume IS NULL OR volume >= 0", name="nonnegative_volume"),
        sa.CheckConstraint(
            "(open IS NULL AND high IS NULL AND low IS NULL) OR "
            "(open IS NOT NULL AND high IS NOT NULL AND low IS NOT NULL AND "
            "low > 0 AND low <= least(open,price) AND high >= greatest(open,price))",
            name="valid_bar",
        ),
    )
    op.create_table(
        "global_market_sync_windows",
        sa.Column("channel", sa.String(40), primary_key=True),
        sa.Column("next_at", stamp, nullable=False),
    )


def downgrade() -> None:
    op.drop_table("global_market_sync_windows")
    op.drop_table("global_asset_prices")
    op.drop_table("global_assets")
