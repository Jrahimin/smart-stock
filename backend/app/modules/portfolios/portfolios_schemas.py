from datetime import date, datetime
from decimal import Decimal
from uuid import UUID
from typing import Literal

from pydantic import BaseModel, Field

from app.modules.portfolios.portfolio_cash import PortfolioCashAmount

from app.core.enums import (
    DecisionDisplayAction,
    ExchangeCode,
    HolderAction,
    NonHolderAction,
    MarketDataState,
    PortfolioAttentionCode,
    PortfolioAttentionSeverity,
    PortfolioPriceStatus,
    PortfolioWhatNextCode,
    RiskLevelLabel,
    ScannerConditionId,
    TrendDirection,
)
from app.modules.market_universe.market_universe_schemas import DisplayQuoteRead
from app.modules.portfolios.portfolio_event_dates import EventKind
from app.modules.stock_details.decision.comparison import HolderDecisionComparisonRead, PublicDecisionComparisonRead


class PortfolioEventRead(BaseModel):
    event_type: str
    event_date: date
    title: str
    summary: str | None = None


class PortfolioWorkspaceMetaRead(BaseModel):
    quote_generation_id: str | None = None
    decision_generation_id: str | None = None
    exchange: ExchangeCode
    market_sync_id: str | None = None
    decision_session_date: date | None = None
    decision_status: str = "UNAVAILABLE"
    published_market_date: date | None = None
    live_data_as_of: datetime | None = None
    data_state: MarketDataState = MarketDataState.STALE
    is_provisional: bool = False
    total_watchlisted: int = 0
    holding_count: int = 0
    valued_holding_count: int = 0
    costed_holding_count: int = 0


class PortfolioCashRead(BaseModel):
    portfolio_cash_bdt: PortfolioCashAmount


class PortfolioCashWrite(PortfolioCashRead):
    expected_portfolio_cash_bdt: PortfolioCashAmount


class PortfolioPulseRead(BaseModel):
    portfolio_cash_bdt: Decimal = Decimal("0")
    total_value_bdt: Decimal = Decimal("0")
    known_current_value: Decimal = Decimal("0")
    current_value_is_complete: bool = True
    known_invested_amount: Decimal = Decimal("0")
    invested_amount_is_complete: bool = True
    known_unrealized_gain_amount: Decimal = Decimal("0")
    known_unrealized_gain_percent: Decimal | None = None
    unrealized_gain_is_complete: bool = True
    estimated_daily_change_amount: Decimal = Decimal("0")
    estimated_daily_change_percent: Decimal | None = None
    daily_change_is_complete: bool = True
    holding_count: int = 0
    valued_holding_count: int = 0


class PortfolioHoldingRead(BaseModel):
    watchlist_item_id: UUID
    stock_id: UUID
    is_holding: bool = False
    symbol: str
    name: str
    exchange: ExchangeCode
    sector: str | None = None
    quantity: Decimal | None = None
    average_buy_price: Decimal | None = None
    note: str | None = None
    current_price: Decimal | None = None
    previous_close: Decimal | None = None
    price_change: Decimal | None = None
    price_change_percent: Decimal | None = None
    price_status: PortfolioPriceStatus = PortfolioPriceStatus.UNAVAILABLE
    mark_authority: Literal["RECORDED", "FINALIZED", "PROVISIONAL", "NO_TRADE"] | None = Field(default=None, exclude_if=lambda value: value is None)
    latest_trade_date: date | None = None
    display_quote: DisplayQuoteRead | None = None
    decision_session_date: date | None = None
    decision_taxonomy_version: str | None = None
    primary_reason_code: str | None = None
    public_comparison: PublicDecisionComparisonRead | None = None
    holder_comparison: HolderDecisionComparisonRead | None = None
    invested_amount: Decimal | None = None
    current_value: Decimal | None = None
    unrealized_gain_amount: Decimal | None = None
    unrealized_gain_percent: Decimal | None = None
    portfolio_weight: Decimal | None = None
    estimated_daily_change_amount: Decimal | None = None
    estimated_daily_contribution_percent: Decimal | None = None
    action: DecisionDisplayAction | None = None
    holder_action: HolderAction | None = None
    non_holder_action: NonHolderAction | None = None
    trend: TrendDirection = TrendDirection.UNKNOWN
    risk: RiskLevelLabel | None = None
    rsi: Decimal | None = None
    support: Decimal | None = None
    resistance: Decimal | None = None
    scanner_conditions: list[ScannerConditionId] = Field(default_factory=list)
    relevant_event: PortfolioEventRead | None = None
    decision_reason: str | None = None
    what_next_code: PortfolioWhatNextCode = PortfolioWhatNextCode.DATA_INCOMPLETE
    requires_attention: bool = False


class PortfolioAttentionRead(BaseModel):
    code: PortfolioAttentionCode
    severity: PortfolioAttentionSeverity
    stock_ids: list[UUID]
    symbols: list[str]
    count: int = Field(ge=1)


class PortfolioExposureRead(BaseModel):
    label: str
    current_value: Decimal
    weight_percent: Decimal


class PortfolioActionGroupRead(BaseModel):
    action: DecisionDisplayAction
    count: int
    current_value: Decimal


class PortfolioHolderActionGroupRead(BaseModel):
    holder_action: HolderAction | None = None
    count: int
    current_value: Decimal


class PortfolioPositionReferenceRead(BaseModel):
    stock_id: UUID
    symbol: str
    name: str
    amount: Decimal | None = None
    percent: Decimal | None = None


class PortfolioShapeRead(BaseModel):
    position_exposure: list[PortfolioExposureRead] = Field(default_factory=list)
    sector_exposure: list[PortfolioExposureRead] = Field(default_factory=list)
    action_groups: list[PortfolioActionGroupRead] = Field(default_factory=list)
    holder_action_groups: list[PortfolioHolderActionGroupRead] = Field(default_factory=list)
    largest_holding: PortfolioPositionReferenceRead | None = None
    strongest_position: PortfolioPositionReferenceRead | None = None
    weakest_position: PortfolioPositionReferenceRead | None = None
    best_daily_contributor: PortfolioPositionReferenceRead | None = None
    worst_daily_contributor: PortfolioPositionReferenceRead | None = None


class PortfolioWatchlistSuggestionRead(BaseModel):
    price_status: PortfolioPriceStatus | None = None
    mark_authority: Literal["RECORDED", "FINALIZED", "PROVISIONAL", "NO_TRADE"] | None = Field(default=None, exclude_if=lambda value: value is None)
    stock_id: UUID
    symbol: str
    name: str
    exchange: ExchangeCode
    sector: str | None = None
    current_price: Decimal | None = None
    price_change_percent: Decimal | None = None
    display_quote: DisplayQuoteRead | None = None
    action: DecisionDisplayAction = DecisionDisplayAction.WAIT
    non_holder_action: NonHolderAction | None = None
    trend: TrendDirection = TrendDirection.UNKNOWN
    risk: RiskLevelLabel | None = None
    reason_code: str
    scanner_condition: ScannerConditionId | None = None
    relevant_event: PortfolioEventRead | None = None


class PortfolioWorkspaceRead(BaseModel):
    meta: PortfolioWorkspaceMetaRead
    pulse: PortfolioPulseRead
    attention: list[PortfolioAttentionRead] = Field(default_factory=list)
    holder_review_attention: PortfolioAttentionRead | None = None
    holdings: list[PortfolioHoldingRead] = Field(default_factory=list)
    # All of the user's current watchlist entries. ``holdings`` is retained for
    # consumers that only need calculated positions; the portfolio workspace
    # uses this unified collection to show holdings alongside watched ideas.
    watchlist_items: list[PortfolioHoldingRead] = Field(default_factory=list)
    shape: PortfolioShapeRead = Field(default_factory=PortfolioShapeRead)
    watchlist_to_review: list[PortfolioWatchlistSuggestionRead] = Field(default_factory=list)


class PortfolioLiquidityRowRead(BaseModel):
    median_volume: Decimal | None
    volume_observations: int
    traded_sessions: int
    trading_observations: int


class PortfolioUpcomingEventRead(BaseModel):
    stock_id: UUID
    symbol: str
    kind: EventKind
    date: date
    source_url: str | None
    title: str | None
    announcement: str | None
    notice_id: str | None = None
    notice_basis: Literal["PUBLICATION", "RECORDED_DATE"] | None = None
    notice_date: date | None = None


class PortfolioUpcomingEventsRead(BaseModel):
    status: Literal["AVAILABLE", "UNAVAILABLE", "NO_HOLDINGS"]
    events: list[PortfolioUpcomingEventRead] = Field(default_factory=list)
    latest_recorded_date: date | None = None


class PortfolioLiquidityRead(BaseModel):
    window_size: int
    available_sessions: int
    session_date: date | None
    rows: dict[UUID, PortfolioLiquidityRowRead]


class PortfolioEmailPreferenceRead(BaseModel):
    enabled: bool = False
    locale: str = "bn"


class PortfolioEmailPreferenceWrite(BaseModel):
    enabled: bool
    locale: str | None = None
