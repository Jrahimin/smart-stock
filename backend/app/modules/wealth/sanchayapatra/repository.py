from datetime import date
from uuid import UUID

from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import SanchayapatraRateRevision as Revision

# One writer at a time, also for the first draft, when there is no row to lock.
_LOCK_KEY = 7_214_553_190_442


class SanchayapatraRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def lock(self) -> None:
        await self.session.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": _LOCK_KEY})

    async def get(self, revision_id: UUID, *, for_update: bool = False) -> Revision | None:
        statement = select(Revision).where(Revision.id == revision_id)
        if for_update:
            statement = statement.with_for_update()
        return await self.session.scalar(statement.execution_options(populate_existing=True))

    async def all(self) -> list[Revision]:
        rows = await self.session.scalars(select(Revision).order_by(Revision.revision_number.desc()))
        return list(rows)

    async def draft(self) -> Revision | None:
        return await self.session.scalar(select(Revision).where(Revision.status == "draft"))

    async def published(self) -> list[Revision]:
        """Newest period first."""
        rows = await self.session.scalars(
            select(Revision)
            .where(Revision.status == "published")
            .order_by(Revision.effective_from.desc())
        )
        return list(rows)

    async def covering(self, day: date) -> Revision | None:
        return await self.session.scalar(
            select(Revision).where(
                Revision.status == "published",
                Revision.effective_from <= day,
                Revision.effective_to >= day,
            )
        )

    async def latest_started(self, day: date) -> Revision | None:
        return await self.session.scalar(
            select(Revision)
            .where(Revision.status == "published", Revision.effective_from <= day)
            .order_by(Revision.effective_from.desc())
            .limit(1)
        )

    async def earliest_date(self) -> date | None:
        return await self.session.scalar(
            select(func.min(Revision.effective_from)).where(Revision.status == "published")
        )

    async def next_number(self) -> int:
        return (await self.session.scalar(select(func.max(Revision.revision_number))) or 0) + 1

    def add(self, row: Revision) -> None:
        self.session.add(row)
