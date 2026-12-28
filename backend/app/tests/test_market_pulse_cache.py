from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime, timezone
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest

from app.core.core_config import Settings
from app.core.enums import ExchangeCode, MarketDataState
from app.modules.market_pulse.market_pulse_cache import (
    PULSE_EMPTY_CACHE_TTL_SECONDS,
    pulse_cache_key,
)
from app.modules.market_pulse.market_pulse_schemas import (
    MarketPulseHeroRead,
    MarketPulsePreviousSnapshot,
    MarketPulseRead,
    MarketPulseSummaryRead,
    PulseCoverageRead,
    SinceLastVisitRead,
)
from app.modules.market_pulse.market_pulse_service import (
    MarketPulseService,
    normalize_pulse_display_name,
    uses_shared_pulse_cache,
)

DECISION_DATE = date(2026, 7, 9)
MARKET_SYNC_ID = "G123"
SYNCED_AT = datetime(2026, 7, 9, 10, 0, tzinfo=timezone.utc)
SUMMARY_CACHE_KEY = pulse_cache_key("summary", ExchangeCode.DSE, DECISION_DATE, MARKET_SYNC_ID)
RESPONSE_CACHE_KEY = pulse_cache_key("response", ExchangeCode.DSE, DECISION_DATE, MARKET_SYNC_ID)


def _hero(greeting: str) -> MarketPulseHeroRead:
    return MarketPulseHeroRead(
        greeting=greeting,
        attention_headline="Story of the day",
        attention_subline="Subline",
        last_updated_label="10:00 AM",
        relative_updated_label="5m ago",
        session_label="OPEN",
        focus_count=0,
        recent_focus_count=0,
    )


def _pulse(greeting: str, *, empty_state: str = "none") -> MarketPulseRead:
    return MarketPulseRead(
        hero=_hero(greeting),
        since_last_visit=SinceLastVisitRead(
            visible=False,
            new_changes_count=0,
            new_focus_count=0,
            new_alerts_count=0,
            summary_label="",
        ),
        briefing=None,
        focus_stocks=[],
        monitor_candidates=[],
        today_insight=None,
        changes=[],
        alerts=[],
        market_movers={"gainers": [], "losers": []},
        empty_state=empty_state,
        empty_message=None,
        data_quality_note=None,
        coverage=PulseCoverageRead(
            decision_session_date=DECISION_DATE,
            trade_date=DECISION_DATE,
            session_trade_date=DECISION_DATE,
        ),
    )


def _summary(
    greeting: str,
    last_synced_at: datetime | None,
    *,
    decision_session_date: date | None = DECISION_DATE,
) -> MarketPulseSummaryRead:
    pulse = _pulse(greeting)
    return MarketPulseSummaryRead(
        hero=pulse.hero,
        since_last_visit=pulse.since_last_visit,
        focus_stocks=pulse.focus_stocks,
        monitor_candidates=pulse.monitor_candidates,
        alerts=pulse.alerts,
        empty_state=pulse.empty_state,
        empty_message=pulse.empty_message,
        data_quality_note=pulse.data_quality_note,
        coverage=PulseCoverageRead(
            decision_session_date=decision_session_date,
            trade_date=decision_session_date,
            session_trade_date=decision_session_date,
        ),
        last_synced_at=last_synced_at,
    )


@dataclass
class FakePulseRedis:
    store: dict[str, dict] = field(default_factory=dict)
    ttls: dict[str, int] = field(default_factory=dict)

    async def get_json(self, key: str) -> dict | None:
        return self.store.get(key)

    async def set_json(self, key: str, payload: dict, ttl_seconds: int) -> None:
        self.store[key] = payload
        self.ttls[key] = ttl_seconds

    async def delete(self, key: str) -> None:
        self.store.pop(key, None)
        self.ttls.pop(key, None)


def _service_with_redis(store: dict[str, dict]) -> MarketPulseService:
    redis = FakePulseRedis(store=store)
    market_data_service = MagicMock()
    market_data_service.get_market_freshness = AsyncMock(return_value=SimpleNamespace(market_status=__import__("app.core.enums", fromlist=["MarketSessionStatus"]).MarketSessionStatus.OPEN))
    universe_service = MagicMock()
    universe_service.resolve_serving_identity = AsyncMock(return_value=None)
    universe_service.get_canonical_universe = AsyncMock(return_value=_snapshot())
    universe_service.is_generation_current = AsyncMock(return_value=True)
    universe_service.project_current_entries = AsyncMock(side_effect=lambda snapshot, **kwargs: snapshot)
    return MarketPulseService(
        market_data_service=market_data_service,
        universe_service=universe_service,
        redis=redis,  # type: ignore[arg-type]
        settings=Settings(),
    )


def _snapshot(
    *,
    sync_id: str = MARKET_SYNC_ID,
    data_state: MarketDataState = MarketDataState.LIVE,
):
    return SimpleNamespace(
        quote_generation=None,
        updating=False,
        withdrawn=False,
        payload=SimpleNamespace(decision_status="CURRENT", payload_revision=None),
        generation=SimpleNamespace(
            sync_id=sync_id,
            trade_date=DECISION_DATE,
            source_last_synced_at=SYNCED_AT,
            data_state=data_state,
        ),
        rows=[],
    )


def test_uses_shared_pulse_cache_only_for_anonymous_requests() -> None:
    previous = MarketPulsePreviousSnapshot(last_synced_at=datetime(2026, 7, 8, 10, 0, tzinfo=timezone.utc))

    assert uses_shared_pulse_cache(None, None) is True
    assert uses_shared_pulse_cache(None, "Alex") is False
    assert uses_shared_pulse_cache(None, "  ") is True
    assert uses_shared_pulse_cache(previous, None) is False
    assert uses_shared_pulse_cache(previous, "Alex") is False
    assert normalize_pulse_display_name(" Alex ") == "Alex"


@pytest.mark.asyncio
@pytest.mark.parametrize("section", ["response", "summary"])
async def test_exact_sector_revision_never_reuses_the_same_generation_float_verdict(section):
    key = pulse_cache_key(section, ExchangeCode.DSE, DECISION_DATE, MARKET_SYNC_ID)
    assert "market-generation-v6" in key
    old_key = key.replace("market-generation-v6", "market-generation-v5")
    store = {old_key: _pulse("old float verdict").model_dump(mode="json")}
    service = _service_with_redis(store)
    service._compute_market_pulse = AsyncMock(return_value=_pulse("exact sector verdict"))
    read = service.get_market_pulse if section == "response" else service.get_market_pulse_summary
    result = await read(exchange=ExchangeCode.DSE, previous=None)
    assert result.hero.greeting == "exact sector verdict"
    service._compute_market_pulse.assert_awaited_once()
    assert old_key in store and key in store


@pytest.mark.asyncio
async def test_anonymous_summary_reads_and_writes_shared_cache() -> None:
    store: dict[str, dict] = {}
    service = _service_with_redis(store)
    service._compute_market_pulse = AsyncMock(return_value=_pulse("Good morning"))  # type: ignore[method-assign]

    summary = await service.get_market_pulse_summary(exchange=ExchangeCode.DSE, previous=None)

    assert summary.hero.greeting == "Good morning"
    assert summary.last_synced_at == SYNCED_AT
    assert SUMMARY_CACHE_KEY in store
    service.universe_service.get_canonical_universe.assert_awaited_once_with(exchange=ExchangeCode.DSE)

    service._compute_market_pulse.reset_mock()
    cached = await service.get_market_pulse_summary(exchange=ExchangeCode.DSE, previous=None)
    service._compute_market_pulse.assert_not_called()
    assert cached.hero.greeting == "Good morning"
    assert service.universe_service.get_canonical_universe.await_count == 2


@pytest.mark.asyncio
async def test_display_name_bypasses_shared_cache_reads_and_writes() -> None:
    store: dict[str, dict] = {}
    service = _service_with_redis(store)
    alex_pulse = _pulse("Good morning, Alex")
    bob_pulse = _pulse("Good morning, Bob")

    service._compute_market_pulse = AsyncMock(side_effect=[alex_pulse, bob_pulse])  # type: ignore[method-assign]
    await service.get_market_pulse_summary(exchange=ExchangeCode.DSE, previous=None, display_name="Alex")

    service._compute_market_pulse = AsyncMock(return_value=bob_pulse)  # type: ignore[method-assign]
    bob_summary = await service.get_market_pulse_summary(exchange=ExchangeCode.DSE, previous=None, display_name="Bob")

    assert bob_summary.hero.greeting == "Good morning, Bob"
    assert SUMMARY_CACHE_KEY not in store


@pytest.mark.asyncio
async def test_different_display_names_do_not_share_cached_personalized_output() -> None:
    store: dict[str, dict] = {}
    service = _service_with_redis(store)
    store[RESPONSE_CACHE_KEY] = _pulse("Good morning, Alex").model_dump(mode="json")

    service._compute_market_pulse = AsyncMock(return_value=_pulse("Good morning, Bob"))  # type: ignore[method-assign]
    bob = await service.get_market_pulse(exchange=ExchangeCode.DSE, previous=None, display_name="Bob")

    assert bob.hero.greeting == "Good morning, Bob"
    service._compute_market_pulse.assert_awaited_once()


@pytest.mark.asyncio
async def test_legacy_cached_summary_without_generation_is_treated_as_miss() -> None:
    store: dict[str, dict] = {}
    service = _service_with_redis(store)
    store[SUMMARY_CACHE_KEY] = _summary(
        "Good morning",
        None,
    ).model_dump(mode="json")

    service._compute_market_pulse = AsyncMock(return_value=_pulse("Good morning, fresh"))  # type: ignore[method-assign]
    summary = await service.get_market_pulse_summary(exchange=ExchangeCode.DSE, previous=None)

    assert summary.hero.greeting == "Good morning, fresh"
    assert summary.last_synced_at == SYNCED_AT
    service._compute_market_pulse.assert_awaited_once()
    assert SUMMARY_CACHE_KEY in store
    assert store[SUMMARY_CACHE_KEY]["last_synced_at"] is not None


@pytest.mark.asyncio
async def test_stale_cached_summary_generation_is_treated_as_miss() -> None:
    store: dict[str, dict] = {}
    service = _service_with_redis(store)
    store[SUMMARY_CACHE_KEY] = _summary(
        "Good morning",
        datetime(2026, 7, 8, 10, 0, tzinfo=timezone.utc),
    ).model_dump(mode="json")

    service._compute_market_pulse = AsyncMock(return_value=_pulse("Good morning, fresh"))  # type: ignore[method-assign]
    summary = await service.get_market_pulse_summary(exchange=ExchangeCode.DSE, previous=None)

    assert summary.hero.greeting == "Good morning, fresh"
    service._compute_market_pulse.assert_awaited_once()


@pytest.mark.asyncio
async def test_stale_pulse_response_cache_is_not_reused_when_rebuilding_summary() -> None:
    store: dict[str, dict] = {}
    service = _service_with_redis(store)
    store[RESPONSE_CACHE_KEY] = _pulse("Good morning, stale").model_copy(
        update={
            "last_synced_at": datetime(2026, 7, 8, 10, 0, tzinfo=timezone.utc),
            "coverage": PulseCoverageRead(
                decision_session_date=DECISION_DATE,
                trade_date=DECISION_DATE,
                session_trade_date=DECISION_DATE,
            ),
        },
    ).model_dump(mode="json")

    service._compute_market_pulse = AsyncMock(return_value=_pulse("Good morning, fresh"))  # type: ignore[method-assign]
    summary = await service.get_market_pulse_summary(exchange=ExchangeCode.DSE, previous=None)

    assert summary.hero.greeting == "Good morning, fresh"
    service._compute_market_pulse.assert_awaited_once()
    assert summary.last_synced_at == SYNCED_AT


@pytest.mark.asyncio
async def test_malformed_cached_summary_is_deleted_and_recomputed() -> None:
    store: dict[str, dict] = {}
    service = _service_with_redis(store)
    store[SUMMARY_CACHE_KEY] = {"hero": "not-a-valid-summary"}

    service._compute_market_pulse = AsyncMock(return_value=_pulse("Good morning, fresh"))  # type: ignore[method-assign]
    summary = await service.get_market_pulse_summary(exchange=ExchangeCode.DSE, previous=None)

    assert summary.hero.greeting == "Good morning, fresh"
    service._compute_market_pulse.assert_awaited_once()
    assert SUMMARY_CACHE_KEY in store
    assert store[SUMMARY_CACHE_KEY]["last_synced_at"] is not None


@pytest.mark.asyncio
async def test_previous_snapshot_bypasses_shared_cache() -> None:
    store: dict[str, dict] = {}
    service = _service_with_redis(store)
    store[SUMMARY_CACHE_KEY] = _summary(
        "Good morning",
        datetime(2026, 7, 8, 10, 0, tzinfo=timezone.utc),
    ).model_dump(mode="json")

    previous = MarketPulsePreviousSnapshot(last_synced_at=datetime(2026, 7, 8, 9, 0, tzinfo=timezone.utc))
    service._compute_market_pulse = AsyncMock(return_value=_pulse("Good morning, visitor"))  # type: ignore[method-assign]

    summary = await service.get_market_pulse_summary(
        exchange=ExchangeCode.DSE,
        previous=previous,
    )

    assert summary.hero.greeting == "Good morning, visitor"
    service._compute_market_pulse.assert_awaited_once()


@pytest.mark.asyncio
async def test_cached_summary_with_mismatched_decision_date_is_treated_as_miss() -> None:
    store: dict[str, dict] = {}
    service = _service_with_redis(store)
    store[SUMMARY_CACHE_KEY] = _summary(
        "Good morning",
        datetime(2026, 7, 9, 10, 0, tzinfo=timezone.utc),
        decision_session_date=date(2026, 7, 8),
    ).model_dump(mode="json")

    service._compute_market_pulse = AsyncMock(return_value=_pulse("Good morning, fresh"))  # type: ignore[method-assign]
    summary = await service.get_market_pulse_summary(exchange=ExchangeCode.DSE, previous=None)

    assert summary.hero.greeting == "Good morning, fresh"
    service._compute_market_pulse.assert_awaited_once()


@pytest.mark.asyncio
async def test_degraded_empty_summary_uses_shorter_cache_ttl() -> None:
    store: dict[str, dict] = {}
    redis = FakePulseRedis(store=store)
    service = MarketPulseService(
        market_data_service=_service_with_redis({}).market_data_service,
        universe_service=_service_with_redis({}).universe_service,
        redis=redis,  # type: ignore[arg-type]
        settings=Settings(),
    )
    degraded_pulse = _pulse("Good morning", empty_state="insufficient-history")
    service._compute_market_pulse = AsyncMock(return_value=degraded_pulse)  # type: ignore[method-assign]

    await service.get_market_pulse_summary(exchange=ExchangeCode.DSE, previous=None)

    assert redis.ttls[SUMMARY_CACHE_KEY] == PULSE_EMPTY_CACHE_TTL_SECONDS


@pytest.mark.asyncio
async def test_pulse_retries_with_the_new_canonical_snapshot_after_a_generation_race() -> None:
    store: dict[str, dict] = {}
    service = _service_with_redis(store)
    g123 = _snapshot(sync_id="G123")
    g124 = _snapshot(sync_id="G124")
    service.universe_service.get_canonical_universe = AsyncMock(side_effect=[g123, g124])
    service.universe_service.is_generation_current = AsyncMock(side_effect=[False, True])
    service._compute_market_pulse = AsyncMock(side_effect=[_pulse("G123"), _pulse("G124")])  # type: ignore[method-assign]

    pulse = await service.get_market_pulse(exchange=ExchangeCode.DSE, previous=None)

    assert pulse.market_sync_id == "G124"
    assert pulse.hero.greeting == "G124"
    assert pulse.coverage.market_sync_id == "G124"
    assert pulse_cache_key("response", ExchangeCode.DSE, DECISION_DATE, "G123") not in store
    assert pulse_cache_key("response", ExchangeCode.DSE, DECISION_DATE, "G124") in store


@pytest.mark.asyncio
async def test_pulse_reuses_decision_content_when_only_data_state_changes() -> None:
    store: dict[str, dict] = {}
    service = _service_with_redis(store)
    live = _snapshot(data_state=MarketDataState.LIVE)
    stale = _snapshot(data_state=MarketDataState.STALE)
    service.universe_service.get_canonical_universe = AsyncMock(side_effect=[live, stale])
    service._compute_market_pulse = AsyncMock(return_value=_pulse("cached content"))  # type: ignore[method-assign]

    await service.get_market_pulse(exchange=ExchangeCode.DSE, previous=None)
    service._compute_market_pulse.reset_mock()
    stale_pulse = await service.get_market_pulse(exchange=ExchangeCode.DSE, previous=None)

    service._compute_market_pulse.assert_not_called()
    assert stale_pulse.market_sync_id == MARKET_SYNC_ID
    assert stale_pulse.data_state == MarketDataState.STALE


@pytest.mark.asyncio
async def test_focus_and_monitor_project_same_fenced_quote_and_verified_transition():
    from dataclasses import replace

    from app.core.enums import DecisionDisplayAction, MarketSessionStatus, PulseFocusLabel
    from app.modules.market_pulse.market_pulse_service import (
        PulsePresentationRow,
        _to_focus_stock_read,
    )
    from app.modules.market_pulse.pulse_score import compute_pulse_score
    from app.modules.market_universe.market_universe_compute import technical_snapshot_from_read
    from app.modules.market_universe.market_universe_schemas import DisplayQuoteRead
    from app.modules.stock_details.decision.comparison import PublicDecisionComparisonRead
    from app.modules.stock_details.decision.entry_applicability import EntryApplicabilityRead
    from app.tests.test_canonical_generation_architecture import _canonical_fixture
    from app.tests.test_entry_applicability import NOW
    stock, _, row, snapshot = _canonical_fixture()
    assessment = EntryApplicabilityRead(status="OUTSIDE_ZONE", reason_code="ABOVE_ENTRY_ZONE", assessed_at=NOW)
    decision = row.decision.model_copy(update={"display_action": DecisionDisplayAction.POTENTIAL_BUY, "entry_applicability": assessment})
    quote = DisplayQuoteRead(current_price=103, as_of_trade_date="2026-11-11", observation_session_date="2026-11-11", source_observed_at=NOW, max_age_seconds=120, observation_status="PROVISIONAL")
    row = row.model_copy(update={"decision": decision, "entry_applicability": assessment, "display_quote": quote,
        "public_comparison": PublicDecisionComparisonRead(status="CHANGED", previous_action="WAIT", current_action="POTENTIAL_BUY", previous_session_date="2026-11-10")})
    projected = replace(snapshot, quote_generation=replace(snapshot.generation, sync_id="owning-quote"), payload=snapshot.payload.model_copy(update={"rows": [row]}))
    technical = technical_snapshot_from_read(row.technical_snapshot)
    item = _to_focus_stock_read(PulsePresentationRow(stock, technical, decision, compute_pulse_score(technical, decision), PulseFocusLabel.POTENTIAL_BUY_SETUP), 1)
    payload = _pulse("Test").model_copy(update={"focus_stocks": [item], "monitor_candidates": [item]})
    service = _service_with_redis({})
    service.universe_service.project_current_entries = AsyncMock(return_value=projected)
    service.market_data_service.get_market_freshness = AsyncMock(return_value=SimpleNamespace(market_status=MarketSessionStatus.PRE_OPEN))
    result = await service._refresh_current_fields(payload, snapshot)
    assert result.quote_generation_id == "owning-quote"
    assert result.coverage.quote_session_date == projected.quote_generation.trade_date
    assert result.coverage.market_status == "PRE_OPEN"
    for entry in [*result.focus_stocks, *result.monitor_candidates]:
        assert entry.display_quote.current_price == 103
        assert entry.display_quote.max_age_seconds == 120
        assert entry.entry_applicability.reason_code == "ABOVE_ENTRY_ZONE"
        assert entry.focus_label == PulseFocusLabel.SIGNAL_UPGRADE
        assert entry.latest_price == item.latest_price  # finalized session close stays distinct


@pytest.mark.asyncio
@pytest.mark.parametrize("change", [None, -2.0])
async def test_cached_price_leader_is_rebound_to_measured_change_without_dropping_volume(change):
    from dataclasses import replace

    from app.modules.market_pulse.market_pulse_briefing import (
        PulseBriefingRow,
        build_market_briefing,
    )
    from app.modules.market_pulse.market_pulse_schemas import LeadershipCardRead
    from app.modules.market_pulse.pulse_score import compute_pulse_score
    from app.modules.market_universe.market_universe_compute import technical_snapshot_from_read
    from app.tests.test_canonical_generation_architecture import _canonical_fixture
    stock, _, row, snapshot = _canonical_fixture()
    from app.core.enums import EligibilityStatus
    row = row.model_copy(update={"technical_snapshot": row.technical_snapshot.model_copy(update={"price_change_percent": change, "price_change_percent_ratio": None}),
        "session": row.session.model_copy(update={"change_percent": None if change is None else Decimal(str(change))}),
        "eligibility": row.eligibility.model_copy(update={"status": EligibilityStatus.ELIGIBLE})})
    snapshot = replace(snapshot, payload=snapshot.payload.model_copy(update={"rows": [row]}))
    technical = technical_snapshot_from_read(row.technical_snapshot)
    briefing = build_market_briefing([PulseBriefingRow(stock, technical, row.decision, compute_pulse_score(technical, row.decision))], [], [], [],
        market_summaries=[], format_number=str, format_percent=lambda value: str(value), price_tone=lambda value: "neutral", sparkline_points=lambda *args: [])
    briefing.leadership.cards = [card for card in briefing.leadership.cards if card.kind != "stock"] + [
        LeadershipCardRead(kind="stock", title="Strongest Stock", name="UNKNOWN-OLD-LEADER", tone="positive")]
    payload = _pulse("Cached old leadership").model_copy(update={"briefing": briefing})
    service = _service_with_redis({})
    service.universe_service.project_current_entries = AsyncMock(return_value=snapshot)
    result = await service._refresh_current_fields(payload, snapshot)
    cards = result.briefing.leadership.cards
    assert all(card.name != "UNKNOWN-OLD-LEADER" for card in cards)
    leaders = [card for card in cards if card.kind == "stock"]
    assert ([card.name for card in leaders] == [stock.symbol]) if change is not None else not leaders
    assert any(card.kind == "accumulation" for card in cards)
