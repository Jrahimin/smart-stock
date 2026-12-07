from dataclasses import asdict
from datetime import date, datetime, timedelta

from sqlalchemy import and_, column, func, or_, select, true, update, values
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.core.enums import DataQualityFlag, ExchangeCode
from app.models import DailyMarketSummary, GlobalAsset, GlobalPrice, GlobalSyncWindow
from app.modules.global_markets.catalog import LOCAL_GOLD_QUALITY, Asset
from app.modules.global_markets.schemas import IndexObservation, Observation


class MarketRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def latest_ohlc_ingestion(self, slugs: list[str]) -> dict[str, datetime]:
        rows = await self.session.execute(
            select(GlobalPrice.asset, func.max(GlobalPrice.ingested_at))
            .where(GlobalPrice.asset.in_(slugs), GlobalPrice.kind == "daily", GlobalPrice.quality == "ohlc")
            .group_by(GlobalPrice.asset)
        )
        return {slug: timestamp for slug, timestamp in rows}

    async def dsex_observations(self, start: date, end: date) -> list[IndexObservation]:
        summary = DailyMarketSummary
        stmt = (
            select(summary.trade_date, summary.index_close)
            .where(
                summary.exchange == ExchangeCode.DSE,
                summary.index_name == "DSEX",
                summary.trade_date.between(start, end),
                summary.index_close > 0,
                summary.is_finalized.is_(True),
                summary.has_suspicious_prices.is_(False),
                summary.data_quality_flag == DataQualityFlag.OK,
            )
            .order_by(summary.trade_date)
        )
        return [
            IndexObservation(date=day, value=value)
            for day, value in await self.session.execute(stmt)
        ]

    async def first_observation(self, slug: str) -> datetime | None:
        return await self.session.scalar(
            select(func.min(GlobalPrice.period_at)).where(GlobalPrice.asset == slug)
        )

    async def has_prices(self, slug: str) -> bool:
        return (
            await self.session.scalar(
                select(GlobalPrice.asset).where(GlobalPrice.asset == slug).limit(1)
            )
            is not None
        )

    async def ohlc_periods(self, slug: str, start: datetime, end: datetime) -> set[datetime]:
        return set(
            await self.session.scalars(
                select(GlobalPrice.period_at).where(
                    GlobalPrice.asset == slug,
                    GlobalPrice.kind == "daily",
                    GlobalPrice.quality == "ohlc",
                    GlobalPrice.period_at.between(start, end),
                )
            )
        )

    async def daily_periods(self, slug: str, start: datetime, end: datetime) -> set[datetime]:
        return set(await self.session.scalars(select(GlobalPrice.period_at).where(
            GlobalPrice.asset == slug, GlobalPrice.kind == "daily",
            GlobalPrice.period_at.between(start, end),
            GlobalPrice.quality.in_(("daily_average", "ohlc")),
        )))

    async def deferred_channels(self, prefix: str, now: datetime) -> set[str]:
        return set(
            await self.session.scalars(
                select(GlobalSyncWindow.channel).where(
                    GlobalSyncWindow.channel.startswith(prefix), GlobalSyncWindow.next_at > now
                )
            )
        )

    async def lock_assets(self, slugs: list[str]) -> None:
        await self.session.execute(
            select(GlobalAsset.slug)
            .where(GlobalAsset.slug.in_(slugs))
            .order_by(GlobalAsset.slug)
            .with_for_update()
        )

    async def register(self, assets: list[Asset]) -> None:
        if assets:
            stmt = insert(GlobalAsset).values(
                [asdict(a) for a in sorted(assets, key=lambda a: a.slug)]
            )
            metadata = {
                c: getattr(stmt.excluded, c)
                for c in ("symbol", "category", "currency", "unit", "provider")
            }
            await self.session.execute(
                stmt.on_conflict_do_update(
                    index_elements=["slug"],
                    set_=metadata,
                    where=or_(
                        *(getattr(GlobalAsset, k).is_distinct_from(v) for k, v in metadata.items())
                    ),
                )
            )

    async def save(self, rows: list[Observation]) -> None:
        if not rows:
            return
        stmt = insert(GlobalPrice).values([r.model_dump() for r in rows])
        changes = {
            c.name: getattr(stmt.excluded, c.name)
            for c in GlobalPrice.__table__.columns
            if not c.primary_key and c.name != "ingested_at"
        }
        await self.session.execute(
            stmt.on_conflict_do_update(
                index_elements=["asset", "kind", "period_at"],
                set_={**changes, "ingested_at": func.now()},
                where=and_(
                    stmt.excluded.source_at >= GlobalPrice.source_at,
                    or_(GlobalPrice.quality != "ohlc", stmt.excluded.quality == "ohlc"),
                    or_(*(getattr(GlobalPrice, k).is_distinct_from(v) for k, v in changes.items())),
                ),
            )
        )

    async def claim(self, asset: str, now: datetime, interval: timedelta) -> bool:
        stmt = (
            update(GlobalAsset)
            .where(
                GlobalAsset.slug == asset,
                or_(GlobalAsset.retry_at.is_(None), GlobalAsset.retry_at <= now),
            )
            .values(last_attempt_at=now, retry_at=now + interval)
            .returning(GlobalAsset.slug)
        )
        return (await self.session.scalar(stmt)) is not None

    async def finish(
        self, slug: str, now: datetime, *, error: str | None = None, retry=None, attempted=False
    ):
        values = {"last_error": error}
        if attempted:
            values["last_attempt_at"] = now
        if error is None:
            values["last_success_at"] = now
        if retry is not None:
            values["retry_at"] = retry
        await self.session.execute(
            update(GlobalAsset).where(GlobalAsset.slug == slug).values(**values)
        )

    async def reserve(self, channel: str, now: datetime, seconds: int) -> bool:
        stmt = insert(GlobalSyncWindow).values(
            channel=channel, next_at=now + timedelta(seconds=seconds)
        )
        return (
            await self.session.scalar(
                stmt.on_conflict_do_update(
                    index_elements=["channel"],
                    set_={"next_at": stmt.excluded.next_at},
                    where=GlobalSyncWindow.next_at <= now,
                ).returning(GlobalSyncWindow.channel)
            )
            is not None
        )

    async def postpone(self, channel: str, until: datetime) -> None:
        stmt = insert(GlobalSyncWindow).values(channel=channel, next_at=until)
        await self.session.execute(
            stmt.on_conflict_do_update(
                index_elements=["channel"],
                set_={"next_at": func.greatest(GlobalSyncWindow.next_at, stmt.excluded.next_at)},
            )
        )

    async def recent(self, slugs: list[str], now: datetime) -> list[GlobalPrice]:
        # A bounded indexed scan per instrument and observation type, even after years of ingestion.
        kinds = values(column("kind"), name="kinds").data([("quote",), ("daily",), ("event",)])
        limited = (
            select(GlobalPrice)
            .where(
                GlobalPrice.asset == GlobalAsset.slug,
                GlobalPrice.kind == kinds.c.kind,
                GlobalPrice.period_at <= now,
            )
            .order_by(GlobalPrice.period_at.desc())
            .limit(12)
            .correlate(GlobalAsset, kinds)
            .lateral()
        )
        price = aliased(GlobalPrice, limited)
        stmt = (
            select(price)
            .select_from(GlobalAsset)
            .join(kinds, true())
            .join(limited, true())
            .where(GlobalAsset.slug.in_(slugs))
        )
        return list(await self.session.scalars(stmt))

    async def records(self, slug: str, start: datetime, end: datetime) -> list[GlobalPrice]:
        return list(
            await self.session.scalars(
                select(GlobalPrice)
                .where(GlobalPrice.asset == slug, GlobalPrice.period_at.between(start, end))
                .order_by(GlobalPrice.period_at)
            )
        )

    async def prior_event(self, slug: str, start: datetime) -> GlobalPrice | None:
        return await self.session.scalar(
            select(GlobalPrice)
            .where(
                GlobalPrice.asset == slug,
                or_(
                    GlobalPrice.kind.in_(["event", "daily"]),
                    GlobalPrice.quality == LOCAL_GOLD_QUALITY,
                ),
                GlobalPrice.period_at < start,
            )
            .order_by(GlobalPrice.period_at.desc(), (GlobalPrice.kind == "event").desc())
            .limit(1)
        )

    async def assets(self, slugs: list[str]) -> list[GlobalAsset]:
        return list(
            await self.session.scalars(select(GlobalAsset).where(GlobalAsset.slug.in_(slugs)))
        )

    async def health(self, slugs: list[str]):
        coverage = (
            select(
                GlobalPrice.asset,
                func.count().label("count"),
                func.count().filter(GlobalPrice.kind == "daily").label("daily"),
                func.count().filter(GlobalPrice.kind == "quote").label("samples"),
                func.count().filter(GlobalPrice.kind == "event").label("events"),
                func.max(GlobalPrice.period_at)
                .filter(GlobalPrice.quality == "ohlc")
                .label("last_bar"),
                func.max(GlobalPrice.source_at)
                .filter(GlobalPrice.kind == "quote")
                .label("last_spot"),
                func.min(GlobalPrice.source_at).label("first"),
                func.max(GlobalPrice.source_at).label("last"),
            )
            .where(GlobalPrice.asset.in_(slugs))
            .group_by(GlobalPrice.asset)
            .subquery()
        )
        return (
            await self.session.execute(
                select(
                    GlobalAsset,
                    coverage.c.count,
                    coverage.c.first,
                    coverage.c.last,
                    coverage.c.daily,
                    coverage.c.samples,
                    coverage.c.events,
                    coverage.c.last_bar,
                    coverage.c.last_spot,
                )
                .outerjoin(coverage, coverage.c.asset == GlobalAsset.slug)
                .where(GlobalAsset.slug.in_(slugs))
            )
        ).all()
