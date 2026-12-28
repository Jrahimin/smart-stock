"""The "since your last visit" comparison is between decisions, not price times."""

from __future__ import annotations

from datetime import date, datetime, timezone

import pytest

from app.core.enums import ExchangeCode
from app.modules.market_pulse.market_pulse_schemas import MarketPulsePreviousSnapshot
from app.modules.market_pulse.market_pulse_service import DECISION_TAXONOMY_VERSION, PULSE_SCORE_VERSION
from app.tests.test_market_pulse_cache import DECISION_DATE, _service_with_redis, _snapshot

SAME_DAY_PRICES = datetime(DECISION_DATE.year, DECISION_DATE.month, DECISION_DATE.day, 5, 0, tzinfo=timezone.utc)
EARLIER_DECISION = date.fromordinal(DECISION_DATE.toordinal() - 1)


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("seen_decision", "expected"),
    [
        (EARLIER_DECISION, True),  # Visited in market hours, before this decision existed.
        (DECISION_DATE, False),  # Already saw this decision.
        (None, False),  # Older browser: only the price time is known.
    ],
)
async def test_last_visit_is_compared_by_decision_session(seen_decision, expected) -> None:
    service = _service_with_redis({})
    async def no_summaries(**_kwargs):
        return []

    service.market_data_service.list_daily_market_summaries = no_summaries
    pulse = await service._compute_market_pulse(
        exchange=ExchangeCode.DSE,
        previous=MarketPulsePreviousSnapshot(
            last_synced_at=SAME_DAY_PRICES,
            decision_session_date=seen_decision,
            score_version=PULSE_SCORE_VERSION,
            decision_taxonomy_version=DECISION_TAXONOMY_VERSION,
        ),
        snapshot=_snapshot(),
    )
    assert pulse.since_last_visit.visible is expected
