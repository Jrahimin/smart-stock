from datetime import date
from uuid import UUID

import pytest

from app.core.enums import ExchangeCode
from app.modules.market_data.news_timeline import (
    InvalidNewsCursor,
    NoticeRead,
    ScopedNotice,
    classify_notice,
    paginate_notices,
    timeline_start,
)


STOCK = UUID("09816339-dbfa-4136-aa82-6bef3f00b382")
TODAY = date(2026, 11, 27)


def notice(identifier, day, title, body=None):
    category, tags = classify_notice(title, body)
    return ScopedNotice(NoticeRead(
        id=identifier, stock_id=STOCK, symbol="BRACBANK", title=title,
        body=body, category=category, quarter=tags[0] if category == "RESULTS" else None,
        date=day, date_basis="RECORDED_DATE", published_at=None,
        source="AMARSTOCK_NEWS_API", source_url=None,
    ), tags)


def test_quarter_shortcut_searches_history_and_only_matches_actual_results():
    assert timeline_start(TODAY, "recent", frozenset({"q3", "dividend"})) is None
    assert timeline_start(TODAY, "recent", frozenset()) == date(2026, 10, 29)
    program = notice("program", date(2026, 11, 10), "Disclosure Program on Q3 Financials")
    recent = notice("newer", date(2026, 10, 28), "Q3 Financials")
    earlier = notice("earlier", date(2025, 10, 29), "Q3 Financial Statements")
    assert program.tags == ("meetings",)
    assert recent.tags == earlier.tags == ("q3",)
    args = dict(exchange=ExchangeCode.DSE, stock_ids=[STOCK], query=" bRaCbAnK ", tags=frozenset({"q3"}),
                start=None, today=TODAY, limit=1)
    page = paginate_notices([program, recent, earlier], cursor=None, **args)
    assert [item.id for item in page.items] == ["newer"]
    assert page.next_cursor
    second = paginate_notices([program, recent, earlier], cursor=page.next_cursor, **args)
    assert [item.id for item in second.items] == ["earlier"]
    assert second.next_cursor is None
    with pytest.raises(InvalidNewsCursor):
        paginate_notices([earlier], cursor=page.next_cursor, **{**args, "stock_ids": None})


def test_dividend_notice_can_match_agm_and_expose_two_separate_scheduled_dates():
    entry = notice(
        "dividend", date(2026, 11, 9), "Dividend Declaration",
        "Date and Time of AGM: December 30, 2026 at 11:00 am. Record Date: 23.11.2026. "
        "Financial statements were for the year ended June 30, 2026.",
    )
    assert entry.tags == ("dividend", "agm")
    page = paginate_notices([entry], exchange=ExchangeCode.DSE, stock_ids=[STOCK],
                            query="fInAnCiAl statements", tags=frozenset({"agm", "dividend"}),
                            start=None, today=TODAY, cursor=None, limit=12)
    assert len(page.items) == 1
    item = page.items[0]
    assert item.date == date(2026, 11, 9)
    assert item.date_basis == "RECORDED_DATE"
    assert item.published_at is None
    assert item.source_url is None
    assert [(event.kind, event.date) for event in item.scheduled_events] == [
        ("RECORD_DATE", date(2026, 11, 23)), ("AGM", date(2026, 12, 30)),
    ]


def test_same_day_recorded_news_leads_nav_without_removing_it_from_the_archive():
    day = date(2026, 11, 10)
    entries = [
        notice("zzz-nav", day, "Daily NAV"),
        notice("aaa-board", day, "Board Meeting schedule"),
        notice("next-day-nav", date(2026, 11, 11), "Daily NAV"),
    ]
    ordered = sorted(entries, key=ScopedNotice.key, reverse=True)
    assert [entry.notice.id for entry in ordered] == ["next-day-nav", "aaa-board", "zzz-nav"]
    args = dict(exchange=ExchangeCode.DSE, stock_ids=[STOCK], query=None, start=None, today=TODAY,
                cursor=None, limit=1, exclude_routine_nav=True)
    default = paginate_notices(ordered, tags=frozenset(), **args)
    assert [entry.id for entry in default.items] == ["aaa-board"]
    assert default.next_cursor is None
    routine = paginate_notices(ordered, tags=frozenset({"nav", "meetings"}), **{**args, "limit": 2})
    assert [entry.id for entry in routine.items] == ["next-day-nav", "aaa-board"]
    assert routine.next_cursor


def test_record_date_filter_includes_scheduled_dates_and_explicit_titles_before_pagination():
    day = date(2026, 11, 10)
    entries = [
        notice("quarter", day, "Q1 Financials", "Recorded on November 10."),
        notice("trading", day, "Spot News", "Trading will be suspended on record date i.e., 15.11.2026."),
        notice("title", day, "Record Date", "Trading will be suspended."),
        notice("historical", day, "Dividend Declaration", "Record Date: 23.10.2026."),
    ]
    entries.sort(key=ScopedNotice.key, reverse=True)
    args = dict(exchange=ExchangeCode.DSE, stock_ids=[STOCK], query=None, start=None, today=TODAY)
    result = paginate_notices(entries, cursor=None, tags=frozenset({"record_date"}), limit=1, **args)
    assert [item.id for item in result.items] == ["trading"]
    assert result.items[0].scheduled_events[0].date == date(2026, 11, 15)
    next_page = paginate_notices(entries, cursor=result.next_cursor, tags=frozenset({"record_date"}), limit=1, **args)
    assert [item.id for item in next_page.items] == ["title"]
    assert not next_page.next_cursor
    combined = paginate_notices(entries, cursor=None, tags=frozenset({"record_date", "q1"}), limit=12, **args)
    assert [item.id for item in combined.items] == ["trading", "title", "quarter"]
