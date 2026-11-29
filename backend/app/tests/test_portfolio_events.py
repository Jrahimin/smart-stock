import asyncio
from datetime import date
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

from app.core.enums import ExchangeCode, MarketEventType
from app.models import MarketEvent
from app.modules.portfolios.portfolio_event_dates import ScheduledEvent, project_market_notice, superseded_market_dates
from app.modules.portfolios.portfolios_service import PortfoliosService


def test_portfolio_schedule_uses_actual_dates_and_ignores_accounting_periods():
    notice = MarketEvent(
        stock_id=uuid4(), event_date=date(2026, 7, 21), event_type=MarketEventType.BOARD_MEETING,
        title="Board Meeting schedule under LR 16(1)",
        summary="A meeting of the Board of Directors will be held on July 27, 2026 at 3:00 pm "
        "to consider financial statements for the period ended June 30, 2026.",
    )
    events = project_market_notice(notice)
    assert [(event.kind, event.day) for event in events] == [("BOARD_MEETING", date(2026, 7, 27))]
    notice.title = "Revised AGM Date and Time and Re-fixed Record Date"
    notice.summary = "Revised Date and Time of AGM: July 29, 2026; Re-fixed Record Date: 28.07.2026."
    assert [(event.kind, event.day) for event in project_market_notice(notice)] == [
        ("AGM", date(2026, 7, 29)), ("RECORD_DATE", date(2026, 7, 28)),
    ]
    notice.summary = "Date and time of AGM and Record Date will be announced later."
    assert project_market_notice(notice) == []
    notice.title = "Disclosure Program on audited financial statements"
    notice.summary = (
        "The company will organize an Earnings Disclosure Program on its Audited Financial Statements "
        "for the year ended June 30, 2026 on Thursday, July 23, 2026 at 8:00 pm."
    )
    assert [(event.kind, event.day) for event in project_market_notice(notice)] == [
        ("EARNINGS_RELEASE", date(2026, 7, 23)),
    ]


def test_rescheduled_and_cancelled_meetings_identify_the_original_date():
    notice = MarketEvent(
        stock_id=uuid4(), event_date=date(2026, 6, 8), event_type=MarketEventType.OTHER,
        title="Reschedule of AGM date of the company",
        summary="The Board has rescheduled the date of AGM to June 30, 2026 instead of July 08, 2026.",
    )
    events = project_market_notice(notice)
    assert [event.day for event in events] == [date(2026, 6, 30)]
    assert superseded_market_dates(notice, events) == [("AGM", date(2026, 7, 8))]
    notice.title = "Postponement of Board Meeting"
    notice.summary = "The meeting scheduled to be held on June 30, 2026 has been postponed."
    assert project_market_notice(notice) == []
    assert superseded_market_dates(notice, []) == [("BOARD_MEETING", date(2026, 6, 30))]


def test_schedule_is_owned_only_and_covers_fourteen_calendar_dates():
    owned, watched = uuid4(), uuid4()
    calendar = AsyncMock()

    async def read_calendar(**kwargs):
        first, last = kwargs["start_date"], kwargs["end_date"]
        assert (last - first).days == 13
        assert kwargs["stock_ids"] == [owned]
        return [
            ScheduledEvent(owned, "AGM", last, first, None),
            ScheduledEvent(owned, "RECORD_DATE", first, first, None),
        ], first

    calendar.side_effect = read_calendar
    items = AsyncMock(return_value=[
        SimpleNamespace(stock=SimpleNamespace(id=owned, symbol="OWNED"), entry=SimpleNamespace(is_holding=True)),
        SimpleNamespace(stock=SimpleNamespace(id=watched, symbol="WATCH"), entry=SimpleNamespace(is_holding=False)),
    ])
    service = PortfoliosService(SimpleNamespace(list_items=items, list_scheduled_events=calendar),
                                SimpleNamespace(user_id=str(uuid4())), None, None)
    result = asyncio.run(service.get_upcoming_events(exchange=ExchangeCode.DSE))
    assert result.status == "AVAILABLE"
    assert [event.kind for event in result.events] == ["RECORD_DATE", "AGM"]
    calendar.side_effect = None
    calendar.return_value = ([], None)
    assert asyncio.run(service.get_upcoming_events(exchange=ExchangeCode.DSE)).status == "UNAVAILABLE"
    items.return_value = []
    assert asyncio.run(service.get_upcoming_events(exchange=ExchangeCode.DSE)).status == "NO_HOLDINGS"
