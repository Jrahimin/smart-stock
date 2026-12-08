from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from datetime import date, datetime, time
from decimal import Decimal
from statistics import median
from typing import Annotated
from uuid import UUID

from fastapi import Depends
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database_session import get_db_session
from app.core.exception_handlers import ConflictError
from app.core.enums import CorporateActionSubtype, CorporateActionType, DataQualityFlag, ExchangeCode, MarketEventType
from app.modules.mail.portfolio_summary_email_language import parse_app_locale
from app.modules.market_data.news_timeline import DHAKA_TZ, NoticePageRead, NoticeTag, paginate_notices, read_scoped_notices
from app.models import CorporateAction, DailyPrice, DividendEvent, MarketEvent, Stock, User, UserWatchlist
from app.modules.portfolios.portfolio_event_dates import ScheduledEvent, project_scheduled_dates, superseded_dates
from app.modules.portfolios.portfolio_cash import lock_portfolio_cash_owner
from app.modules.portfolios.portfolios_schemas import PortfolioLiquidityRowRead


@dataclass(frozen=True)
class PortfolioItemRecord:
    entry: UserWatchlist
    stock: Stock


@dataclass(frozen=True)
class PortfolioEventRecord:
    stock_id: UUID
    event_type: str
    event_date: date
    title: str
    summary: str | None


class PortfoliosRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def get_cash(self, *, user_id: UUID) -> Decimal:
        return await self.session.scalar(select(User.portfolio_cash_bdt).where(User.id == user_id)) or Decimal("0")

    async def set_cash(self, *, user_id: UUID, amount: Decimal, expected_amount: Decimal) -> Decimal:
        user = await lock_portfolio_cash_owner(self.session, user_id)
        if user.portfolio_cash_bdt != expected_amount:
            raise ConflictError("Portfolio cash has changed")
        user.portfolio_cash_bdt = amount
        await self.session.commit()
        return amount

    async def list_items(
        self,
        *,
        user_id: UUID,
        exchange: ExchangeCode,
    ) -> list[PortfolioItemRecord]:
        statement = (
            select(UserWatchlist, Stock)
            .join(Stock, Stock.id == UserWatchlist.stock_id)
            .where(UserWatchlist.user_id == user_id, Stock.exchange == exchange)
            .order_by(
                UserWatchlist.is_holding.desc(),
                UserWatchlist.created_at.desc(),
                UserWatchlist.id.desc(),
            )
        )
        rows = await self.session.execute(statement)
        return [PortfolioItemRecord(entry=entry, stock=stock) for entry, stock in rows.all()]

    async def list_latest_positive_prices(
        self,
        *,
        stock_ids: list[UUID],
        end_date: date | None,
    ) -> dict[UUID, DailyPrice]:
        if not stock_ids:
            return {}
        latest_dates = (
            select(
                DailyPrice.stock_id.label("stock_id"),
                func.max(DailyPrice.trade_date).label("latest_trade_date"),
            )
            .where(DailyPrice.stock_id.in_(stock_ids), DailyPrice.close_price > 0)
            .group_by(DailyPrice.stock_id)
        )
        if end_date is not None:
            latest_dates = latest_dates.where(DailyPrice.trade_date <= end_date)
        latest = latest_dates.subquery()
        statement = select(DailyPrice).join(
            latest,
            (DailyPrice.stock_id == latest.c.stock_id)
            & (DailyPrice.trade_date == latest.c.latest_trade_date),
        )
        rows = await self.session.scalars(statement)
        return {row.stock_id: row for row in rows.all()}

    async def get_liquidity_rows(
        self,
        *,
        user_id: UUID,
        exchange: ExchangeCode,
        session_dates: list[date],
    ) -> dict[UUID, PortfolioLiquidityRowRead]:
        if not session_dates:
            return {}
        statement = (
            select(DailyPrice.stock_id, DailyPrice.volume, DailyPrice.trade_count, DailyPrice.turnover)
            .join(UserWatchlist, UserWatchlist.stock_id == DailyPrice.stock_id)
            .join(Stock, Stock.id == DailyPrice.stock_id)
            .where(
                UserWatchlist.user_id == user_id,
                UserWatchlist.is_holding.is_(True),
                Stock.exchange == exchange,
                DailyPrice.trade_date.in_(session_dates),
                DailyPrice.data_quality_flag != DataQualityFlag.SUSPICIOUS,
            )
        )
        volumes: dict[UUID, list[Decimal]] = defaultdict(list)
        trading: dict[UUID, list[bool]] = defaultdict(list)
        for stock_id, volume, trade_count, turnover in (await self.session.execute(statement)).all():
            if volume > 0:
                volumes[stock_id].append(Decimal(volume))
                trading[stock_id].append(True)
            elif (trade_count or 0) > 0 or (turnover or 0) > 0:
                trading[stock_id].append(True)
            elif trade_count == 0:
                # Some feeds store missing volume as zero. An explicit zero trade count
                # with no conflicting activity confirms a genuine no-trade session.
                volumes[stock_id].append(Decimal(0))
                trading[stock_id].append(False)

        return {
            stock_id: PortfolioLiquidityRowRead(
                median_volume=median(volumes[stock_id]) if volumes[stock_id] else None,
                volume_observations=len(volumes[stock_id]),
                traded_sessions=sum(observations),
                trading_observations=len(observations),
            )
            for stock_id, observations in trading.items()
        }

    async def list_scheduled_events(
        self,
        *,
        exchange: ExchangeCode,
        stock_ids: list[UUID],
        start_date: date,
        end_date: date,
    ) -> tuple[list[ScheduledEvent], date | None]:
        bulletin_source = "AMARSTOCK_NEWS_API"
        bulletin_date = await self.session.scalar(
            select(func.max(MarketEvent.event_date)).where(
                MarketEvent.exchange == exchange,
                MarketEvent.source == bulletin_source,
                MarketEvent.metadata_json["source_api"].astext == "info/News",
                MarketEvent.event_date <= start_date,
            )
        )
        notices = await read_scoped_notices(
            self.session, exchange=exchange, stock_ids=stock_ids,
            known_at=min(datetime.now(DHAKA_TZ), datetime.combine(start_date, time.max, DHAKA_TZ)),
        )
        actions = await self.session.scalars(select(CorporateAction).where(
            CorporateAction.stock_id.in_(stock_ids),
            CorporateAction.announcement_date <= start_date,
            or_(
                CorporateAction.effective_date.between(start_date, end_date),
                CorporateAction.record_date.between(start_date, end_date),
            ),
        ))
        dividends = await self.session.scalars(select(DividendEvent).where(
            DividendEvent.stock_id.in_(stock_ids),
            DividendEvent.declaration_date <= start_date,
            or_(
                DividendEvent.record_date.between(start_date, end_date),
                DividendEvent.ex_dividend_date.between(start_date, end_date),
                DividendEvent.payment_date.between(start_date, end_date),
            ),
        ))

        records = []
        withdrawn = {}
        for candidate in notices:
            notice = candidate.notice
            if notice.stock_id is None:
                continue
            parsed = project_scheduled_dates(notice.title, notice.body, candidate.scheduled_date)
            for kind, day in superseded_dates(notice.title, notice.body, parsed):
                key = (notice.stock_id, kind, day)
                withdrawn[key] = max(withdrawn.get(key, notice.date), notice.date)
            records.extend(
                ScheduledEvent(
                    notice.stock_id, kind, day, notice.date, notice.source_url,
                    notice.title, notice.body, notice.id, notice.date_basis,
                )
                for kind, day in parsed.items()
            )

        for action in actions.all():
            kind = {
                CorporateActionSubtype.AGM: "AGM",
                CorporateActionSubtype.EGM: "EGM",
            }.get(action.action_subtype, "BOARD_MEETING" if action.action_type == CorporateActionType.MEETING else "CORPORATE_ACTION")
            url = (action.metadata_json or {}).get("source_url")
            source_url = url if isinstance(url, str) else None
            records.append(ScheduledEvent(action.stock_id, kind, action.effective_date, action.announcement_date, source_url))
            if action.record_date:
                records.append(ScheduledEvent(action.stock_id, "RECORD_DATE", action.record_date, action.announcement_date, source_url))

        for dividend in dividends.all():
            url = (dividend.metadata_json or {}).get("source_url")
            source_url = url if isinstance(url, str) else None
            for kind, day in (
                ("RECORD_DATE", dividend.record_date),
                ("EX_DIVIDEND", dividend.ex_dividend_date),
                ("DIVIDEND_PAYMENT", dividend.payment_date),
            ):
                if day:
                    records.append(ScheduledEvent(dividend.stock_id, kind, day, dividend.declaration_date, source_url))

        distinct = {}
        for event in records:
            key = (event.stock_id, event.kind, event.day)
            if not start_date <= event.day <= end_date or event.announced_on > event.day:
                continue
            if key in withdrawn and withdrawn[key] >= event.announced_on:
                continue
            previous = distinct.get(key)
            if previous is None or (event.announced_on, bool(event.announcement), bool(event.source_url)) > (
                previous.announced_on, bool(previous.announcement), bool(previous.source_url)
            ):
                distinct[key] = event
        return list(distinct.values()), bulletin_date

    async def get_news_timeline(
        self, *, user_id: UUID, exchange: ExchangeCode, query: str | None, tags: frozenset[NoticeTag],
        start: date | None, known_at: datetime, cursor: str | None, limit: int, ticker: str | None = None,
    ) -> NoticePageRead:
        owned = (await self.session.execute(
            select(UserWatchlist.stock_id, Stock.symbol).join(Stock, Stock.id == UserWatchlist.stock_id)
            .where(UserWatchlist.user_id == user_id, UserWatchlist.is_holding.is_(True), Stock.exchange == exchange)
        )).all()
        selected = [stock_id for stock_id, symbol in owned if ticker is None or symbol == ticker]
        notices = await read_scoped_notices(
            self.session, exchange=exchange, known_at=known_at, stock_ids=selected, start_date=start,
        )
        page = paginate_notices(
            notices, exchange=exchange, stock_ids=selected, query=query, tags=tags, start=start,
            today=known_at.astimezone(DHAKA_TZ).date(), cursor=cursor, limit=limit, exclude_routine_nav=True,
        )
        if owned and not selected:
            page.status = "AVAILABLE"
        return page

    async def list_relevant_events(
        self,
        *,
        stock_ids: list[UUID],
        start_date: date,
        end_date: date,
    ) -> dict[UUID, list[PortfolioEventRecord]]:
        if not stock_ids:
            return {}
        records: list[PortfolioEventRecord] = []
        important_types = (
            MarketEventType.BOARD_MEETING,
            MarketEventType.EARNINGS_RELEASE,
            MarketEventType.DISCLOSURE,
            MarketEventType.REGULATORY,
        )
        market_rows = await self.session.scalars(
            select(MarketEvent).where(
                MarketEvent.stock_id.in_(stock_ids),
                MarketEvent.event_type.in_(important_types),
                MarketEvent.event_date.between(start_date, end_date),
            )
        )
        for event in market_rows.all():
            if event.stock_id is not None:
                records.append(
                    PortfolioEventRecord(
                        stock_id=event.stock_id,
                        event_type=event.event_type.value,
                        event_date=event.event_date,
                        title=event.title,
                        summary=event.summary,
                    )
                )
        action_rows = await self.session.scalars(
            select(CorporateAction).where(
                CorporateAction.stock_id.in_(stock_ids),
                or_(
                    CorporateAction.announcement_date.between(start_date, end_date),
                    CorporateAction.effective_date.between(start_date, end_date),
                ),
            )
        )
        for action in action_rows.all():
            records.append(
                PortfolioEventRecord(
                    stock_id=action.stock_id,
                    event_type=f"{action.action_type.value}:{action.action_subtype.value}",
                    event_date=action.effective_date,
                    title=(
                        action.description or action.action_subtype.value.replace("_", " ").title()
                    ),
                    summary=action.description,
                )
            )
        dividend_rows = await self.session.scalars(
            select(DividendEvent).where(
                DividendEvent.stock_id.in_(stock_ids),
                or_(
                    DividendEvent.declaration_date.between(start_date, end_date),
                    DividendEvent.record_date.between(start_date, end_date),
                    DividendEvent.ex_dividend_date.between(start_date, end_date),
                ),
            )
        )
        for dividend in dividend_rows.all():
            records.append(
                PortfolioEventRecord(
                    stock_id=dividend.stock_id,
                    event_type="DIVIDEND",
                    event_date=dividend.record_date or dividend.declaration_date,
                    title=f"{dividend.dividend_type.value.title()} dividend",
                    summary=f"Status: {dividend.status.value}",
                )
            )
        grouped: dict[UUID, list[PortfolioEventRecord]] = {}
        for record in sorted(records, key=lambda item: item.event_date, reverse=True):
            grouped.setdefault(record.stock_id, []).append(record)
        return grouped

    async def get_email_preference(self, *, user_id: UUID) -> tuple[bool, str]:
        statement = select(
            User.portfolio_daily_summary_email_enabled,
            User.preferred_locale,
        ).where(User.id == user_id)
        row = await self.session.execute(statement)
        result = row.one_or_none()
        if result is None:
            return False, parse_app_locale(None)
        enabled, locale = result
        return bool(enabled), parse_app_locale(locale)

    async def set_email_preference(
        self,
        *,
        user_id: UUID,
        enabled: bool,
        locale: str | None = None,
    ) -> tuple[bool, str]:
        user = await self.session.get(User, user_id)
        if user is None:
            return False, parse_app_locale(None)
        user.portfolio_daily_summary_email_enabled = enabled
        if locale is not None:
            user.preferred_locale = parse_app_locale(locale)
        await self.session.commit()
        return user.portfolio_daily_summary_email_enabled, parse_app_locale(user.preferred_locale)

    async def list_users_with_daily_summary_enabled(self) -> list[User]:
        rows = await self.session.scalars(
            select(User).where(
                User.portfolio_daily_summary_email_enabled.is_(True),
                User.is_active.is_(True),
                User.deleted_at.is_(None),
            )
        )
        return list(rows.all())


def get_portfolios_repository(
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> PortfoliosRepository:
    return PortfoliosRepository(session)
