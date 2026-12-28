"""The complete anonymous Pulse answer is reused only for its exact publication."""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock
from zoneinfo import ZoneInfo

import pytest

from app.core.core_config import Settings
from app.core.enums import ExchangeCode, MarketDataState, MarketSessionStatus
from app.jobs.market_session_schedule import resolve_market_status
from app.modules.market_pulse.market_pulse_cache import (
    PULSE_EMPTY_CACHE_TTL_SECONDS,
    pulse_cache_invalidation_pattern,
    pulse_finished_cache_key,
    pulse_finished_cache_ttl_seconds,
)
from app.modules.market_universe.market_universe_service import ServingIdentity
from app.tests.test_market_pulse_cache import (
    MARKET_SYNC_ID,
    FakePulseRedis,
    _pulse,
    _service_with_redis,
)

DHAKA = ZoneInfo("Asia/Dhaka")


def _identity(*, quote_id: str = "Q1", state: MarketDataState = MarketDataState.LIVE) -> ServingIdentity:
    return ServingIdentity(
        decision=SimpleNamespace(sync_id=MARKET_SYNC_ID, trade_date=datetime(2026, 7, 9).date()),
        quote=SimpleNamespace(sync_id=quote_id, data_state=state),
    )


class LockingRedis(FakePulseRedis):
    coordination_failed = False

    async def set_if_not_exists(self, key: str, value: str, *, ttl_seconds: int) -> bool:
        return self.store.setdefault(key, value) == value

    async def delete_if_value(self, key: str, value: str) -> bool:
        return self.store.get(key) == value and self.store.pop(key) == value


def _service(identity: ServingIdentity | None):
    """A service whose computed answer matches the identity it is stored under."""
    store: dict[str, dict] = {}
    service = _service_with_redis(store)
    service.redis = LockingRedis(store=store)
    status = resolve_market_status(datetime.now(DHAKA), Settings())
    service.market_data_service.get_market_freshness = AsyncMock(return_value=SimpleNamespace(market_status=status))
    service.universe_service.resolve_serving_identity = AsyncMock(return_value=identity)
    quote_id = identity.quote.sync_id if identity else None
    service.universe_service.project_current_entries = AsyncMock(
        side_effect=lambda snapshot, **kwargs: SimpleNamespace(
            **{**vars(snapshot), "quote_generation": SimpleNamespace(sync_id=quote_id, trade_date=None) if quote_id else None}
        )
    )
    service._compute_market_pulse = AsyncMock(return_value=_pulse("computed"))
    return service, store


@pytest.mark.asyncio
@pytest.mark.parametrize("method", ["get_market_pulse", "get_market_pulse_summary"])
async def test_second_reader_gets_the_finished_answer_without_loading_the_universe(method):
    service, _ = _service(_identity())
    first = await getattr(service, method)(exchange=ExchangeCode.DSE, previous=None)
    service.universe_service.get_canonical_universe.reset_mock()
    service.universe_service.project_current_entries.reset_mock()

    second = await getattr(service, method)(exchange=ExchangeCode.DSE, previous=None)

    assert second.model_dump(mode="json") == first.model_dump(mode="json")
    service.universe_service.get_canonical_universe.assert_not_awaited()
    service.universe_service.project_current_entries.assert_not_awaited()


@pytest.mark.asyncio
async def test_a_new_price_snapshot_is_not_answered_from_the_previous_one():
    service, _ = _service(_identity(quote_id="Q1"))
    await service.get_market_pulse_summary(exchange=ExchangeCode.DSE, previous=None)
    service.universe_service.resolve_serving_identity = AsyncMock(return_value=_identity(quote_id="Q2"))
    service.universe_service.get_canonical_universe.reset_mock()

    await service.get_market_pulse_summary(exchange=ExchangeCode.DSE, previous=None)

    service.universe_service.get_canonical_universe.assert_awaited()


@pytest.mark.asyncio
async def test_personalized_readers_never_touch_the_finished_answer():
    service, store = _service(_identity())
    await service.get_market_pulse_summary(exchange=ExchangeCode.DSE, previous=None, display_name="Alex")

    service.universe_service.resolve_serving_identity.assert_not_awaited()
    assert not [key for key in store if ":finished-" in key]


@pytest.mark.asyncio
async def test_answer_from_another_quote_generation_is_not_stored():
    service, store = _service(_identity(quote_id="Q2"))
    service.universe_service.project_current_entries = AsyncMock(
        side_effect=lambda snapshot, **kwargs: SimpleNamespace(
            **{**vars(snapshot), "quote_generation": SimpleNamespace(sync_id="Q1", trade_date=None)}
        )
    )

    await service.get_market_pulse_summary(exchange=ExchangeCode.DSE, previous=None)

    assert not [key for key in store if ":finished-" in key]


@pytest.mark.asyncio
async def test_warm_prepares_both_answers_with_one_build():
    service, store = _service(_identity())
    assert await service.warm_shared_cache(exchange=ExchangeCode.DSE, replace=True) == "built"
    assert len([key for key in store if ":finished-" in key]) == 2
    assert service._compute_market_pulse.await_count == 1

    service.universe_service.get_canonical_universe.reset_mock()
    assert await service.warm_shared_cache(exchange=ExchangeCode.DSE, replace=False) == "present"
    await service.get_market_pulse(exchange=ExchangeCode.DSE, previous=None)
    await service.get_market_pulse_summary(exchange=ExchangeCode.DSE, previous=None)
    service.universe_service.get_canonical_universe.assert_not_awaited()


@pytest.mark.asyncio
async def test_warm_does_nothing_while_no_publication_is_current():
    service, store = _service(None)
    assert await service.warm_shared_cache(exchange=ExchangeCode.DSE, replace=True) == "skipped"
    assert not store


def _slow_build(service, *, on_build=None):
    """Make each build take long enough for other readers to arrive."""
    build = service._build_market_pulse
    builds = []

    async def slow(**kwargs):
        builds.append(kwargs)
        await asyncio.sleep(0.05)
        if on_build:
            on_build(len(builds))
        return await build(**kwargs)

    service._build_market_pulse = slow
    return builds


async def _crowd(service, size: int = 5):
    reads = [service.get_market_pulse_summary, service.get_market_pulse] * size
    return await asyncio.gather(*[read(exchange=ExchangeCode.DSE, previous=None) for read in reads])


@pytest.fixture(autouse=True)
def _fast_poll(monkeypatch):
    monkeypatch.setattr("app.modules.market_pulse.market_pulse_service.PULSE_BUILD_POLL_SECONDS", 0.01)


@pytest.mark.asyncio
async def test_simultaneous_readers_share_one_build():
    service, store = _service(_identity())
    builds = _slow_build(service)

    answers = await _crowd(service)

    assert len(builds) == 1
    assert {answer.hero.greeting for answer in answers} == {"computed"}
    assert not [key for key in store if ":finished-build:" in key]


@pytest.mark.asyncio
async def test_failed_build_releases_its_turn_to_the_next_reader():
    service, store = _service(_identity())

    def fail_first(count):
        if count == 1:
            raise RuntimeError("boom")

    builds = _slow_build(service, on_build=fail_first)
    results = await asyncio.gather(
        *[service.get_market_pulse_summary(exchange=ExchangeCode.DSE, previous=None) for _ in range(4)],
        return_exceptions=True,
    )

    assert [type(item) for item in results].count(RuntimeError) == 1
    assert len(builds) == 2
    assert not [key for key in store if ":finished-build:" in key]


@pytest.mark.asyncio
async def test_waiting_readers_follow_a_snapshot_published_during_the_build():
    service, _ = _service(_identity(quote_id="Q1"))
    current = {"quote": "Q1"}
    service.universe_service.resolve_serving_identity = AsyncMock(
        side_effect=lambda **kwargs: _identity(quote_id=current["quote"])
    )
    service.universe_service.project_current_entries = AsyncMock(
        side_effect=lambda snapshot, **kwargs: SimpleNamespace(
            **{**vars(snapshot), "quote_generation": SimpleNamespace(sync_id=current["quote"], trade_date=None)}
        )
    )
    builds = _slow_build(service, on_build=lambda count: current.update(quote="Q2"))

    answers = await _crowd(service)

    assert len(builds) == 2
    assert {answer.quote_generation_id for answer in answers} == {"Q2"}


@pytest.mark.asyncio
async def test_reader_builds_its_own_answer_when_the_other_build_never_ends(monkeypatch):
    monkeypatch.setattr("app.modules.market_pulse.market_pulse_service.PULSE_BUILD_WAIT_SECONDS", 0.05)
    service, _ = _service(_identity())
    service.redis.set_if_not_exists = AsyncMock(return_value=False)

    answer = await service.get_market_pulse_summary(exchange=ExchangeCode.DSE, previous=None)

    assert answer.hero.greeting == "computed"


@pytest.mark.asyncio
async def test_scheduled_check_uses_the_site_contract_and_only_fills_gaps(monkeypatch):
    from app.jobs import pulse_cache_scheduler
    from app.modules.stock_details.decision.entry_contract import price_basis_enabled

    calls = []

    class FakePulseService:
        def __init__(self, **_kwargs):
            pass

        async def warm_shared_cache(self, *, exchange, replace):
            calls.append((exchange, replace, price_basis_enabled()))
            return "present"

    monkeypatch.setattr("app.jobs.market_cache_rebuild.MarketPulseService", FakePulseService)
    monkeypatch.setattr(pulse_cache_scheduler, "get_redis_client", lambda: SimpleNamespace(is_available=True))

    await pulse_cache_scheduler.ensure_pulse_cache()

    assert calls == [(ExchangeCode.DSE, False, True)]
    assert not price_basis_enabled()


def test_key_separates_status_day_and_data_state_and_stays_invalidatable():
    day = datetime(2026, 7, 9).date()

    def key(**changes):
        values = {"identity": _identity(), "market_status": MarketSessionStatus.OPEN, "day": day, **changes}
        return pulse_finished_cache_key("summary", ExchangeCode.DSE, values.pop("identity"), **values)

    keys = {
        key(),
        key(market_status=MarketSessionStatus.POST_CLOSE),
        key(day=day + timedelta(days=1)),
        key(identity=_identity(state=MarketDataState.STALE)),
    }
    assert len(keys) == 4
    prefix = pulse_cache_invalidation_pattern(ExchangeCode.DSE).split("*")
    assert all(item.startswith(prefix[0]) and prefix[1] in item for item in keys)


def test_ttl_never_outlives_the_earliest_future_entry_deadline():
    now = datetime(2026, 7, 9, 11, 0, tzinfo=DHAKA)

    def ttl(*deadlines, empty_state="none"):
        return pulse_finished_cache_ttl_seconds(
            Settings(), empty_state=empty_state, deadlines=list(deadlines),
            started_at=now - timedelta(seconds=10), now=now,
        )

    assert ttl() >= Settings().market_snapshot_interval_minutes * 120
    assert ttl(now + timedelta(seconds=90), now + timedelta(hours=1)) == 90
    assert ttl(now - timedelta(seconds=90)) == ttl()
    # Passed while the answer was being built, so it may predate the change.
    assert ttl(now - timedelta(seconds=5)) <= 0
    assert ttl(empty_state="insufficient-history") == PULSE_EMPTY_CACHE_TTL_SECONDS
