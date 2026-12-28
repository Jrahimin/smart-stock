from __future__ import annotations

import asyncio
import json
import logging
from dataclasses import dataclass
from datetime import date, datetime
from fractions import Fraction
from time import monotonic
from typing import Annotated
from uuid import uuid4
from zoneinfo import ZoneInfo

from fastapi import Depends
from pydantic import ValidationError

from app.core.constants.trading_constants import (
    DECISION_TAXONOMY_VERSION,
    PULSE_FOCUS_SECTOR_EXCEPTION_LIMIT,
    PULSE_FOCUS_SECTOR_EXCEPTION_SCORE_GAP,
    PULSE_FOCUS_SECTOR_LIMIT,
    PULSE_FOCUS_STOCK_LIMIT,
    PULSE_MARKET_MOVERS_LIMIT,
    PULSE_SCORE_JUMP_THRESHOLD,
    PULSE_SCORE_MONITOR_THRESHOLD,
    PULSE_SCORE_VERSION,
    TRADING_INPUT_SCHEMA_VERSION,
    TRADING_STRATEGY_VERSION,
    TRADING_THRESHOLD_VERSION,
    VOLUME_EXPANSION_RATIO,
)
from app.core.core_config import Settings, get_settings
from app.core.enums import (
    DataQualityFlag,
    ExchangeCode,
    MarketAlertType,
    MarketDataState,
    MarketSessionStatus,
    PulseFocusLabel,
    TrendDirection,
)
from app.core.redis_client import OptionalRedisClient, get_redis_client
from app.jobs.market_session_schedule import resolve_market_status
from app.modules.market_data.market_data_service import MarketDataService, get_market_data_service
from app.modules.market_data.market_mover_rules import is_eligible_session_mover
from app.modules.market_data.session_leadership import (
    is_eligible_session_candidate as is_eligible_pulse_candidate,
)
from app.modules.market_pulse.market_pulse_briefing import (
    PulseBriefingRow,
    build_market_briefing,
    measured_price_change,
)
from app.modules.market_pulse.market_pulse_cache import (
    PULSE_BUILD_LOCK_TTL_SECONDS,
    PULSE_BUILD_POLL_SECONDS,
    PULSE_BUILD_WAIT_SECONDS,
    PULSE_CACHE_KEY_NAMES,
    pulse_cache_key,
    pulse_cache_ttl_seconds,
    pulse_finished_cache_key,
    pulse_finished_cache_ttl_seconds,
)
from app.modules.market_pulse.market_pulse_history import (
    PULSE_HISTORY_MIN_ELIGIBLE_CANDIDATES,
    compute_pulse_opportunity_aggregate,
    pulse_history_trend_label,
)
from app.modules.market_pulse.market_pulse_schemas import (
    FocusStockRead,
    MarketAlertRead,
    MarketBriefingRead,
    MarketMoverRead,
    MarketMoversRead,
    MarketPulseHeroRead,
    MarketPulsePreviousSnapshot,
    MarketPulseRead,
    MarketPulseSummaryRead,
    OpportunityScoreRead,
    PulseChangeRead,
    PulseCoverageRead,
    PulseScoreBreakdownRead,
    SinceLastVisitRead,
    TodayInsightRead,
)
from app.modules.market_pulse.market_pulse_snapshot_repository import (
    MarketPulseSnapshotRepository,
    PulseSnapshotIdentity,
    get_market_pulse_snapshot_repository,
)
from app.modules.market_pulse.pulse_score import (
    build_conviction_insight,
    build_pulse_trigger,
    build_why_here,
    compute_pulse_score,
    derive_pulse_focus_label,
    get_volume_ratio,
    meets_focus_threshold,
)
from app.modules.market_universe.market_universe_compute import technical_snapshot_from_read
from app.modules.market_universe.market_universe_service import (
    CanonicalUniverseSnapshot,
    MarketUniverseService,
    ServingIdentity,
    UniverseCacheUnavailableError,
    get_market_universe_service,
)
from app.modules.stock_details.decision.entry_applicability import is_current_entry_trigger
from app.modules.stock_details.decision.technical import TechnicalSnapshot
from app.modules.stock_details.stock_details_schemas import TraderDecisionSummaryRead

DHAKA = ZoneInfo("Asia/Dhaka")
logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class _FinishedScope:
    """One publication, market status and Dhaka day that a finished answer belongs to."""

    exchange: ExchangeCode
    identity: ServingIdentity
    market_status: MarketSessionStatus
    day: date

    def key(self, section: str) -> str:
        return pulse_finished_cache_key(
            section, self.exchange, self.identity, market_status=self.market_status, day=self.day
        )


@dataclass(frozen=True)
class PulsePresentationRow:
    stock: object
    snapshot: TechnicalSnapshot
    decision: TraderDecisionSummaryRead
    score: object
    label: PulseFocusLabel
    measured_change_percent: Fraction | None = None
    change_basis_available: bool = True




def _comparable_previous_snapshot(
    previous: MarketPulsePreviousSnapshot | None,
) -> MarketPulsePreviousSnapshot | None:
    if (
        previous is None
        or previous.score_version != PULSE_SCORE_VERSION
        or previous.decision_taxonomy_version != DECISION_TAXONOMY_VERSION
    ):
        return None
    return previous


def _seen_decision_date(previous: MarketPulsePreviousSnapshot | None) -> date | None:
    """The decision session the reader last saw.

    During market hours the page shows today's prices with the previous session's
    decision, so the price time alone would make every daytime visit look current.
    """
    if previous is None:
        return None
    if previous.decision_session_date is not None:
        return previous.decision_session_date
    return previous.last_synced_at.date() if previous.last_synced_at else None


def _label_tone(label: PulseFocusLabel) -> str:
    if label in {
        PulseFocusLabel.POTENTIAL_BUY_SETUP,
        PulseFocusLabel.SIGNAL_UPGRADE,
    }:
        return "positive"
    if label == PulseFocusLabel.VOLUME_BREAKOUT:
        return "info"
    if label == PulseFocusLabel.MOMENTUM_BUILDING:
        return "info"
    return "warning"


def _price_tone(change: float | None) -> str:
    if change is None or change == 0:
        return "neutral"
    return "positive" if change > 0 else "negative"


def _format_number(value: float | None) -> str:
    if value is None:
        return "N/A"
    return f"{value:,.2f}"


def _format_percent(value: float | None) -> str:
    if value is None:
        return "N/A"
    sign = "+" if value > 0 else ""
    return f"{sign}{value:.2f}%"


def _greeting(now: datetime | None = None) -> str:
    current = now or datetime.now(DHAKA)
    hour = current.hour
    if hour < 12:
        return "Good morning"
    if hour < 17:
        return "Good afternoon"
    return "Good evening"


def _format_time_label(iso: datetime | None) -> str | None:
    if iso is None:
        return None
    localized = iso.astimezone(DHAKA) if iso.tzinfo else iso.replace(tzinfo=DHAKA)
    return localized.strftime("%I:%M %p").lstrip("0")


def _format_relative_updated(iso: datetime | None) -> str | None:
    if iso is None:
        return None
    localized = iso.astimezone(DHAKA) if iso.tzinfo else iso.replace(tzinfo=DHAKA)
    diff_minutes = max(0, int((datetime.now(DHAKA) - localized).total_seconds() // 60))
    if diff_minutes < 1:
        return "Updated just now"
    if diff_minutes < 60:
        suffix = "" if diff_minutes == 1 else "s"
        return f"Updated {diff_minutes} minute{suffix} ago"
    hours = round(diff_minutes / 60)
    suffix = "" if hours == 1 else "s"
    return f"Updated {hours} hour{suffix} ago"


def _sparkline_points(snapshot: TechnicalSnapshot) -> list[float]:
    if snapshot.sparkline_closes:
        return list(snapshot.sparkline_closes)
    if snapshot.latest_price is not None and snapshot.previous_close is not None:
        return [float(snapshot.previous_close), float(snapshot.latest_price)]
    if snapshot.latest_price is not None:
        return [float(snapshot.latest_price)]
    return []


def _pulse_sort_key(row: PulsePresentationRow) -> tuple[float, float, str, str]:
    capacity = row.snapshot.median_turnover or row.snapshot.average_turnover or 0.0
    return (
        -float(row.score.total),
        -float(capacity),
        str(getattr(row.stock, "symbol", "")).casefold(),
        str(getattr(row.stock, "id", "")),
    )


def _stable_pulse_sort(rows: list[PulsePresentationRow]) -> list[PulsePresentationRow]:
    return sorted(rows, key=_pulse_sort_key)


def _sector_key(row: PulsePresentationRow) -> str:
    return (row.stock.sector or row.stock.category or "Unclassified").strip() or "Unclassified"


def _diversify_focus_list(
    rows: list[PulsePresentationRow],
    limit: int = PULSE_FOCUS_STOCK_LIMIT,
) -> list[PulsePresentationRow]:
    remaining = _stable_pulse_sort(rows)
    selected: list[PulsePresentationRow] = []
    sector_counts: dict[str, int] = {}

    while remaining and len(selected) < limit:
        top = remaining[0]
        top_sector = _sector_key(top)
        top_sector_count = sector_counts.get(top_sector, 0)
        under_cap = next(
            (
                row
                for row in remaining
                if sector_counts.get(_sector_key(row), 0) < PULSE_FOCUS_SECTOR_LIMIT
            ),
            None,
        )

        if top_sector_count < PULSE_FOCUS_SECTOR_LIMIT:
            chosen = top
        elif top_sector_count < PULSE_FOCUS_SECTOR_EXCEPTION_LIMIT and (
            under_cap is None
            or top.score.total - under_cap.score.total
            >= PULSE_FOCUS_SECTOR_EXCEPTION_SCORE_GAP
        ):
            chosen = top
        elif under_cap is not None:
            chosen = under_cap
        else:
            break

        remaining.remove(chosen)
        selected.append(chosen)
        chosen_sector = _sector_key(chosen)
        sector_counts[chosen_sector] = sector_counts.get(chosen_sector, 0) + 1

    return selected


def _select_monitor_rows(
    rows: list[PulsePresentationRow],
    focus_rows: list[PulsePresentationRow],
    *,
    limit: int = 3,
) -> list[PulsePresentationRow]:
    focus_ids = {str(getattr(row.stock, "id", "")) for row in focus_rows}
    return [
        row
        for row in _stable_pulse_sort(rows)
        if row.score.total >= PULSE_SCORE_MONITOR_THRESHOLD
        and str(getattr(row.stock, "id", "")) not in focus_ids
    ][:limit]


def _to_focus_stock_read(row: PulsePresentationRow, rank: int) -> FocusStockRead:
    change = float(row.measured_change_percent) if row.measured_change_percent is not None else row.snapshot.price_change_percent
    breakdown = row.score
    return FocusStockRead(
        eligibility_reason_codes=row.decision.eligibility_reason_codes,
        entry_readiness=row.decision.entry_readiness or "NOT_READY",
        controlling_reason_code=row.decision.primary_reason_code,
        non_holder_action=row.decision.non_holder_action,
        holder_action=row.decision.holder_action,
        controlling_reason=row.decision.primary_reason,
        decision_session_date=row.decision.canonical.as_of_date if row.decision.canonical else None,
        watch_level=row.snapshot.resistance,
        actionable_trigger=is_current_entry_trigger(row.decision.entry_applicability),
        entry_applicability=row.decision.entry_applicability,
        entry_risk_label=row.decision.trading_risk.label if row.decision.trading_risk else row.decision.risk_label,
        rank=rank,
        stock_id=getattr(row.stock, "id"),
        symbol=getattr(row.stock, "symbol"),
        name=getattr(row.stock, "name"),
        exchange=getattr(row.stock, "exchange"),
        pulse_score=breakdown.total,
        score_breakdown=PulseScoreBreakdownRead(
            trend=breakdown.trend,
            momentum=breakdown.momentum,
            volume=breakdown.volume,
            signal_boost=breakdown.signal_boost,
            risk_penalty=breakdown.risk_penalty,
            total=breakdown.total,
            contributors=breakdown.contributors,
            band=breakdown.band,
            score_version=breakdown.score_version,
        ),
        focus_label=row.label,
        label_tone=_label_tone(row.label),
        why_here=build_why_here(row.snapshot, row.decision, breakdown, row.label),
        trigger=build_pulse_trigger(row.snapshot, row.decision),
        action_summary=build_conviction_insight(row.snapshot, row.decision, breakdown, row.label),
        latest_price=_format_number(row.snapshot.latest_price),
        price_change_percent=_format_percent(change),
        price_tone=_price_tone(change),
        sparkline_points=_sparkline_points(row.snapshot),
        recommendation=row.decision.display_action.value,
    )


def _to_market_mover_read(row: PulsePresentationRow) -> MarketMoverRead:
    change = float(row.measured_change_percent) if row.measured_change_percent is not None else row.snapshot.price_change_percent
    turnover = row.snapshot.turnover
    return MarketMoverRead(
        symbol=getattr(row.stock, "symbol"),
        name=getattr(row.stock, "name"),
        exchange=getattr(row.stock, "exchange"),
        latest_price=_format_number(row.snapshot.latest_price),
        price_change_percent=_format_percent(change),
        price_tone=_price_tone(change),
        turnover=_format_number(turnover) if turnover else None,
    )


def _is_eligible_market_mover(row: PulsePresentationRow, session_trade_date: date | None) -> bool:
    return is_eligible_session_mover(row.snapshot, session_trade_date)


def _build_market_movers(
    rows: list[PulsePresentationRow],
    *,
    session_trade_date: date | None,
) -> MarketMoversRead:
    ranked = [row for row in rows if _is_eligible_market_mover(row, session_trade_date)]
    gainers = sorted(
        [row for row in ranked if (row.snapshot.price_change_percent or 0) > 0],
        key=lambda row: row.snapshot.price_change_percent or 0,
        reverse=True,
    )[:PULSE_MARKET_MOVERS_LIMIT]
    losers = sorted(
        [row for row in ranked if (row.snapshot.price_change_percent or 0) < 0],
        key=lambda row: row.snapshot.price_change_percent or 0,
    )[:PULSE_MARKET_MOVERS_LIMIT]
    return MarketMoversRead(
        gainers=[_to_market_mover_read(row) for row in gainers],
        losers=[_to_market_mover_read(row) for row in losers],
    )


def _alert_significance(alert_type: MarketAlertType, metric_value: float) -> str:
    if alert_type == MarketAlertType.UNUSUAL_VOLUME:
        if metric_value >= 5:
            return "HIGH"
        if metric_value >= 3:
            return "MEDIUM"
        return "WATCH"
    if alert_type == MarketAlertType.MOMENTUM_REVERSAL:
        if metric_value >= 2.5:
            return "HIGH"
        if metric_value >= 1.2:
            return "MEDIUM"
        return "WATCH"
    if alert_type == MarketAlertType.LIQUIDITY_SURGE:
        return "MEDIUM"
    if alert_type == MarketAlertType.SECTOR_ROTATION:
        if metric_value >= 6:
            return "HIGH"
        if metric_value >= 4:
            return "MEDIUM"
        return "WATCH"
    if alert_type == MarketAlertType.PULSE_SCORE_JUMP:
        if metric_value >= 15:
            return "HIGH"
        if metric_value >= 12:
            return "MEDIUM"
        return "WATCH"
    return "WATCH"


class MarketPulseService:
    def __init__(
        self,
        market_data_service: MarketDataService,
        universe_service: MarketUniverseService,
        redis: OptionalRedisClient,
        settings: Settings,
        snapshot_repository: MarketPulseSnapshotRepository | None = None,
    ) -> None:
        self.market_data_service = market_data_service
        self.universe_service = universe_service
        self.redis = redis
        self.settings = settings
        self.snapshot_repository = snapshot_repository

    @staticmethod
    def _opportunity_label(score: int) -> str:
        if score >= 68:
            return "Broad Attention Environment"
        if score >= 55:
            return "Selective Attention Environment"
        return "Limited Attention Environment"

    async def _resolve_opportunity_score(
        self,
        *,
        exchange: ExchangeCode,
        decision_date: date | None,
        briefing_rows: list[PulseBriefingRow],
        is_finalized: bool,
        identity: PulseSnapshotIdentity | None = None,
        payload_revision: str | None = None,
    ) -> OpportunityScoreRead:
        aggregate = compute_pulse_opportunity_aggregate(briefing_rows)
        result = OpportunityScoreRead(
            score=aggregate.score,
            label=self._opportunity_label(aggregate.score),
        )
        # History is an end-of-day observation.  A live/provisional score is useful
        # for the current screen, but must never be appended to the daily series.
        if not is_finalized or self.snapshot_repository is None or decision_date is None:
            return result

        identity = identity or PulseSnapshotIdentity(
            exchange=exchange,
            pulse_score_version=PULSE_SCORE_VERSION,
            strategy_version=TRADING_STRATEGY_VERSION,
            threshold_version=TRADING_THRESHOLD_VERSION,
            input_schema_version=TRADING_INPUT_SCHEMA_VERSION,
            decision_taxonomy_version=DECISION_TAXONOMY_VERSION,
        )
        return await self._with_opportunity_history(result, identity=identity, decision_date=decision_date,
            population_fingerprint=aggregate.eligible_population_fingerprint, payload_revision=payload_revision)

    async def _with_opportunity_history(
        self, result: OpportunityScoreRead, *, identity: PulseSnapshotIdentity, decision_date: date,
        payload_revision: str | None = None, population_fingerprint: str | None = None,
    ) -> OpportunityScoreRead:
        if self.snapshot_repository is None:
            return result
        finalized_dates = await self.market_data_service.list_recent_finalized_session_dates(
            exchange=identity.exchange,
            end_date=decision_date,
            limit=5,
        )
        snapshots = await self.snapshot_repository.list_for_sessions(
            identity=identity,
            session_dates=finalized_dates,
        )
        snapshots_by_date = {snapshot.session_date: snapshot for snapshot in snapshots}
        current_snapshot = snapshots_by_date.get(decision_date)
        if (
            current_snapshot is None
            or (payload_revision is not None and current_snapshot.universe_payload_revision != payload_revision)
            or (population_fingerprint is not None and current_snapshot.eligible_population_fingerprint != population_fingerprint)
        ):
            if current_snapshot is not None:
                logger.warning(
                    "Pulse history lineage mismatch for %s %s; hiding non-comparable history",
                    identity.exchange.value,
                    decision_date,
                )
            return result

        revisions = (await self.snapshot_repository.current_publication_revisions(identity.exchange, finalized_dates)
                     if payload_revision is not None else None)
        contiguous_desc = []
        for session_date in finalized_dates:
            snapshot = snapshots_by_date.get(session_date)
            if (snapshot is None or snapshot.eligible_candidate_count < PULSE_HISTORY_MIN_ELIGIBLE_CANDIDATES
                or (revisions is not None and revisions.get(session_date) != snapshot.universe_payload_revision)):
                break
            contiguous_desc.append(snapshot)
        history = [snapshot.opportunity_score for snapshot in reversed(contiguous_desc)]
        result.history = history
        if len(history) >= 2:
            result.previous_session = history[-2]
            result.trend_label = pulse_history_trend_label(history[-1], history[-2])
        if len(history) == 5:
            result.weekly_average = int(round(sum(history) / len(history)))
        return result

    async def _cache_get(self, cache_key: str) -> dict | None:
        return await self.redis.get_json(cache_key)

    async def _cache_set(self, cache_key: str, payload: dict, *, empty_state: str) -> None:
        ttl_seconds = pulse_cache_ttl_seconds(self.settings, empty_state=empty_state)
        await self.redis.set_json(cache_key, payload, ttl_seconds=ttl_seconds)

    async def _delete_cache_key(self, cache_key: str) -> None:
        await self.redis.delete(cache_key)

    def _cached_decision_date_matches(
        self,
        *,
        coverage: PulseCoverageRead | None,
        decision_date: date | None,
    ) -> bool:
        if coverage is None:
            return False
        return coverage.decision_session_date == decision_date

    @staticmethod
    def _cached_generation_matches(
        *,
        market_sync_id: str | None,
        snapshot: CanonicalUniverseSnapshot,
    ) -> bool:
        # State is presentation metadata.  The cache content is reusable while
        # the immutable published generation remains unchanged.
        return market_sync_id == snapshot.generation.sync_id

    async def _load_cached_summary_if_valid(
        self,
        *,
        cache_key: str,
        snapshot: CanonicalUniverseSnapshot,
        decision_date: date | None,
    ) -> MarketPulseSummaryRead | None:
        cached = await self._cache_get(cache_key)
        if cached is None:
            return None

        try:
            summary = MarketPulseSummaryRead.model_validate(cached)
        except ValidationError:
            await self._delete_cache_key(cache_key)
            return None

        if summary.last_synced_at is None:
            await self._delete_cache_key(cache_key)
            return None

        if summary.last_synced_at != snapshot.generation.source_last_synced_at:
            return None

        if not self._cached_generation_matches(
            market_sync_id=summary.market_sync_id,
            snapshot=snapshot,
        ):
            return None

        if not self._cached_decision_date_matches(
            coverage=summary.coverage,
            decision_date=decision_date,
        ):
            return None

        return summary

    async def _load_cached_pulse_if_valid(
        self,
        *,
        cache_key: str,
        snapshot: CanonicalUniverseSnapshot,
        decision_date: date | None,
    ) -> MarketPulseRead | None:
        cached = await self._cache_get(cache_key)
        if cached is None:
            return None

        try:
            pulse = MarketPulseRead.model_validate(cached)
        except ValidationError:
            await self._delete_cache_key(cache_key)
            return None

        if pulse.last_synced_at is None:
            await self._delete_cache_key(cache_key)
            return None

        if pulse.last_synced_at != snapshot.generation.source_last_synced_at:
            return None

        if not self._cached_generation_matches(
            market_sync_id=pulse.market_sync_id,
            snapshot=snapshot,
        ):
            return None

        if not self._cached_decision_date_matches(
            coverage=pulse.coverage,
            decision_date=decision_date,
        ):
            return None

        return pulse

    async def _finished_scope(self, exchange: ExchangeCode) -> _FinishedScope | None:
        """Where the complete anonymous answer for the current publication lives."""

        if not getattr(self.redis, "is_available", True):
            return None
        identity = await self.universe_service.resolve_serving_identity(exchange=exchange)
        if identity is None:
            return None
        now = datetime.now(DHAKA)
        return _FinishedScope(exchange, identity, resolve_market_status(now, self.settings), now.date())

    async def _load_finished(self, scope: _FinishedScope, section: str, schema):
        key = scope.key(section)
        cached = await self._cache_get(key)
        if cached is None:
            return None
        try:
            return schema.model_validate(cached)
        except ValidationError:
            await self._delete_cache_key(key)
            return None

    async def _store_finished(self, scope: _FinishedScope, section: str, payload, *, started_at: datetime) -> None:
        # Store only an answer built from exactly the publication named by the key.
        if not (
            payload.decision_status == "CURRENT"
            and payload.market_sync_id == scope.identity.decision.sync_id
            and payload.quote_generation_id == scope.identity.quote.sync_id
            and payload.coverage is not None
            and payload.coverage.market_status == scope.market_status.value
        ):
            return
        items = [*payload.focus_stocks, *payload.monitor_candidates]
        deadlines = [item.entry_applicability.recheck_at for item in items if item.entry_applicability]
        deadlines += [item.top_setup.watch_valid_until for item in items if item.top_setup]
        ttl_seconds = pulse_finished_cache_ttl_seconds(
            self.settings,
            empty_state=payload.empty_state,
            deadlines=[deadline for deadline in deadlines if deadline is not None],
            started_at=started_at,
            now=datetime.now(DHAKA),
        )
        if ttl_seconds > 0:
            await self.redis.set_json(scope.key(section), payload.model_dump(mode="json"), ttl_seconds=ttl_seconds)

    async def _build_and_store_finished(self, scope: _FinishedScope) -> MarketPulseRead:
        """One full build fills both anonymous answers."""

        started_at = datetime.now(DHAKA)
        pulse = await self._build_market_pulse(exchange=scope.exchange, previous=None, display_name=None)
        await self._store_finished(scope, "response", pulse, started_at=started_at)
        await self._store_finished(scope, "summary", self._summary_from_pulse(pulse), started_at=started_at)
        return pulse

    async def _claim_build(self, scope: _FinishedScope, token: str) -> bool:
        return await self.redis.set_if_not_exists(
            scope.key("build"), token, ttl_seconds=PULSE_BUILD_LOCK_TTL_SECONDS
        )

    async def _release_build(self, scope: _FinishedScope, token: str) -> None:
        await self.redis.delete_if_value(scope.key("build"), token)

    async def _shared_answer(self, exchange: ExchangeCode, section: str, schema):
        """The finished anonymous answer, built by one request while the others wait.

        None when no current publication can be cached; the caller builds its own.
        """

        token, owner, waited = uuid4().hex, False, False
        give_up_at = monotonic() + PULSE_BUILD_WAIT_SECONDS
        scope = await self._finished_scope(exchange)
        try:
            while scope is not None:
                finished = await self._load_finished(scope, section, schema)
                if finished is not None:
                    return finished
                if owner or self.redis.coordination_failed or monotonic() >= give_up_at:
                    pulse = await self._build_and_store_finished(scope)
                    return pulse if section == "response" else self._summary_from_pulse(pulse)
                owner = await self._claim_build(scope, token)
                if not owner:
                    waited = True
                    await asyncio.sleep(PULSE_BUILD_POLL_SECONDS)
                elif waited:
                    # The other build left nothing here, usually because a new
                    # snapshot was published meanwhile. Follow the publication.
                    await self._release_build(scope, token)
                    owner = waited = False
                    scope = await self._finished_scope(exchange)
            return None
        finally:
            if owner:
                await self._release_build(scope, token)

    async def warm_shared_cache(self, *, exchange: ExchangeCode, replace: bool) -> str:
        """Prepare the anonymous answers ahead of readers: "built", "present" or "skipped"."""

        scope = await self._finished_scope(exchange)
        if scope is None:
            return "skipped"
        if replace:
            token = uuid4().hex
            owner = await self._claim_build(scope, token)
            try:
                await self._build_and_store_finished(scope)
            finally:
                if owner:
                    await self._release_build(scope, token)
            return "built"
        schemas = {"response": MarketPulseRead, "summary": MarketPulseSummaryRead}
        for section in PULSE_CACHE_KEY_NAMES:
            if await self._cache_get(scope.key(section)) is None:
                await self._shared_answer(exchange, section, schemas[section])
                return "built"
        return "present"

    async def get_market_pulse(
        self,
        *,
        exchange: ExchangeCode,
        previous: MarketPulsePreviousSnapshot | None,
        display_name: str | None = None,
    ) -> MarketPulseRead:
        if uses_shared_pulse_cache(previous, display_name):
            shared = await self._shared_answer(exchange, "response", MarketPulseRead)
            if shared is not None:
                return shared
        return await self._build_market_pulse(exchange=exchange, previous=previous, display_name=display_name)

    async def _build_market_pulse(
        self,
        *,
        exchange: ExchangeCode,
        previous: MarketPulsePreviousSnapshot | None,
        display_name: str | None,
    ) -> MarketPulseRead:
        for _ in range(2):
            snapshot = await self.universe_service.get_canonical_universe(exchange=exchange)
            generation = snapshot.generation
            decision_date = generation.trade_date
            cache_key = pulse_cache_key("response", exchange, decision_date, generation.sync_id)
            if uses_shared_pulse_cache(previous, display_name):
                cached_pulse = await self._load_cached_pulse_if_valid(
                    cache_key=cache_key,
                    snapshot=snapshot,
                    decision_date=decision_date,
                )
                if cached_pulse is not None:
                    stamped = await self._stamp_pulse(cached_pulse, snapshot)
                    if await self.universe_service.is_generation_current(generation, exchange=exchange,
                            expected_status=(snapshot.updating, snapshot.withdrawn)):
                        return stamped
                    continue

            payload = await self._compute_market_pulse(
                exchange=exchange,
                previous=previous,
                display_name=display_name,
                snapshot=snapshot,
            )
            stamped = await self._stamp_pulse(payload, snapshot)
            if not await self.universe_service.is_generation_current(generation, exchange=exchange,
                    expected_status=(snapshot.updating, snapshot.withdrawn)):
                continue
            if uses_shared_pulse_cache(previous, display_name):
                await self._cache_set(
                    cache_key,
                    stamped.model_dump(mode="json"),
                    empty_state=stamped.empty_state,
                )
            return stamped
        raise UniverseCacheUnavailableError("Published market generation changed while Pulse was loading")

    async def get_market_pulse_summary(
        self,
        *,
        exchange: ExchangeCode,
        previous: MarketPulsePreviousSnapshot | None,
        display_name: str | None = None,
    ) -> MarketPulseSummaryRead:
        if uses_shared_pulse_cache(previous, display_name):
            shared = await self._shared_answer(exchange, "summary", MarketPulseSummaryRead)
            if shared is not None:
                return shared
        return await self._build_market_pulse_summary(
            exchange=exchange, previous=previous, display_name=display_name
        )

    @staticmethod
    def _summary_from_pulse(pulse: MarketPulseRead) -> MarketPulseSummaryRead:
        return MarketPulseSummaryRead(
            hero=pulse.hero,
            since_last_visit=pulse.since_last_visit,
            focus_stocks=pulse.focus_stocks,
            monitor_candidates=pulse.monitor_candidates,
            alerts=pulse.alerts,
            empty_state=pulse.empty_state,
            empty_message=pulse.empty_message,
            data_quality_note=pulse.data_quality_note,
            coverage=pulse.coverage,
            last_synced_at=pulse.last_synced_at,
            market_sync_id=pulse.market_sync_id,
            decision_generation_id=pulse.decision_generation_id,
            decision_status=pulse.decision_status,
            quote_generation_id=pulse.quote_generation_id,
            data_state=pulse.data_state,
        )

    async def _build_market_pulse_summary(
        self,
        *,
        exchange: ExchangeCode,
        previous: MarketPulsePreviousSnapshot | None,
        display_name: str | None,
    ) -> MarketPulseSummaryRead:
        for _ in range(2):
            snapshot = await self.universe_service.get_canonical_universe(exchange=exchange)
            generation = snapshot.generation
            decision_date = generation.trade_date
            cache_key = pulse_cache_key("summary", exchange, decision_date, generation.sync_id)
            if uses_shared_pulse_cache(previous, display_name):
                cached_summary = await self._load_cached_summary_if_valid(
                    cache_key=cache_key,
                    snapshot=snapshot,
                    decision_date=decision_date,
                )
                if cached_summary is not None:
                    stamped = await self._stamp_summary(cached_summary, snapshot)
                    if await self.universe_service.is_generation_current(generation, exchange=exchange,
                            expected_status=(snapshot.updating, snapshot.withdrawn)):
                        return stamped
                    continue

            pulse = await self._compute_market_pulse(
                exchange=exchange,
                previous=previous,
                display_name=display_name,
                snapshot=snapshot,
            )
            stamped_pulse = await self._stamp_pulse(pulse, snapshot)
            if not await self.universe_service.is_generation_current(generation, exchange=exchange,
                    expected_status=(snapshot.updating, snapshot.withdrawn)):
                continue
            summary = self._summary_from_pulse(stamped_pulse)
            if uses_shared_pulse_cache(previous, display_name):
                await self._cache_set(
                    cache_key,
                    summary.model_dump(mode="json"),
                    empty_state=summary.empty_state,
                )
            return summary
        raise UniverseCacheUnavailableError("Published market generation changed while Pulse was loading")

    async def get_market_pulse_briefing(
        self,
        *,
        exchange: ExchangeCode,
        display_name: str | None = None,
    ) -> MarketBriefingRead | None:
        pulse = await self.get_market_pulse(
            exchange=exchange,
            previous=None,
            display_name=display_name,
        )
        return self.briefing_from_pulse(pulse)

    @staticmethod
    def briefing_from_pulse(pulse: MarketPulseRead) -> MarketBriefingRead | None:
        if pulse.briefing is None:
            return None
        return pulse.briefing.model_copy(
            update={
                "decision_generation_id": pulse.market_sync_id,
                "market_sync_id": pulse.market_sync_id,
                "decision_status": pulse.decision_status,
                "decision_session_date": pulse.coverage.decision_session_date
                if pulse.coverage
                else None,
            }
        )

    async def _stamp_pulse(
        self, pulse: MarketPulseRead,
        snapshot: CanonicalUniverseSnapshot,
    ) -> MarketPulseRead:
        pulse = await self._refresh_current_fields(pulse, snapshot)
        generation = snapshot.generation
        status = "UNAVAILABLE" if snapshot.withdrawn else "UPDATING" if snapshot.updating else "CURRENT"
        coverage = pulse.coverage.model_copy(
            update={
                "decision_session_date": generation.trade_date,
                "trade_date": generation.trade_date,
                "session_trade_date": generation.trade_date,
                "market_sync_id": generation.sync_id,
                "decision_generation_id": generation.sync_id,
                "decision_status": status,
                "data_state": generation.data_state,
            }
        )
        return pulse.model_copy(
            update={
                "coverage": coverage,
                "last_synced_at": generation.source_last_synced_at,
                "market_sync_id": generation.sync_id,
                "decision_generation_id": generation.sync_id,
                "decision_status": status,
                "data_state": generation.data_state,
            }
        )

    async def _stamp_summary(
        self, summary: MarketPulseSummaryRead,
        snapshot: CanonicalUniverseSnapshot,
    ) -> MarketPulseSummaryRead:
        summary = await self._refresh_current_fields(summary, snapshot)
        generation = snapshot.generation
        status = "UNAVAILABLE" if snapshot.withdrawn else "UPDATING" if snapshot.updating else "CURRENT"
        coverage = summary.coverage.model_copy(
            update={
                "decision_session_date": generation.trade_date,
                "trade_date": generation.trade_date,
                "session_trade_date": generation.trade_date,
                "market_sync_id": generation.sync_id,
                "decision_generation_id": generation.sync_id,
                "decision_status": status,
                "data_state": generation.data_state,
            }
        )
        return summary.model_copy(
            update={
                "coverage": coverage,
                "last_synced_at": generation.source_last_synced_at,
                "market_sync_id": generation.sync_id,
                "decision_generation_id": generation.sync_id,
                "decision_status": status,
                "data_state": generation.data_state,
            }
        )

    async def _refresh_current_fields(self, payload, snapshot):
        from app.modules.market_data.breadth import breadth_facts
        exchange = snapshot.rows[0].stock.exchange if snapshot.rows else ExchangeCode.DSE
        projected = await self.universe_service.project_current_entries(snapshot, exchange=exchange)
        by_id = {row.stock.id: row for row in projected.rows}
        freshness = await self.market_data_service.get_market_freshness(exchange=exchange)
        def refresh(items):
            result = []
            for item in items:
                row = by_id.get(item.stock_id)
                applicability = row.entry_applicability if row else None
                comparison = row.public_comparison if row else None
                label = item.focus_label
                if row and row.decision:
                    previous_action = comparison.previous_action if comparison and comparison.status != "UNCOMPARABLE" else None
                    label = derive_pulse_focus_label(technical_snapshot_from_read(row.technical_snapshot), row.decision,
                        item.score_breakdown, previous_recommendation=previous_action)
                presentation = {}
                if row and row.decision:
                    technical = technical_snapshot_from_read(row.technical_snapshot)
                    presentation = {"focus_label": label, "label_tone": _label_tone(label),
                        "why_here": build_why_here(technical, row.decision, item.score_breakdown, label),
                        "action_summary": build_conviction_insight(technical, row.decision, item.score_breakdown, label)}
                result.append(item.model_copy(update={
                    **presentation,
                    "display_quote": row.display_quote if row else None,
                    "measured_facts": row.measured_facts if row else None,
                    "decision_taxonomy_version": row.decision.decision_taxonomy_version if row and row.decision else None,
                    "non_holder_action": row.decision.non_holder_action if row and row.decision else None,
                    "holder_action": row.decision.holder_action if row and row.decision else None,
                    "eligibility_reason_codes": row.decision.eligibility_reason_codes if row and row.decision else None,
                    "public_comparison": comparison,
                    "entry_applicability": applicability,
                    "actionable_trigger": is_current_entry_trigger(applicability),
                    "entry_risk_label": row.decision.trading_risk.label if row and row.decision and row.decision.trading_risk else None,
                    "top_setup": row.top_setup if row else None,
                }))
            return result
        eligible = [row for row in snapshot.rows if is_eligible_pulse_candidate(row, snapshot.generation.trade_date)]
        breadth_values = [measured_price_change(row.technical_snapshot, row.session) for row in eligible]
        breadth = breadth_facts([value if value is not None else measured_price_change(row.technical_snapshot) for row, value in zip(eligible, breadth_values, strict=True)],
            cohort="CANONICAL_ELIGIBLE_SAME_SESSION", band=0.05, source="canonical_completed_session",
            as_of_date=snapshot.generation.trade_date)
        coverage = (payload.coverage or PulseCoverageRead()).model_copy(update={
            "quote_session_date": getattr(projected.quote_generation, "trade_date", None) if projected.quote_generation else None,
            "market_status": freshness.market_status.value, "breadth": breadth,
            "quote_generation_id": projected.quote_generation.sync_id if projected.quote_generation else None,
        })
        setup_rows = sorted((row for row in projected.rows if row.top_setup), key=lambda row: row.top_setup.rank)
        def focus_item(row, rank, *, review_only=False):
            technical = technical_snapshot_from_read(row.technical_snapshot)
            score = compute_pulse_score(technical, row.decision)
            presentation = PulsePresentationRow(stock=row.stock, snapshot=technical, decision=row.decision,
                score=score, label=derive_pulse_focus_label(technical, row.decision, score),
                measured_change_percent=measured_price_change(row.technical_snapshot, row.session))
            return _to_focus_stock_read(presentation, rank).model_copy(update={"review_only": review_only})

        setup_items = [focus_item(row, row.top_setup.rank) for row in setup_rows[:5]]
        review_rows = []
        if len(setup_items) < 5:
            for row in projected.rows:
                assessment = row.entry_applicability or (row.decision.entry_applicability if row.decision else None)
                if (not row.top_setup and row.eligibility and row.eligibility.status == "ELIGIBLE"
                        and row.decision and row.decision.display_action == "POTENTIAL_BUY" and row.shortlist
                        and assessment and assessment.status == "UNVERIFIED"
                        and assessment.reason_code in {"PATH_INCOMPLETE", "COVERAGE_UNKNOWN", "SESSION_SETTLING"}):
                    review_rows.append(row)
            review_rows.sort(key=lambda row: row.shortlist.entry_rank)
        review_items = [focus_item(row, rank, review_only=True)
                        for rank, row in enumerate(review_rows[:5 - len(setup_items)], len(setup_items) + 1)]
        selected_ids = {item.stock_id for item in [*setup_items, *review_items]}
        # Legacy monitors remain available for context and never stand in for review candidates.
        monitor_by_id = {item.stock_id: item for item in [*payload.monitor_candidates, *payload.focus_stocks]
            if not item.review_only and item.stock_id not in selected_ids}
        update = {"focus_stocks": refresh(setup_items), "monitor_candidates": refresh([*review_items, *list(monitor_by_id.values())[:3]]),
            "coverage": coverage, "quote_generation_id": projected.quote_generation.sync_id if projected.quote_generation else None,
            "hero": payload.hero.model_copy(update={"session_label": freshness.market_status.value.replace("_", " ")})}
        if isinstance(payload, MarketPulseRead) and payload.briefing:
            changed = [item for item in update["focus_stocks"] if item.public_comparison and item.public_comparison.status == "CHANGED" and item.public_comparison.current_action == "POTENTIAL_BUY"]
            upgraded = [item for item in changed if item.public_comparison.previous_action in {"WAIT", "HOLD"}]
            from app.modules.market_pulse.market_pulse_briefing import measured_price_leader
            from app.modules.market_pulse.market_pulse_schemas import LeadershipCardRead
            leader = measured_price_leader((row, measured_price_change(row.technical_snapshot, row.session)) for row in eligible)
            cards = [card for card in payload.briefing.leadership.cards if card.kind != "stock"]
            if leader is not None:
                technical = technical_snapshot_from_read(leader.technical_snapshot)
                cards.append(LeadershipCardRead(kind="stock", title="Price-change Leader", name=leader.stock.symbol,
                    detail=_format_percent(measured_price_change(leader.technical_snapshot, leader.session)), subtitle=f"Session price leader · {snapshot.generation.trade_date}",
                    tone=_price_tone(measured_price_change(leader.technical_snapshot, leader.session)), href=f"/stocks/{leader.stock.exchange.value}/{leader.stock.symbol}",
                    sparkline_points=_sparkline_points(technical)))
            leadership = payload.briefing.leadership.model_copy(update={
                "cards": cards,
                "fresh_buy_signals": [item.symbol for item in changed],
                "fresh_new_count": len(changed) - len(upgraded), "fresh_upgraded_count": len(upgraded),
            })
            score = payload.briefing.opportunity_score
            if score is not None:
                score = OpportunityScoreRead(score=score.score, label=score.label)
                source = snapshot.payload
                if (not snapshot.updating and not snapshot.withdrawn and source.decision_status == "CURRENT"
                    and snapshot.generation.data_state == MarketDataState.FINALIZED and source.payload_revision):
                    score = await self._with_opportunity_history(score,
                        identity=PulseSnapshotIdentity.from_publication(exchange, source),
                        decision_date=snapshot.generation.trade_date, payload_revision=source.payload_revision)
            update["briefing"] = payload.briefing.model_copy(update={"breadth": breadth, "leadership": leadership, "opportunity_score": score})
        if getattr(payload, "hero", None):
            update["hero"] = update.get("hero", payload.hero).model_copy(update={"focus_count": len(setup_items), "recent_focus_count": min(payload.hero.recent_focus_count, len(setup_items))})
        if getattr(payload, "since_last_visit", None):
            update["since_last_visit"] = payload.since_last_visit.model_copy(update={"new_focus_count": min(payload.since_last_visit.new_focus_count, len(setup_items))})
        return payload.model_copy(update=update)

    async def _compute_market_pulse(
        self,
        *,
        exchange: ExchangeCode,
        previous: MarketPulsePreviousSnapshot | None,
        display_name: str | None = None,
        snapshot: CanonicalUniverseSnapshot,
    ) -> MarketPulseRead:
        decision_updating = snapshot.updating
        generation = snapshot.generation
        decision_date = generation.trade_date
        universe_rows = snapshot.rows
        summaries = await self.market_data_service.list_daily_market_summaries(
            exchange=exchange,
            limit=30,
            offset=0,
            end_date=decision_date,
        )

        # Client snapshots created before this score version are accepted for
        # compatibility, but are not comparable enough to drive deltas or labels.
        previous = _comparable_previous_snapshot(previous)
        # Source corrections are not a new session or a new-session signal.
        seen_decision_date = _seen_decision_date(previous)
        if seen_decision_date is not None and seen_decision_date >= decision_date:
            previous = None

        scored_rows: list[PulsePresentationRow] = []

        for universe_row in universe_rows:
            if not is_eligible_pulse_candidate(universe_row, decision_date):
                continue
            snapshot = technical_snapshot_from_read(universe_row.technical_snapshot)
            decision = universe_row.decision
            score = compute_pulse_score(snapshot, decision)
            previous_enum = None  # Transition claims are projected from verified public pairs at read time.

            label = derive_pulse_focus_label(
                snapshot,
                decision,
                score,
                previous_recommendation=previous_enum,
            )
            measured_change = measured_price_change(snapshot, universe_row.session)
            scored_rows.append(
                PulsePresentationRow(
                    stock=universe_row.stock,
                    snapshot=snapshot,
                    decision=decision,
                    score=score,
                    label=label,
                    measured_change_percent=measured_change,
                    change_basis_available=measured_change is not None,
                )
            )

        from app.modules.market_universe.top_setups import project_top_setups
        setup_order = {row.stock.id: row.top_setup.rank for row in project_top_setups(universe_rows) if row.top_setup}
        selected = sorted((row for row in scored_rows if row.stock.id in setup_order), key=lambda row: setup_order[row.stock.id])
        focus_reads = [_to_focus_stock_read(row, index + 1) for index, row in enumerate(selected)]

        monitor_rows = _select_monitor_rows(scored_rows, selected)
        monitor_reads = [_to_focus_stock_read(row, index + 1) for index, row in enumerate(monitor_rows)]

        last_synced = generation.source_last_synced_at
        changes, new_focus_count = self._build_changes(scored_rows, focus_reads, previous, last_synced)
        alerts = self._build_alerts(scored_rows, previous, last_synced)
        new_alerts_count = len([alert for alert in alerts if previous and alert.id not in previous.alert_ids])

        hero_stocks = focus_reads if focus_reads else monitor_reads
        greeting_name = f", {display_name.strip()}" if display_name and display_name.strip() else ""

        hero = MarketPulseHeroRead(
            greeting=f"{_greeting()}{greeting_name}",
            attention_headline="Session overview",
            attention_subline="A quick read on what's moving the market and what deserves attention.",
            last_updated_label=_format_time_label(last_synced),
            relative_updated_label=_format_relative_updated(last_synced),
            session_label=resolve_market_status(
                datetime.now(DHAKA), self.settings
            ).value.replace("_", " "),
            focus_count=len(hero_stocks),
            recent_focus_count=new_focus_count,
        )

        since_last_visit = self._build_since_last_visit(previous, changes, new_focus_count, new_alerts_count)
        today_insight = self._build_today_insight(scored_rows, focus_reads)
        market_movers = _build_market_movers(scored_rows, session_trade_date=decision_date)
        briefing_rows = [
            PulseBriefingRow(
                stock=row.stock,
                snapshot=row.snapshot,
                decision=row.decision,
                score=row.score,
                measured_change_percent=row.measured_change_percent,
                change_basis_available=row.change_basis_available,
            )
            for row in scored_rows
        ]
        opportunity_score = await self._resolve_opportunity_score(
            exchange=exchange,
            decision_date=decision_date,
            briefing_rows=briefing_rows,
            is_finalized=False,  # Both cold and warm responses attach verified history at publication stamping.
        )
        briefing = build_market_briefing(
            briefing_rows,
            focus_reads,
            monitor_reads,
            alerts,
            opportunity_score=opportunity_score,
            market_summaries=summaries,
            format_number=_format_number,
            format_percent=_format_percent,
            price_tone=_price_tone,
            sparkline_points=_sparkline_points,
        )

        suspicious_count = sum(
            1
            for row in universe_rows
            if row.technical_snapshot.data_quality == DataQualityFlag.SUSPICIOUS
        )
        empty_state = "none"
        empty_message: str | None = None

        if last_synced is None and not scored_rows:
            empty_state = "waiting-snapshot"
            empty_message = "Market Pulse is waiting for the next DSE snapshot."
        elif len(scored_rows) < 20:
            empty_state = "insufficient-history"
            empty_message = "Not enough recent price history to rank attention reliably."
        elif not focus_reads:
            empty_state = "no-attention"
            empty_message = "No stocks crossed the attention threshold yet."

        return MarketPulseRead(
            hero=hero,
            since_last_visit=since_last_visit,
            briefing=briefing,
            focus_stocks=focus_reads,
            monitor_candidates=monitor_reads,
            today_insight=today_insight,
            changes=changes,
            alerts=alerts,
            market_movers=market_movers,
            empty_state=empty_state,
            empty_message=empty_message,
            data_quality_note=(
                "Some sector comparisons lack an exact source price-change basis."
                if any(not row.change_basis_available for row in scored_rows)
                else
                f"{suspicious_count} instruments flagged for data quality review."
                if suspicious_count > 0
                else None
            ),
            coverage=PulseCoverageRead(
                decision_session_date=decision_date,
                trade_date=generation.trade_date,
                session_trade_date=decision_date,
                universe_candidate_count=len(universe_rows),
                eligible_candidate_count=len(scored_rows),
                excluded_candidate_count=max(0, len(universe_rows) - len(scored_rows)),
                market_sync_id=generation.sync_id,
                data_state=generation.data_state,
            ),
            market_sync_id=generation.sync_id,
            decision_generation_id=generation.sync_id,
            decision_status="UPDATING" if decision_updating else "CURRENT",
            data_state=generation.data_state,
        )

    def _build_since_last_visit(
        self,
        previous: MarketPulsePreviousSnapshot | None,
        changes: list[PulseChangeRead],
        new_focus_count: int,
        new_alerts_count: int,
    ) -> SinceLastVisitRead:
        if previous is None or previous.last_synced_at is None:
            return SinceLastVisitRead(
                visible=False,
                new_changes_count=0,
                new_focus_count=0,
                new_alerts_count=0,
                summary_label="",
            )

        parts: list[str] = []
        if changes:
            suffix = "" if len(changes) == 1 else "s"
            parts.append(f"{len(changes)} new change{suffix}")
        if new_focus_count > 0:
            suffix = "" if new_focus_count == 1 else "s"
            parts.append(f"{new_focus_count} new focus stock{suffix}")
        if new_alerts_count > 0:
            suffix = "" if new_alerts_count == 1 else "s"
            parts.append(f"{new_alerts_count} new market alert{suffix}")

        return SinceLastVisitRead(
            visible=True,
            new_changes_count=len(changes),
            new_focus_count=new_focus_count,
            new_alerts_count=new_alerts_count,
            summary_label=parts and " Â· ".join(parts) or "No new changes since your last visit",
        )

    def _build_today_insight(
        self,
        rows: list[PulsePresentationRow],
        focus_reads: list[FocusStockRead],
    ) -> TodayInsightRead | None:
        sector_volume: dict[str, int] = {}
        for row in rows:
            ratio = get_volume_ratio(row.snapshot)
            if ratio is not None and ratio >= VOLUME_EXPANSION_RATIO:
                sector = (row.stock.sector or row.stock.category or "Unclassified").strip() or "Unclassified"
                sector_volume[sector] = sector_volume.get(sector, 0) + 1

        hot_sector = max(sector_volume.items(), key=lambda item: item[1], default=None)
        if hot_sector and hot_sector[1] >= 3:
            name, count = hot_sector
            return TodayInsightRead(
                title=f"{name} sector attracting unusual volume",
                explanation=f"Multiple {name} names are trading with expanded participation in the recorded session, making the group worth a closer read.",
                supporting_fact=f"{count} stocks in this sector are above {VOLUME_EXPANSION_RATIO}x prior-session median volume.",
                tone="info",
            )

        focus_sectors: dict[str, int] = {}
        focus_stock_ids = {str(stock.stock_id) for stock in focus_reads}
        for row in rows:
            if str(row.stock.id) not in focus_stock_ids:
                continue
            sector = (row.stock.sector or row.stock.category or "Unclassified").strip() or "Unclassified"
            focus_sectors[sector] = focus_sectors.get(sector, 0) + 1

        concentrated = next(((name, count) for name, count in focus_sectors.items() if count >= 3), None)
        if concentrated:
            name, count = concentrated
            return TodayInsightRead(
                title=f"Multiple focus candidates emerging in {name}",
                explanation=f"Several {name} stocks crossed the attention threshold together, showing group-level participation rather than an isolated move.",
                supporting_fact=f"{count} stocks from this sector are in focus for this session.",
                tone="positive",
            )

        improving = [
            row
            for row in rows
            if row.snapshot.trend == TrendDirection.UPTREND and (row.snapshot.price_change_percent or 0) > 0.5
        ]
        if rows and len(improving) / len(rows) >= 0.45 and len(improving) >= 12:
            return TodayInsightRead(
                title="Broad momentum improvement across the market",
                explanation="Positive momentum is present beyond a handful of leaders while volume confirmation remains necessary.",
                supporting_fact=f"{len(improving)} stocks are in uptrends with positive session moves.",
                tone="positive",
            )

        return None

    def _build_changes(
        self,
        rows: list[PulsePresentationRow],
        focus_reads: list[FocusStockRead],
        previous: MarketPulsePreviousSnapshot | None,
        last_synced: datetime | None,
    ) -> tuple[list[PulseChangeRead], int]:
        if previous is None:
            return [], 0

        time_label = _format_time_label(last_synced) or "Latest"
        current_focus_ids = {str(stock.stock_id) for stock in focus_reads}
        previous_focus_ids = {str(stock_id) for stock_id in previous.focus_stock_ids}
        changes: list[PulseChangeRead] = []
        new_focus_count = 0

        for stock in focus_reads:
            stock_id = str(stock.stock_id)
            if stock_id not in previous_focus_ids:
                new_focus_count += 1
                changes.append(
                    PulseChangeRead(
                        id=f"entered-{stock_id}",
                        time_label=time_label,
                        change_type="entered-focus",
                        title=f"{stock.symbol} entered Focus List",
                        description=f"Pulse Score reached {stock.pulse_score} with {stock.focus_label.value}.",
                        badge="New Focus",
                        badge_tone="positive",
                        symbol=stock.symbol,
                        exchange=stock.exchange,
                    )
                )

        for previous_id in previous_focus_ids:
            if previous_id not in current_focus_ids:
                row = next((item for item in rows if str(item.stock.id) == previous_id), None)
                if row is None:
                    continue
                changes.append(
                    PulseChangeRead(
                        id=f"exited-{previous_id}",
                        time_label=time_label,
                        change_type="exited-focus",
                        title=f"{row.stock.symbol} exited Focus List",
                        description="Attention score fell below the session threshold.",
                        badge="Exited",
                        badge_tone="warning",
                        symbol=row.stock.symbol,
                        exchange=row.stock.exchange,
                    )
                )

        for row in rows:
            stock_id = str(row.stock.id)
            previous_score = previous.scores.get(stock_id)
            if previous_score is None:
                continue

            delta = row.score.total - previous_score
            if delta >= PULSE_SCORE_JUMP_THRESHOLD:
                changes.append(
                    PulseChangeRead(
                        id=f"score-{stock_id}",
                        time_label=time_label,
                        change_type="score-jump",
                        title=f"{row.stock.symbol} Pulse Score +{delta}",
                        description=", ".join(row.score.contributors) or "Attention score improved materially.",
                        badge=f"+{delta} points",
                        badge_tone="positive",
                        symbol=row.stock.symbol,
                        exchange=row.stock.exchange,
                    )
                )

            previous_rec = previous.recommendations.get(stock_id)
            current_rec = row.decision.display_action.value
            if previous_rec and previous_rec != current_rec:
                changes.append(
                    PulseChangeRead(
                        id=f"rec-{stock_id}",
                        time_label=time_label,
                        change_type="recommendation-shift",
                        title=f"{row.stock.symbol} {previous_rec} â†’ {current_rec}",
                        description=row.decision.reason,
                        badge=(
                            "Potential Buy"
                            if current_rec == "POTENTIAL_BUY"
                            else "New Decision"
                        ),
                        badge_tone=(
                            "positive" if current_rec == "POTENTIAL_BUY" else "info"
                        ),
                        symbol=row.stock.symbol,
                        exchange=row.stock.exchange,
                    )
                )

        return changes[:5], new_focus_count

    def _build_alerts(
        self,
        rows: list[PulsePresentationRow],
        previous: MarketPulsePreviousSnapshot | None,
        last_synced: datetime | None = None,
    ) -> list[MarketAlertRead]:
        alerts: list[MarketAlertRead] = []
        time_label = _format_time_label(last_synced)

        unusual_volume = max(
            (
                row
                for row in rows
                if (get_volume_ratio(row.snapshot) or 0) >= VOLUME_EXPANSION_RATIO
            ),
            key=lambda row: get_volume_ratio(row.snapshot) or 0,
            default=None,
        )
        if unusual_volume is not None:
            ratio = get_volume_ratio(unusual_volume.snapshot)
            assert ratio is not None
            change = unusual_volume.snapshot.price_change_percent
            alerts.append(
                MarketAlertRead(
                    id=f"alert-volume-{unusual_volume.stock.id}",
                    alert_type=MarketAlertType.UNUSUAL_VOLUME,
                    event_title="Unusual Volume Detected",
                    event_explanation=f"{ratio:.1f}x normal volume activity detected.",
                    why_it_matters="Trading participation is above the stock's recent volume baseline.",
                    metric_label=f"{ratio:.1f}x normal",
                    significance=_alert_significance(MarketAlertType.UNUSUAL_VOLUME, ratio),
                    time_label=time_label,
                    symbol=unusual_volume.stock.symbol,
                    exchange=unusual_volume.stock.exchange,
                    latest_price=_format_number(unusual_volume.snapshot.latest_price),
                    price_change_percent=_format_percent(change),
                    price_tone=_price_tone(change),
                )
            )

        momentum_reversal = next(
            (
                row
                for row in rows
                if row.snapshot.trend != TrendDirection.UPTREND
                and (row.snapshot.price_change_percent or 0) > 1.2
                and row.snapshot.rsi is not None
                and row.snapshot.rsi >= 48
            ),
            None,
        )
        if momentum_reversal is not None:
            change = momentum_reversal.snapshot.price_change_percent
            alerts.append(
                MarketAlertRead(
                    id=f"alert-reversal-{momentum_reversal.stock.id}",
                    alert_type=MarketAlertType.MOMENTUM_REVERSAL,
                    event_title="Momentum Reversal Forming",
                    event_explanation="Recovery forming against a weaker trend.",
                    why_it_matters="The current session is positive against a weaker canonical trend.",
                    metric_label=_format_percent(change),
                    significance=_alert_significance(MarketAlertType.MOMENTUM_REVERSAL, abs(change or 0)),
                    time_label=time_label,
                    symbol=momentum_reversal.stock.symbol,
                    exchange=momentum_reversal.stock.exchange,
                    latest_price=_format_number(momentum_reversal.snapshot.latest_price),
                    price_change_percent=_format_percent(change),
                    price_tone=_price_tone(change),
                )
            )

        liquidity_surge = max(rows, key=lambda row: row.snapshot.turnover or 0, default=None)
        if liquidity_surge is not None and (liquidity_surge.snapshot.turnover or 0) > 0:
            change = liquidity_surge.snapshot.price_change_percent
            alerts.append(
                MarketAlertRead(
                    id=f"alert-liquidity-{liquidity_surge.stock.id}",
                    alert_type=MarketAlertType.LIQUIDITY_SURGE,
                    event_title="Liquidity Surge",
                    event_explanation="Session turnover leader.",
                    why_it_matters="The stock has the highest current-session turnover in the eligible set.",
                    metric_label=_format_number(liquidity_surge.snapshot.turnover),
                    significance=_alert_significance(MarketAlertType.LIQUIDITY_SURGE, float(liquidity_surge.snapshot.turnover or 0)),
                    time_label=time_label,
                    symbol=liquidity_surge.stock.symbol,
                    exchange=liquidity_surge.stock.exchange,
                    latest_price=_format_number(liquidity_surge.snapshot.latest_price),
                    price_change_percent=_format_percent(change),
                    price_tone=_price_tone(change),
                )
            )

        sector_buckets: dict[str, list[float]] = {}
        for row in rows:
            sector = (row.stock.sector or row.stock.category or "Unclassified").strip() or "Unclassified"
            change = row.snapshot.price_change_percent or 0
            if change > 0.4:
                sector_buckets.setdefault(sector, []).append(change)

        rotation_sector = max(
            ((name, values) for name, values in sector_buckets.items() if len(values) >= 4),
            key=lambda item: sum(item[1]) / len(item[1]),
            default=None,
        )
        if rotation_sector is not None:
            name, values = rotation_sector
            avg_change = sum(values) / len(values)
            alerts.append(
                MarketAlertRead(
                    id=f"alert-sector-{name}",
                    alert_type=MarketAlertType.SECTOR_ROTATION,
                    event_title="Sector Price Leadership",
                    event_explanation=(
                        "Average of eligible sector winners above +0.4%; not the whole sector."
                    ),
                    why_it_matters="The price move is broader than a single eligible stock.",
                    metric_label=f"{len(values)} winners only",
                    significance=_alert_significance(MarketAlertType.SECTOR_ROTATION, float(len(values))),
                    time_label=time_label,
                    symbol=name,
                    exchange=None,
                    latest_price=_format_percent(avg_change),
                    price_change_percent=_format_percent(avg_change),
                    price_tone=_price_tone(avg_change),
                )
            )

        if previous is not None:
            score_jump = max(
                (
                    (row, row.score.total - previous.scores.get(str(row.stock.id), row.score.total))
                    for row in rows
                ),
                key=lambda item: item[1],
                default=(None, 0),
            )
            row, delta = score_jump
            if row is not None and delta >= 12:
                change = row.snapshot.price_change_percent
                alerts.append(
                    MarketAlertRead(
                        id=f"alert-score-{row.stock.id}",
                        alert_type=MarketAlertType.PULSE_SCORE_JUMP,
                        event_title="Pulse Score Jump",
                        event_explanation=f"{row.stock.symbol} attention score moved +{delta} points.",
                        why_it_matters="The versioned attention inputs changed enough to warrant review.",
                        metric_label=f"+{delta} points",
                        significance=_alert_significance(MarketAlertType.PULSE_SCORE_JUMP, float(delta)),
                        time_label=time_label,
                        symbol=row.stock.symbol,
                        exchange=row.stock.exchange,
                        latest_price=_format_number(row.snapshot.latest_price),
                        price_change_percent=_format_percent(change),
                        price_tone=_price_tone(change),
                    )
                )

        return alerts[:5]


def get_market_pulse_service(
    market_data_service: Annotated[MarketDataService, Depends(get_market_data_service)],
    universe_service: Annotated[MarketUniverseService, Depends(get_market_universe_service)],
    redis: Annotated[OptionalRedisClient, Depends(get_redis_client)],
    settings: Annotated[Settings, Depends(get_settings)],
    snapshot_repository: Annotated[
        MarketPulseSnapshotRepository, Depends(get_market_pulse_snapshot_repository)
    ],
) -> MarketPulseService:
    return MarketPulseService(
        market_data_service,
        universe_service,
        redis,
        settings,
        snapshot_repository=snapshot_repository,
    )


def parse_previous_snapshot(raw: str | None) -> MarketPulsePreviousSnapshot | None:
    if not raw:
        return None
    try:
        payload = json.loads(raw)
        return MarketPulsePreviousSnapshot.model_validate(payload)
    except (json.JSONDecodeError, ValueError):
        return None


def normalize_pulse_display_name(display_name: str | None) -> str | None:
    if not display_name:
        return None
    stripped = display_name.strip()
    return stripped or None


def uses_shared_pulse_cache(
    previous: MarketPulsePreviousSnapshot | None,
    display_name: str | None = None,
) -> bool:
    return previous is None and normalize_pulse_display_name(display_name) is None
