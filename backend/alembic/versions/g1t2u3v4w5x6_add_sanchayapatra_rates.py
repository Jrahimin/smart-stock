"""Add admin-managed sanchayapatra rates with drafts, publication and history."""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "g1t2u3v4w5x6"
down_revision = "f0s1t2u3v4w5"
branch_labels = None
depends_on = None

TABLE = "sanchayapatra_rate_revisions"


def upgrade() -> None:
    uuid = postgresql.UUID(as_uuid=True)
    moment = sa.DateTime(timezone=True)
    op.create_table(
        TABLE,
        sa.Column("id", uuid, primary_key=True),
        sa.Column("revision_number", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("effective_from", sa.Date(), nullable=False),
        sa.Column("effective_to", sa.Date(), nullable=False),
        sa.Column("payload_schema_version", sa.Integer(), nullable=False),
        sa.Column("payload", postgresql.JSONB(), nullable=False),
        sa.Column("content_hash", sa.String(64), nullable=False),
        sa.Column("edit_version", sa.Integer(), nullable=False),
        sa.Column("created_by_user_id", uuid),
        sa.Column("updated_by_user_id", uuid),
        sa.Column("published_by_user_id", uuid),
        sa.Column("published_at", moment),
        sa.Column("change_reason", sa.String(500)),
        sa.Column("discarded_by_user_id", uuid),
        sa.Column("discarded_at", moment),
        sa.Column("discard_reason", sa.String(500)),
        sa.Column("copied_from_revision_id", uuid, sa.ForeignKey(f"{TABLE}.id")),
        sa.Column("replaces_revision_id", uuid, sa.ForeignKey(f"{TABLE}.id")),
        sa.Column("created_at", moment, nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", moment, nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("revision_number", name="uq_sanchayapatra_rate_revision_number"),
        sa.CheckConstraint(
            "status IN ('draft', 'published', 'superseded', 'discarded')",
            name=op.f(f"ck_{TABLE}_status"),
        ),
        sa.CheckConstraint("effective_from <= effective_to", name=op.f(f"ck_{TABLE}_period")),
        sa.CheckConstraint(
            "(status IN ('published', 'superseded')) = (published_at IS NOT NULL "
            "AND published_by_user_id IS NOT NULL AND change_reason IS NOT NULL)",
            name=op.f(f"ck_{TABLE}_publication"),
        ),
        sa.CheckConstraint(
            "(status = 'discarded') = (discarded_at IS NOT NULL "
            "AND discarded_by_user_id IS NOT NULL AND discard_reason IS NOT NULL)",
            name=op.f(f"ck_{TABLE}_discard"),
        ),
        # A purchase date can never match two published rates.
        postgresql.ExcludeConstraint(
            (sa.text("daterange(effective_from, effective_to, '[]')"), "&&"),
            where=sa.text("status = 'published'"),
            using="gist",
            name="ex_sanchayapatra_rate_published_period",
        ),
    )
    op.create_index(
        "uq_sanchayapatra_rate_draft",
        TABLE,
        ["status"],
        unique=True,
        postgresql_where=sa.text("status = 'draft'"),
    )


def downgrade() -> None:
    op.drop_table(TABLE)
