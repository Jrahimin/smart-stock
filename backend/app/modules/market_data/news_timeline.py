"""Scoped announcement history over the same dated notices as the Dashboard."""

from base64 import urlsafe_b64decode, urlsafe_b64encode
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from hashlib import sha256
import json
import re
from typing import Literal
from uuid import UUID
from zoneinfo import ZoneInfo

from pydantic import BaseModel, Field
from sqlalchemy import DateTime, String, case, cast, literal, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import ExchangeCode, MarketEventType
from app.models import MarketEvent, Stock
from app.modules.market_data.news_versions import _sql_day, news_version_pool, recorded_news_eligible
from app.modules.portfolios.portfolio_event_dates import EventKind, project_scheduled_dates

DHAKA_TZ = ZoneInfo("Asia/Dhaka")
DateBasis = Literal["PUBLICATION", "RECORDED_DATE"]
TimelineRange = Literal["recent", "90d", "all"]
NoticeTag = Literal["q1", "q2", "q3", "dividend", "agm", "record_date", "meetings", "trading", "rating", "nav", "other"]
NoticeCategory = Literal["RESULTS", "DIVIDEND", "AGM", "MEETING", "TRADING", "RATING", "NAV", "OTHER"]


class InvalidNewsCursor(ValueError):
    pass


class NoticeScheduleRead(BaseModel):
    kind: EventKind
    date: date


class NoticeRead(BaseModel):
    id: str
    stock_id: UUID | None
    symbol: str | None
    title: str
    body: str | None
    category: NoticeCategory
    quarter: Literal["q1", "q2", "q3"] | None
    date: date
    date_basis: DateBasis
    published_at: datetime | None
    source: str
    source_url: str | None
    scheduled_events: list[NoticeScheduleRead] = Field(default_factory=list)


class NoticePageRead(BaseModel):
    status: Literal["AVAILABLE", "NO_HOLDINGS"]
    items: list[NoticeRead]
    range_start: date | None
    range_end: date
    next_cursor: str | None = None


@dataclass(frozen=True)
class ScopedNotice:
    notice: NoticeRead
    tags: tuple[NoticeTag, ...]
    scheduled_date: date | None = None

    def key(self) -> tuple[str, str, str, str]:
        item = self.notice
        clock = item.published_at.astimezone(timezone.utc).isoformat() if item.published_at else ""
        # A bulletin day without source times has no reliable intraday order.
        # Keep routine NAV notices available below other notices for that day.
        priority = "0" if item.category == "NAV" else "1"
        return item.date.isoformat(), clock, priority, item.id


def _normalized(text: str | None) -> str:
    return " ".join((text or "").casefold().split())


def classify_notice(title: str, body: str | None) -> tuple[NoticeCategory, tuple[NoticeTag, ...]]:
    heading = _normalized(title)
    # Quarterly reports and future disclosure programs often mention the same
    # quarter. Only explicitly titled reports get a Q1/Q2/Q3 results shortcut.
    result = re.match(r"^q([123])\s+(?:financials|financial statements|results)\b", heading)
    if result:
        return "RESULTS", (f"q{result[1]}",)
    agm = bool(re.search(r"\b(?:agm|annual general meeting)\b", heading)
               or re.search(r"\bdate(?:\s*(?:and|&)\s*time)? of (?:the )?(?:agm|annual general meeting)\s*:", _normalized(body)))
    if re.search(r"\bdividend\b", heading):
        return "DIVIDEND", ("dividend", "agm") if agm else ("dividend",)
    if agm:
        return "AGM", ("agm", "meetings")
    if re.search(r"\b(?:board meeting|trustee (?:committee )?meeting|egm|extraordinary general meeting|disclosure program)\b", heading):
        return "MEETING", ("meetings",)
    if re.search(r"\b(?:spot news|record date|price limit open|suspension|resumption)\b", heading):
        return "TRADING", ("trading",)
    if re.search(r"\bcredit rating\b", heading):
        return "RATING", ("rating",)
    if re.match(r"^daily nav\b", heading):
        return "NAV", ("nav",)
    return "OTHER", ("other",)


def _notice_id(*parts) -> str:
    return "notice-" + sha256(json.dumps(parts, default=str, ensure_ascii=False).encode()).hexdigest()[:24]


async def read_scoped_notices(
    session: AsyncSession,
    *,
    exchange: ExchangeCode,
    known_at: datetime,
    stock_ids: list[UUID] | None,
    start_date: date | None = None,
) -> list[ScopedNotice]:
    """None selects the market, a single ID selects a stock, [] selects nothing."""
    if stock_ids == []:
        return []
    today = known_at.astimezone(DHAKA_TZ).date()
    start = start_date or date.min
    pool = news_version_pool(exchange=exchange, start_date=start, end_date=today, known_at=known_at, stock_ids=stock_ids)
    verified = select(
        pool.c.stock_key, pool.c.symbol, pool.c.title, pool.c.summary, pool.c.source, pool.c.source_url,
        pool.c.publication_date.label("date"), pool.c.published_at, pool.c.revision_at,
        case((pool.c.event_type == "EARNINGS_RELEASE", pool.c.scheduled_date)).label("scheduled_date"),
        literal("PUBLICATION").label("date_basis"),
    )
    recorded = select(
        cast(MarketEvent.stock_id, String).label("stock_key"), Stock.symbol, MarketEvent.title, MarketEvent.summary,
        MarketEvent.source, MarketEvent.source_url, MarketEvent.event_date.label("date"),
        literal(None, DateTime(timezone=True)).label("published_at"), MarketEvent.updated_at.label("revision_at"),
        case((MarketEvent.event_type == MarketEventType.EARNINGS_RELEASE,
              _sql_day(MarketEvent.metadata_json["scheduled_date"].astext))).label("scheduled_date"),
        literal("RECORDED_DATE").label("date_basis"),
    ).select_from(MarketEvent).outerjoin(Stock, Stock.id == MarketEvent.stock_id).where(
        recorded_news_eligible(exchange=exchange, known_at=known_at), MarketEvent.event_date >= start,
    )
    if stock_ids is not None:
        recorded = recorded.where(MarketEvent.stock_id.in_(stock_ids))

    deliveries = {}
    for row in (await session.execute(verified.union_all(recorded))).mappings():
        heading, body = _normalized(row["title"]), _normalized(row["summary"])
        key = (
            exchange, row["source"], row["stock_key"], row["date"], row["date_basis"], row["published_at"], heading,
            # Rows without a known issuer can share a generic exchange title.
            body if row["stock_key"] is None else None,
        )
        previous = deliveries.get(key)
        rank = (row["revision_at"], body, row["source_url"] or "")
        if previous is None or rank > previous[0]:
            deliveries[key] = rank, row

    distinct = {}
    for key, (_, row) in deliveries.items():
        identifier = _notice_id(*key)
        heading, body = key[-2], _normalized(row["summary"])
        # Collapse exact copies across providers. Recurring notices keep each
        # day's identity, and a missing body is not evidence of a duplicate.
        match = (row["stock_key"], row["date"], heading, body) if body else (identifier,)
        rank = (row["date_basis"] == "PUBLICATION", bool(row["source_url"]), bool(row["scheduled_date"]), identifier)
        if match in distinct and distinct[match][0] >= rank:
            continue
        category, tags = classify_notice(row["title"], row["summary"])
        distinct[match] = rank, ScopedNotice(
            notice=NoticeRead(
                id=identifier, stock_id=row["stock_key"], symbol=row["symbol"], title=row["title"],
                body=row["summary"], category=category, quarter=tags[0] if category == "RESULTS" else None,
                date=row["date"], date_basis=row["date_basis"], published_at=row["published_at"],
                source=row["source"], source_url=row["source_url"],
            ),
            tags=tags,
            scheduled_date=row["scheduled_date"],
        )
    return sorted((item for _, item in distinct.values()), key=ScopedNotice.key, reverse=True)


def timeline_start(today: date, selected_range: TimelineRange, tags: frozenset[NoticeTag]) -> date | None:
    if selected_range == "all" or tags.intersection({"q1", "q2", "q3"}):
        return None
    return today - timedelta(days=89 if selected_range == "90d" else 29)


def paginate_notices(
    notices: list[ScopedNotice], *, exchange: ExchangeCode, stock_ids: list[UUID] | None,
    query: str | None, tags: frozenset[NoticeTag], start: date | None, today: date, cursor: str | None, limit: int,
    exclude_routine_nav: bool = False,
) -> NoticePageRead:
    words = _normalized(query).split()
    fingerprint = _notice_id(exchange, sorted(map(str, stock_ids)) if stock_ids is not None else None,
                             words, sorted(tags), start, today, exclude_routine_nav)
    after = None
    if cursor:
        try:
            scope, *key = json.loads(urlsafe_b64decode(cursor.encode()))
            if scope != fingerprint or len(key) != 4 or not all(isinstance(value, str) for value in key):
                raise ValueError
            after = tuple(key)
        except (ValueError, TypeError, UnicodeError) as exc:
            raise InvalidNewsCursor("Invalid timeline cursor. Start from the first page.") from exc

    matching = []
    for entry in notices:
        if exclude_routine_nav and "nav" not in tags and entry.notice.category == "NAV":
            continue
        if after and entry.key() >= after:
            continue
        notice = entry.notice
        if words:
            text = _normalized(" ".join(filter(None, [notice.symbol, notice.title, notice.body])))
            if not all(word in text for word in words):
                continue
        if tags and tags.isdisjoint(entry.tags):
            if "record_date" not in tags:
                continue
            record_date = project_scheduled_dates(notice.title, notice.body, entry.scheduled_date).get("RECORD_DATE")
            # A bulletin explicitly titled Record Date may announce a suspension
            # or resumption without including a date the parser can verify.
            if not ((record_date and record_date >= notice.date)
                    or re.match(r"^record date\b", _normalized(notice.title))):
                continue
        matching.append(entry)
        if len(matching) > limit:
            break
    page = matching[:limit]
    next_cursor = (
        urlsafe_b64encode(json.dumps([fingerprint, *page[-1].key()]).encode()).decode()
        if len(matching) > limit else None
    )
    items = []
    for entry in page:
        notice = entry.notice
        scheduled = project_scheduled_dates(notice.title, notice.body, entry.scheduled_date)
        events = [
            NoticeScheduleRead(kind=kind, date=day) for kind, day in sorted(scheduled.items(), key=lambda item: (item[1], item[0]))
            if day >= notice.date
        ]
        items.append(notice.model_copy(update={"scheduled_events": events}))
    return NoticePageRead(
        status="NO_HOLDINGS" if stock_ids == [] else "AVAILABLE", items=items,
        range_start=start, range_end=today, next_cursor=next_cursor,
    )
