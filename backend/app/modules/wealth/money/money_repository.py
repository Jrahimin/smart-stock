from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import MoneyEmailLog, MoneyEvent, MoneyHolding, MoneySettings, User


class MoneyRepository:
    """Every query takes the owner's id."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def holdings(self, user_id: UUID, *, for_update: bool = False) -> list[MoneyHolding]:
        statement = (
            select(MoneyHolding)
            .where(MoneyHolding.user_id == user_id)
            .order_by(MoneyHolding.created_at, MoneyHolding.id)
        )
        if for_update:
            statement = statement.with_for_update()
        return list(await self.session.scalars(statement.execution_options(populate_existing=True)))

    async def events(self, user_id: UUID) -> list[MoneyEvent]:
        return list(
            await self.session.scalars(
                select(MoneyEvent)
                .join(MoneyHolding, MoneyHolding.id == MoneyEvent.holding_id)
                .where(MoneyHolding.user_id == user_id)
                .execution_options(populate_existing=True)
            )
        )

    async def lock_settings(self, user_id: UUID) -> MoneySettings:
        """The owner's one settings row; also makes two changes at once wait for each other."""
        await self.session.execute(
            insert(MoneySettings).values(user_id=user_id).on_conflict_do_nothing()
        )
        return (
            await self.session.scalars(
                select(MoneySettings).where(MoneySettings.user_id == user_id).with_for_update()
            )
        ).one()

    async def settings(self, user_id: UUID) -> MoneySettings | None:
        return await self.session.get(MoneySettings, user_id)

    async def taken_by_others(self, ids: set[UUID], user_id: UUID) -> bool:
        if not ids:
            return False
        return await self.session.scalar(
            select(MoneyHolding.id)
            .where(MoneyHolding.id.in_(ids), MoneyHolding.user_id != user_id)
            .limit(1)
        ) is not None

    async def save_events(self, rows: list[dict]) -> None:
        if not rows:
            return
        statement = insert(MoneyEvent)
        fields = ("status", "happened_on", "amount", "recorded_at")
        await self.session.execute(
            statement.on_conflict_do_update(
                index_elements=[MoneyEvent.holding_id, MoneyEvent.key],
                set_={name: statement.excluded[name] for name in fields},
            ),
            rows,
        )

    async def delete_event(self, holding_id: UUID, key: str) -> None:
        await self.session.execute(
            delete(MoneyEvent).where(MoneyEvent.holding_id == holding_id, MoneyEvent.key == key)
        )

    async def delete_holdings(self, user_id: UUID, ids: list[UUID] | None = None) -> None:
        statement = delete(MoneyHolding).where(MoneyHolding.user_id == user_id)
        await self.session.execute(statement if ids is None else statement.where(MoneyHolding.id.in_(ids)))

    async def delete_settings(self, user_id: UUID) -> None:
        await self.session.execute(delete(MoneySettings).where(MoneySettings.user_id == user_id))

    async def email_readers(self) -> list[User]:
        """People who asked for emails and whose address is proven to be theirs."""
        return list(
            await self.session.scalars(
                select(User)
                .join(MoneySettings, MoneySettings.user_id == User.id)
                .where(
                    MoneySettings.emails.is_(True),
                    User.is_active.is_(True),
                    User.deleted_at.is_(None),
                    User.email_verified_at.is_not(None),
                )
                .order_by(User.id)
            )
        )

    async def claim_email(self, user_id: UUID, key: str) -> bool:
        """True for the first caller only, so one message is never sent twice."""
        result = await self.session.execute(
            insert(MoneyEmailLog).values(user_id=user_id, key=key).on_conflict_do_nothing()
        )
        return result.rowcount == 1

    async def release_email(self, user_id: UUID, key: str) -> None:
        await self.session.execute(
            delete(MoneyEmailLog).where(MoneyEmailLog.user_id == user_id, MoneyEmailLog.key == key)
        )
