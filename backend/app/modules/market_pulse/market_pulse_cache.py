from __future__ import annotations

import logging
from datetime import date, datetime
from typing import TYPE_CHECKING

from app.core.constants.trading_constants import (
    DECISION_TAXONOMY_VERSION,
    PULSE_SCORE_VERSION,
    TRADING_INPUT_SCHEMA_VERSION,
    TRADING_STRATEGY_VERSION,
    TRADING_THRESHOLD_VERSION,
)
from app.core.core_config import Settings
from app.core.enums import ExchangeCode, MarketSessionStatus
from app.core.redis_client import OptionalRedisClient
from app.jobs.market_session_schedule import current_cache_ttl_seconds
from app.modules.market_pulse.market_pulse_session import is_pulse_degraded_empty_state
from app.modules.stock_details.decision.entry_contract import entry_contract_cache_token

if TYPE_CHECKING:
    from app.modules.market_universe.market_universe_service import ServingIdentity

PULSE_CACHE_REVISION = "market-generation-v6"
PULSE_EMPTY_CACHE_TTL_SECONDS = 300
# One request builds the shared answer; the others wait this long before building it themselves.
PULSE_BUILD_LOCK_TTL_SECONDS = 30
PULSE_BUILD_WAIT_SECONDS = 10.0
PULSE_BUILD_POLL_SECONDS = 0.25
PULSE_CACHE_KEY_NAMES: tuple[str, ...] = ("response", "summary")
logger = logging.getLogger(__name__)


def pulse_cache_key(
    section: str,
    exchange: ExchangeCode,
    decision_date: date | None,
    market_sync_id: str | None = None,
) -> str:
    date_token = decision_date.isoformat() if decision_date is not None else "none"
    generation_prefix = f"{market_sync_id}:" if market_sync_id else ""
    return (
        f"pulse:{section}:{exchange.value}:{date_token}:{generation_prefix}"
        f"{PULSE_CACHE_REVISION}:"
        f"{TRADING_STRATEGY_VERSION}:{TRADING_THRESHOLD_VERSION}:"
        f"{TRADING_INPUT_SCHEMA_VERSION}:{PULSE_SCORE_VERSION}:"
        f"{DECISION_TAXONOMY_VERSION}:{entry_contract_cache_token()}"
    )


def pulse_finished_cache_key(
    section: str,
    exchange: ExchangeCode,
    identity: ServingIdentity,
    *,
    market_status: MarketSessionStatus,
    day: date,
) -> str:
    """Key for a complete response: every input that may change the answer."""

    base = pulse_cache_key(f"finished-{section}", exchange, identity.decision.trade_date, identity.decision.sync_id)
    return (
        f"{base}:{identity.quote.sync_id}:{identity.quote.data_state.value}:"
        f"{market_status.value}:{day.isoformat()}"
    )


def pulse_finished_cache_ttl_seconds(
    settings: Settings,
    *,
    empty_state: str,
    deadlines: list[datetime],
    started_at: datetime,
    now: datetime,
) -> int:
    """Outlive one snapshot interval, but never the earliest entry deadline.

    Zero or less means a deadline passed while the answer was being built, so it
    must not be stored. Deadlines before the build were already taken into account.
    """

    if is_pulse_degraded_empty_state(empty_state):
        ttl = PULSE_EMPTY_CACHE_TTL_SECONDS
    else:
        ttl = max(current_cache_ttl_seconds(settings), settings.market_snapshot_interval_minutes * 60 * 2)
    remaining = [int((deadline - now).total_seconds()) for deadline in deadlines if deadline > started_at]
    return min([ttl, *remaining])


def pulse_cache_invalidation_pattern(exchange: ExchangeCode) -> str:
    return f"pulse:*:{exchange.value}:*"


async def invalidate_pulse_cache(redis: OptionalRedisClient, exchange: ExchangeCode) -> int:
    """Best-effort targeted invalidation after a persisted session observation."""

    deleted = await redis.delete_by_pattern(pulse_cache_invalidation_pattern(exchange))
    if deleted:
        logger.info("Deleted %s pulse cache keys for %s", deleted, exchange.value)
    return deleted


def pulse_cache_ttl_seconds(settings: Settings, *, empty_state: str) -> int:
    if is_pulse_degraded_empty_state(empty_state):
        return PULSE_EMPTY_CACHE_TTL_SECONDS
    return current_cache_ttl_seconds(settings)
