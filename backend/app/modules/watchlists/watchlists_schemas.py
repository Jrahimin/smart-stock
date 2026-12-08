from datetime import datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.core.enums import DecisionDisplayAction
from app.modules.portfolios.portfolio_cash import MAX_PORTFOLIO_CASH
from app.modules.market_universe.market_universe_schemas import DisplayQuoteRead, TechnicalSnapshotRead
from app.modules.stock_details.stock_details_schemas import TraderDecisionSummaryRead


class UserWatchlistCreate(BaseModel):
    stock_id: UUID


class HoldingCashTrade(BaseModel):
    expected_quantity: Decimal | None = Field(gt=0, max_digits=20, decimal_places=4)
    cash_change_bdt: Decimal = Field(ge=-MAX_PORTFOLIO_CASH, le=MAX_PORTFOLIO_CASH, decimal_places=2)
    remove_after_sale: bool = False


class UserWatchlistUpdate(BaseModel):
    is_holding: bool | None = None
    buy_price: Decimal | None = Field(default=None, gt=0)
    quantity: Decimal | None = Field(default=None, gt=0)
    note: str | None = Field(default=None, max_length=2000)
    cash_trade: HoldingCashTrade | None = None


class UserWatchlistRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    stock_id: UUID
    stock_symbol: str
    is_holding: bool
    buy_price: Decimal | None
    quantity: Decimal | None
    note: str | None
    created_at: datetime
    updated_at: datetime
    unrealized_gain_percent: Decimal | None = None
    has_note: bool = False
    watching_days: int = 0
    watching_label: str = "Added today"
    current_price: Decimal | None = None
    display_quote: DisplayQuoteRead | None = None
    trader_decision: TraderDecisionSummaryRead | None = None
    technical_snapshot: TechnicalSnapshotRead | None = None
    decision_source: str = "UNAVAILABLE"
    contextual_action: DecisionDisplayAction | None = None


class UserWatchlistSummaryRead(BaseModel):
    total_watchlisted: int
    total_holdings: int


class UserWatchlistToggleResult(BaseModel):
    added: bool
    is_watchlisted: bool
    item: UserWatchlistRead | None = None
