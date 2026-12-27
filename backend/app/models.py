from datetime import date, datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import ExcludeConstraint, JSONB
from sqlalchemy.dialects.postgresql import UUID as PostgresUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database_session import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.core.enums import (
    AdminConfigCategory,
    ConfigValueType,
    CorporateActionSubtype,
    CorporateActionType,
    DataQualityFlag,
    DividendStatus,
    DividendType,
    EmailCampaignRecipientDeliveryStatus,
    EmailCampaignRecipientScope,
    EmailCampaignStatus,
    ExchangeCode,
    IndicatorType,
    LiquidityTier,
    MarketDataState,
    MarketEventType,
    MetricValueType,
    MoneySnapshotAssetCategory,
    MoneySnapshotLiabilityCategory,
    OnboardingGuideKey,
    OnboardingGuideState,
    ReportPeriodType,
    ReportStatus,
    SignalType,
    StockDetailsSyncJobStatus,
    StockDetailsSyncTriggerType,
    SystemJobExecutionStatus,
    SystemJobTriggerSource,
    SystemJobType,
    TurnoverProvenance,
    UserGender,
    UserRole,
    WealthGoalCategory,
    WealthGoalStatus,
    WealthScenarioType,
)


class User(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "users"
    __table_args__ = (
        UniqueConstraint("email", name="uq_users_email"),
        UniqueConstraint("mobile_number", name="uq_users_mobile_number"),
        CheckConstraint("portfolio_cash_bdt >= 0", name="ck_users_portfolio_cash_nonnegative"),
        Index("ix_users_email", "email"),
    )

    email: Mapped[str] = mapped_column(String(320), nullable=False)
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    display_name: Mapped[str] = mapped_column(String(160), nullable=False)
    mobile_number: Mapped[str | None] = mapped_column(String(32), nullable=True)
    gender: Mapped[UserGender | None] = mapped_column(Enum(UserGender), nullable=True)
    address: Mapped[str | None] = mapped_column(Text, nullable=True)
    profile_pic_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    email_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    role: Mapped[UserRole] = mapped_column(Enum(UserRole), default=UserRole.USER, nullable=False)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    deleted_by_user_id: Mapped[UUID | None] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    last_seen_ip: Mapped[str | None] = mapped_column(String(64), nullable=True)
    last_seen_user_agent: Mapped[str | None] = mapped_column(String(500), nullable=True)
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    portfolio_daily_summary_email_enabled: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False,
    )
    preferred_locale: Mapped[str] = mapped_column(String(8), default="bn", nullable=False)
    portfolio_cash_bdt: Mapped[Decimal] = mapped_column(Numeric(16, 2), server_default=text("0"), nullable=False)

    @property
    def has_password(self) -> bool:
        return self.password_hash is not None

    identities = relationship("UserIdentity", back_populates="user", cascade="all, delete-orphan")
    refresh_tokens = relationship("RefreshToken", back_populates="user", cascade="all, delete-orphan")
    email_verification_tokens = relationship(
        "EmailVerificationToken",
        back_populates="user",
        cascade="all, delete-orphan",
    )
    watchlist_entries = relationship(
        "UserWatchlist",
        back_populates="user",
        cascade="all, delete-orphan",
    )
    onboarding_guide_preferences = relationship(
        "UserOnboardingGuidePreference",
        back_populates="user",
        cascade="all, delete-orphan",
    )
    money_snapshot = relationship(
        "MoneySnapshot",
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )
    wealth_goals = relationship(
        "WealthGoal",
        back_populates="user",
        cascade="all, delete-orphan",
    )
    wealth_scenarios = relationship(
        "WealthScenario",
        back_populates="user",
        cascade="all, delete-orphan",
    )
    sessions = relationship(
        "UserSession",
        back_populates="user",
        cascade="all, delete-orphan",
        foreign_keys="UserSession.user_id",
    )


class UserWatchlist(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "user_watchlist"
    __table_args__ = (
        UniqueConstraint("user_id", "stock_id", name="uq_user_watchlist_user_stock"),
        CheckConstraint(
            "buy_price IS NULL OR buy_price > 0",
            name="user_watchlist_buy_price_positive",
        ),
        CheckConstraint(
            "quantity IS NULL OR quantity > 0",
            name="user_watchlist_quantity_positive",
        ),
        CheckConstraint(
            "is_holding OR (quantity IS NULL AND buy_price IS NULL)",
            name="user_watchlist_position_fields_require_holding",
        ),
        Index("ix_user_watchlist_user_created", "user_id", "created_at"),
        Index("ix_user_watchlist_user_holding", "user_id", "is_holding"),
        Index("ix_user_watchlist_stock_id", "stock_id"),
    )

    user_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    stock_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("stocks.id", ondelete="CASCADE"),
        nullable=False,
    )
    stock_symbol: Mapped[str] = mapped_column(String(32), nullable=False)
    is_holding: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    buy_price: Mapped[Decimal | None] = mapped_column(Numeric(20, 4), nullable=True)
    quantity: Mapped[Decimal | None] = mapped_column(Numeric(20, 4), nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)

    user = relationship("User", back_populates="watchlist_entries")
    stock = relationship("Stock")


class UserOnboardingGuidePreference(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "user_onboarding_guide_preferences"
    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "guide_key",
            name="uq_user_onboarding_guide_preferences_user_key",
        ),
        Index("ix_user_onboarding_guide_preferences_user_key", "user_id", "guide_key"),
    )

    user_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    guide_key: Mapped[OnboardingGuideKey] = mapped_column(Enum(OnboardingGuideKey), nullable=False)
    state: Mapped[OnboardingGuideState] = mapped_column(Enum(OnboardingGuideState), nullable=False)

    user = relationship("User", back_populates="onboarding_guide_preferences")


class UserIdentity(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "user_identities"
    __table_args__ = (
        UniqueConstraint("provider", "provider_subject_id", name="uq_user_identities_provider_subject"),
        Index("ix_user_identities_user_provider", "user_id", "provider"),
    )

    user_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    provider: Mapped[str] = mapped_column(String(32), nullable=False)
    provider_subject_id: Mapped[str] = mapped_column(String(255), nullable=False)

    user = relationship("User", back_populates="identities")


class RefreshToken(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "refresh_tokens"
    __table_args__ = (
        UniqueConstraint("token_hash", name="uq_refresh_tokens_token_hash"),
        Index("ix_refresh_tokens_user_expires", "user_id", "expires_at"),
    )

    user_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    user = relationship("User", back_populates="refresh_tokens")


class EmailVerificationToken(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "email_verification_tokens"
    __table_args__ = (
        UniqueConstraint("token_hash", name="uq_email_verification_tokens_token_hash"),
        Index("ix_email_verification_tokens_user_expires", "user_id", "expires_at"),
    )

    user_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    user = relationship("User", back_populates="email_verification_tokens")


class Stock(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "stocks"
    __table_args__ = (
        UniqueConstraint("exchange", "symbol", name="uq_stocks_exchange_symbol"),
        Index("ix_stocks_symbol", "symbol"),
        Index("ix_stocks_exchange_symbol", "exchange", "symbol"),
        Index("ix_stocks_sector", "sector"),
        Index("ix_stocks_details_fetch", "exchange", "is_active", "should_fetch_details"),
    )

    symbol: Mapped[str] = mapped_column(String(32), nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    exchange: Mapped[ExchangeCode] = mapped_column(Enum(ExchangeCode), nullable=False)
    sector: Mapped[str | None] = mapped_column(String(120), nullable=True)
    category: Mapped[str | None] = mapped_column(String(32), nullable=True)
    isin: Mapped[str | None] = mapped_column(String(32), unique=True, nullable=True)
    listing_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    lot_size: Mapped[int | None] = mapped_column(Integer, nullable=True)
    paid_up_capital: Mapped[Decimal | None] = mapped_column(Numeric(20, 4), nullable=True)
    market_cap: Mapped[Decimal | None] = mapped_column(Numeric(24, 4), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    should_fetch_details: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    daily_prices = relationship("DailyPrice", back_populates="stock")
    technical_indicators = relationship("TechnicalIndicator", back_populates="stock")
    trading_signals = relationship("TradingSignal", back_populates="stock")
    canonical_decision_snapshots = relationship(
        "CanonicalDecisionSnapshot",
        back_populates="stock",
    )
    financial_reports = relationship("FinancialReport", back_populates="stock")
    dividend_events = relationship("DividendEvent", back_populates="stock")
    shareholding_snapshots = relationship("ShareholdingSnapshot", back_populates="stock")
    valuation_snapshots = relationship("ValuationSnapshot", back_populates="stock")
    corporate_actions = relationship("CorporateAction", back_populates="stock")
    market_events = relationship("MarketEvent", back_populates="stock")
    stock_details_sync_jobs = relationship("StockDetailsSyncJob", back_populates="stock")
    watchlist_entries = relationship("UserWatchlist", back_populates="stock")


class MarketDataGeneration(UUIDPrimaryKeyMixin, Base):
    """A fully published exchange-wide market dataset.

    Daily prices remain the raw source of truth.  This compact manifest is the
    publication barrier that tells read paths which completed source run they
    may expose together.
    """

    __tablename__ = "market_data_generations"
    __table_args__ = (
        UniqueConstraint("exchange", "sync_id", name="uq_market_data_generations_exchange_sync"),
        Index("ix_market_data_generations_exchange_published", "exchange", "published_at"),
        Index("ix_market_data_generations_exchange_state", "exchange", "state", "trade_date"),
    )

    exchange: Mapped[ExchangeCode] = mapped_column(Enum(ExchangeCode), nullable=False)
    trade_date: Mapped[date] = mapped_column(Date, nullable=False)
    sync_id: Mapped[str] = mapped_column(String(64), nullable=False)
    state: Mapped[MarketDataState] = mapped_column(Enum(MarketDataState), nullable=False)
    source: Mapped[str] = mapped_column(String(80), nullable=False)
    source_last_synced_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    published_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    fetched_count: Mapped[int] = mapped_column(Integer, nullable=False)
    accepted_count: Mapped[int] = mapped_column(Integer, nullable=False)
    suspicious_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class DailyPrice(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "daily_prices"
    __table_args__ = (
        UniqueConstraint("stock_id", "trade_date", name="uq_daily_prices_stock_trade_date"),
        CheckConstraint("open_price >= 0", name="open_price_non_negative"),
        CheckConstraint("high_price >= 0", name="high_price_non_negative"),
        CheckConstraint("low_price >= 0", name="low_price_non_negative"),
        CheckConstraint("close_price >= 0", name="close_price_non_negative"),
        CheckConstraint(
            "adjusted_close_price IS NULL OR adjusted_close_price >= 0",
            name="adjusted_close_price_non_negative",
        ),
        CheckConstraint("volume >= 0", name="volume_non_negative"),
        CheckConstraint(
            "high_price = 0 OR low_price = 0 OR high_price >= low_price",
            name="high_price_greater_than_low_price",
        ),
        Index("ix_daily_prices_stock_trade_date", "stock_id", "trade_date"),
        Index("ix_daily_prices_trade_date", "trade_date"),
        Index("ix_daily_prices_source", "source"),
        Index("ix_daily_prices_data_quality_flag", "data_quality_flag"),
    )

    stock_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("stocks.id", ondelete="CASCADE"),
        nullable=False,
    )
    source_observed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    batch_fetched_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    trade_date: Mapped[date] = mapped_column(Date, nullable=False)
    open_price: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    high_price: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    low_price: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    close_price: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    adjusted_close_price: Mapped[Decimal | None] = mapped_column(Numeric(18, 4), nullable=True)
    previous_close_price: Mapped[Decimal | None] = mapped_column(Numeric(18, 4), nullable=True)
    price_change: Mapped[Decimal | None] = mapped_column(Numeric(18, 4), nullable=True)
    price_change_percent: Mapped[Decimal | None] = mapped_column(Numeric(10, 4), nullable=True)
    day_range: Mapped[Decimal | None] = mapped_column(Numeric(18, 4), nullable=True)
    day_range_percent: Mapped[Decimal | None] = mapped_column(Numeric(10, 4), nullable=True)
    vwap: Mapped[Decimal | None] = mapped_column(Numeric(18, 4), nullable=True)
    volume: Mapped[int] = mapped_column(BigInteger, nullable=False)
    trade_count: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    turnover: Mapped[Decimal | None] = mapped_column(Numeric(20, 4), nullable=True)
    turnover_provenance: Mapped[TurnoverProvenance] = mapped_column(
        Enum(TurnoverProvenance),
        default=TurnoverProvenance.UNKNOWN,
        nullable=False,
    )
    source: Mapped[str] = mapped_column(String(80), nullable=False)
    data_quality_flag: Mapped[DataQualityFlag] = mapped_column(
        Enum(DataQualityFlag),
        default=DataQualityFlag.OK,
        nullable=False,
    )

    stock = relationship("Stock", back_populates="daily_prices")


class DailyMarketSummary(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "daily_market_summaries"
    __table_args__ = (
        UniqueConstraint(
            "exchange",
            "trade_date",
            "index_name",
            name="uq_daily_market_summaries_exchange_date_index",
        ),
        Index("ix_daily_market_summaries_exchange_trade_date", "exchange", "trade_date"),
    )

    exchange: Mapped[ExchangeCode] = mapped_column(Enum(ExchangeCode), nullable=False)
    trade_date: Mapped[date] = mapped_column(Date, nullable=False)
    index_name: Mapped[str] = mapped_column(String(80), default="GENERAL", nullable=False)
    index_close: Mapped[Decimal | None] = mapped_column(Numeric(18, 4), nullable=True)
    index_change: Mapped[Decimal | None] = mapped_column(Numeric(18, 4), nullable=True)
    index_change_percent: Mapped[Decimal | None] = mapped_column(Numeric(10, 4), nullable=True)
    total_volume: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    total_turnover: Mapped[Decimal | None] = mapped_column(Numeric(24, 4), nullable=True)
    total_trades: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    advancing_issues: Mapped[int | None] = mapped_column(Integer, nullable=True)
    declining_issues: Mapped[int | None] = mapped_column(Integer, nullable=True)
    unchanged_issues: Mapped[int | None] = mapped_column(Integer, nullable=True)
    market_cap: Mapped[Decimal | None] = mapped_column(Numeric(24, 4), nullable=True)
    source: Mapped[str] = mapped_column(String(80), nullable=False)
    has_suspicious_prices: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_finalized: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    data_quality_flag: Mapped[DataQualityFlag] = mapped_column(
        Enum(DataQualityFlag),
        default=DataQualityFlag.OK,
        nullable=False,
    )


class StockDetailsSyncJob(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "stock_details_sync_jobs"
    __table_args__ = (
        Index("ix_stock_details_sync_jobs_stock_completed", "stock_id", "completed_at"),
        Index("ix_stock_details_sync_jobs_status_started", "status", "started_at"),
    )

    stock_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("stocks.id", ondelete="CASCADE"),
        nullable=False,
    )
    source: Mapped[str] = mapped_column(String(80), nullable=False)
    source_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    status: Mapped[StockDetailsSyncJobStatus] = mapped_column(
        Enum(StockDetailsSyncJobStatus),
        nullable=False,
    )
    trigger_type: Mapped[StockDetailsSyncTriggerType] = mapped_column(
        Enum(StockDetailsSyncTriggerType),
        nullable=False,
    )
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    attempt_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    metadata_json: Mapped[dict[str, Any]] = mapped_column("metadata", JSONB, default=dict, nullable=False)

    stock = relationship("Stock", back_populates="stock_details_sync_jobs")


class FinancialReport(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "financial_reports"
    __table_args__ = (
        UniqueConstraint(
            "stock_id",
            "fiscal_year",
            "period_type",
            "period_end_date",
            "report_status",
            name="uq_financial_reports_stock_period_status",
        ),
        CheckConstraint("fiscal_year >= 1900", name="financial_report_fiscal_year_valid"),
        CheckConstraint(
            "period_end_date >= period_start_date",
            name="financial_report_period_dates_valid",
        ),
        Index(
            "ix_financial_reports_stock_period",
            "stock_id",
            "fiscal_year",
            "period_type",
            "period_end_date",
        ),
        Index("ix_financial_reports_published_date", "published_date"),
        Index("ix_financial_reports_report_status", "report_status"),
    )

    stock_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("stocks.id", ondelete="CASCADE"),
        nullable=False,
    )
    fiscal_year: Mapped[int] = mapped_column(Integer, nullable=False)
    period_type: Mapped[ReportPeriodType] = mapped_column(Enum(ReportPeriodType), nullable=False)
    period_start_date: Mapped[date] = mapped_column(Date, nullable=False)
    period_end_date: Mapped[date] = mapped_column(Date, nullable=False)
    published_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    report_status: Mapped[ReportStatus] = mapped_column(Enum(ReportStatus), nullable=False)
    currency: Mapped[str] = mapped_column(String(3), default="BDT", nullable=False)
    source: Mapped[str] = mapped_column(String(80), nullable=False)
    data_quality_flag: Mapped[DataQualityFlag] = mapped_column(
        Enum(DataQualityFlag),
        default=DataQualityFlag.OK,
        nullable=False,
    )
    metadata_json: Mapped[dict[str, Any]] = mapped_column("metadata", JSONB, default=dict, nullable=False)

    stock = relationship("Stock", back_populates="financial_reports")
    metric_values = relationship("FinancialMetricValue", back_populates="financial_report")


class FinancialMetricDefinition(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "financial_metric_definitions"
    __table_args__ = (
        UniqueConstraint("metric_code", name="uq_financial_metric_definitions_metric_code"),
        Index("ix_financial_metric_definitions_active", "is_active"),
    )

    metric_code: Mapped[str] = mapped_column(String(64), nullable=False)
    display_name: Mapped[str] = mapped_column(String(160), nullable=False)
    value_type: Mapped[MetricValueType] = mapped_column(Enum(MetricValueType), nullable=False)
    statement_section: Mapped[str | None] = mapped_column(String(80), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    metric_values = relationship("FinancialMetricValue", back_populates="metric_definition")


class FinancialMetricValue(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "financial_metric_values"
    __table_args__ = (
        UniqueConstraint(
            "financial_report_id",
            "metric_definition_id",
            "as_of_date",
            name="uq_financial_metric_values_report_metric_as_of",
        ),
        Index("ix_financial_metric_values_report", "financial_report_id"),
        Index(
            "ix_financial_metric_values_metric_as_of",
            "metric_definition_id",
            "as_of_date",
        ),
        Index("ix_financial_metric_values_as_of_date", "as_of_date"),
    )

    financial_report_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("financial_reports.id", ondelete="CASCADE"),
        nullable=False,
    )
    metric_definition_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("financial_metric_definitions.id", ondelete="RESTRICT"),
        nullable=False,
    )
    as_of_date: Mapped[date] = mapped_column(Date, nullable=False)
    value: Mapped[Decimal] = mapped_column(Numeric(24, 6), nullable=False)
    currency: Mapped[str | None] = mapped_column(String(3), nullable=True)
    source_value: Mapped[str | None] = mapped_column(String(120), nullable=True)
    metadata_json: Mapped[dict[str, Any]] = mapped_column("metadata", JSONB, default=dict, nullable=False)

    financial_report = relationship("FinancialReport", back_populates="metric_values")
    metric_definition = relationship("FinancialMetricDefinition", back_populates="metric_values")


class DividendEvent(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "dividend_events"
    __table_args__ = (
        UniqueConstraint(
            "stock_id",
            "fiscal_year",
            "declaration_date",
            name="uq_dividend_events_stock_year_declaration",
        ),
        CheckConstraint("fiscal_year >= 1900", name="dividend_event_fiscal_year_valid"),
        CheckConstraint(
            "cash_dividend_percent IS NULL OR cash_dividend_percent >= 0",
            name="cash_dividend_percent_non_negative",
        ),
        CheckConstraint(
            "stock_dividend_percent IS NULL OR stock_dividend_percent >= 0",
            name="stock_dividend_percent_non_negative",
        ),
        CheckConstraint(
            "cash_amount_per_share IS NULL OR cash_amount_per_share >= 0",
            name="cash_amount_per_share_non_negative",
        ),
        Index("ix_dividend_events_stock_year", "stock_id", "fiscal_year"),
        Index("ix_dividend_events_record_date", "record_date"),
        Index("ix_dividend_events_dividend_type", "dividend_type"),
    )

    stock_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("stocks.id", ondelete="CASCADE"),
        nullable=False,
    )
    fiscal_year: Mapped[int] = mapped_column(Integer, nullable=False)
    dividend_type: Mapped[DividendType] = mapped_column(Enum(DividendType), nullable=False)
    declaration_date: Mapped[date] = mapped_column(Date, nullable=False)
    record_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    ex_dividend_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    payment_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    cash_dividend_percent: Mapped[Decimal | None] = mapped_column(Numeric(10, 4), nullable=True)
    stock_dividend_percent: Mapped[Decimal | None] = mapped_column(Numeric(10, 4), nullable=True)
    cash_amount_per_share: Mapped[Decimal | None] = mapped_column(Numeric(18, 4), nullable=True)
    status: Mapped[DividendStatus] = mapped_column(Enum(DividendStatus), nullable=False)
    source: Mapped[str] = mapped_column(String(80), nullable=False)
    metadata_json: Mapped[dict[str, Any]] = mapped_column("metadata", JSONB, default=dict, nullable=False)

    stock = relationship("Stock", back_populates="dividend_events")


class ShareholdingSnapshot(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "shareholding_snapshots"
    __table_args__ = (
        UniqueConstraint(
            "stock_id",
            "snapshot_date",
            "source",
            name="uq_shareholding_snapshots_stock_date_source",
        ),
        CheckConstraint(
            "sponsor_director_percent IS NULL OR "
            "(sponsor_director_percent >= 0 AND sponsor_director_percent <= 100)",
            name="sponsor_director_percent_between_zero_and_one_hundred",
        ),
        CheckConstraint(
            "government_percent IS NULL OR (government_percent >= 0 AND government_percent <= 100)",
            name="government_percent_between_zero_and_one_hundred",
        ),
        CheckConstraint(
            "institution_percent IS NULL OR (institution_percent >= 0 AND institution_percent <= 100)",
            name="institution_percent_between_zero_and_one_hundred",
        ),
        CheckConstraint(
            "foreign_percent IS NULL OR (foreign_percent >= 0 AND foreign_percent <= 100)",
            name="foreign_percent_between_zero_and_one_hundred",
        ),
        CheckConstraint(
            "public_percent IS NULL OR (public_percent >= 0 AND public_percent <= 100)",
            name="public_percent_between_zero_and_one_hundred",
        ),
        CheckConstraint(
            "free_float_percent IS NULL OR (free_float_percent >= 0 AND free_float_percent <= 100)",
            name="free_float_percent_between_zero_and_one_hundred",
        ),
        CheckConstraint("total_shares IS NULL OR total_shares >= 0", name="total_shares_non_negative"),
        CheckConstraint(
            "circulating_shares IS NULL OR circulating_shares >= 0",
            name="circulating_shares_non_negative",
        ),
        Index("ix_shareholding_snapshots_stock_date", "stock_id", "snapshot_date"),
        Index("ix_shareholding_snapshots_snapshot_date", "snapshot_date"),
    )

    stock_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("stocks.id", ondelete="CASCADE"),
        nullable=False,
    )
    snapshot_date: Mapped[date] = mapped_column(Date, nullable=False)
    sponsor_director_percent: Mapped[Decimal | None] = mapped_column(Numeric(7, 4), nullable=True)
    government_percent: Mapped[Decimal | None] = mapped_column(Numeric(7, 4), nullable=True)
    institution_percent: Mapped[Decimal | None] = mapped_column(Numeric(7, 4), nullable=True)
    foreign_percent: Mapped[Decimal | None] = mapped_column(Numeric(7, 4), nullable=True)
    public_percent: Mapped[Decimal | None] = mapped_column(Numeric(7, 4), nullable=True)
    total_shares: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    circulating_shares: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    free_float_percent: Mapped[Decimal | None] = mapped_column(Numeric(7, 4), nullable=True)
    source: Mapped[str] = mapped_column(String(80), nullable=False)
    data_quality_flag: Mapped[DataQualityFlag] = mapped_column(
        Enum(DataQualityFlag),
        default=DataQualityFlag.OK,
        nullable=False,
    )
    metadata_json: Mapped[dict[str, Any]] = mapped_column("metadata", JSONB, default=dict, nullable=False)

    stock = relationship("Stock", back_populates="shareholding_snapshots")


class ValuationSnapshot(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "valuation_snapshots"
    __table_args__ = (
        UniqueConstraint(
            "stock_id",
            "valuation_date",
            "source",
            name="uq_valuation_snapshots_stock_date_source",
        ),
        CheckConstraint("close_price IS NULL OR close_price >= 0", name="valuation_close_price_non_negative"),
        CheckConstraint("market_cap IS NULL OR market_cap >= 0", name="valuation_market_cap_non_negative"),
        CheckConstraint(
            "dividend_yield IS NULL OR dividend_yield >= 0",
            name="valuation_dividend_yield_non_negative",
        ),
        Index("ix_valuation_snapshots_stock_date", "stock_id", "valuation_date"),
        Index("ix_valuation_snapshots_valuation_date", "valuation_date"),
    )

    stock_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("stocks.id", ondelete="CASCADE"),
        nullable=False,
    )
    valuation_date: Mapped[date] = mapped_column(Date, nullable=False)
    close_price: Mapped[Decimal | None] = mapped_column(Numeric(18, 4), nullable=True)
    market_cap: Mapped[Decimal | None] = mapped_column(Numeric(24, 4), nullable=True)
    pe_ratio: Mapped[Decimal | None] = mapped_column(Numeric(18, 6), nullable=True)
    pb_ratio: Mapped[Decimal | None] = mapped_column(Numeric(18, 6), nullable=True)
    dividend_yield: Mapped[Decimal | None] = mapped_column(Numeric(10, 6), nullable=True)
    earnings_yield: Mapped[Decimal | None] = mapped_column(Numeric(10, 6), nullable=True)
    price_to_sales: Mapped[Decimal | None] = mapped_column(Numeric(18, 6), nullable=True)
    source: Mapped[str] = mapped_column(String(80), nullable=False)
    data_quality_flag: Mapped[DataQualityFlag] = mapped_column(
        Enum(DataQualityFlag),
        default=DataQualityFlag.OK,
        nullable=False,
    )
    metadata_json: Mapped[dict[str, Any]] = mapped_column("metadata", JSONB, default=dict, nullable=False)

    stock = relationship("Stock", back_populates="valuation_snapshots")


class CorporateAction(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "corporate_actions"
    __table_args__ = (
        UniqueConstraint(
            "stock_id",
            "action_type",
            "action_subtype",
            "announcement_date",
            "effective_date",
            name="uq_corporate_actions_stock_type_announcement_effective",
        ),
        CheckConstraint(
            "ratio_numerator IS NULL OR ratio_numerator >= 0",
            name="corporate_action_ratio_numerator_non_negative",
        ),
        CheckConstraint(
            "ratio_denominator IS NULL OR ratio_denominator > 0",
            name="corporate_action_ratio_denominator_positive",
        ),
        CheckConstraint(
            "cash_amount_per_share IS NULL OR cash_amount_per_share >= 0",
            name="corporate_action_cash_amount_per_share_non_negative",
        ),
        Index("ix_corporate_actions_stock_effective_date", "stock_id", "effective_date"),
        Index("ix_corporate_actions_action_type_date", "action_type", "announcement_date"),
        Index("ix_corporate_actions_action_subtype_date", "action_subtype", "announcement_date"),
    )

    stock_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("stocks.id", ondelete="CASCADE"),
        nullable=False,
    )
    action_type: Mapped[CorporateActionType] = mapped_column(Enum(CorporateActionType), nullable=False)
    action_subtype: Mapped[CorporateActionSubtype] = mapped_column(
        Enum(CorporateActionSubtype),
        nullable=False,
    )
    announcement_date: Mapped[date] = mapped_column(Date, nullable=False)
    effective_date: Mapped[date] = mapped_column(Date, nullable=False)
    record_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    ratio_numerator: Mapped[Decimal | None] = mapped_column(Numeric(18, 6), nullable=True)
    ratio_denominator: Mapped[Decimal | None] = mapped_column(Numeric(18, 6), nullable=True)
    cash_amount_per_share: Mapped[Decimal | None] = mapped_column(Numeric(18, 4), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    source: Mapped[str] = mapped_column(String(80), nullable=False)
    metadata_json: Mapped[dict[str, Any]] = mapped_column("metadata", JSONB, default=dict, nullable=False)

    stock = relationship("Stock", back_populates="corporate_actions")


class MarketEvent(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "market_events"
    __table_args__ = (
        UniqueConstraint(
            "stock_id",
            "event_date",
            "title",
            "source",
            name="uq_market_events_stock_date_title_source",
        ),
        Index("ix_market_events_stock_date", "stock_id", "event_date"),
        Index("ix_market_events_exchange_date", "exchange", "event_date"),
        Index("ix_market_events_type_date", "event_type", "event_date"),
        Index("ix_market_events_source_url", "source_url"),
    )

    stock_id: Mapped[UUID | None] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("stocks.id", ondelete="CASCADE"),
        nullable=True,
    )
    exchange: Mapped[ExchangeCode | None] = mapped_column(Enum(ExchangeCode), nullable=True)
    event_type: Mapped[MarketEventType] = mapped_column(Enum(MarketEventType), nullable=False)
    event_date: Mapped[date] = mapped_column(Date, nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    source: Mapped[str] = mapped_column(String(80), nullable=False)
    source_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    sentiment_score: Mapped[Decimal | None] = mapped_column(Numeric(10, 6), nullable=True)
    metadata_json: Mapped[dict[str, Any]] = mapped_column("metadata", JSONB, default=dict, nullable=False)

    stock = relationship("Stock", back_populates="market_events")


class TechnicalIndicator(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "technical_indicators"
    __table_args__ = (
        UniqueConstraint(
            "stock_id",
            "trade_date",
            "indicator_type",
            "period",
            name="uq_technical_indicators_stock_date_type_period",
        ),
        Index(
            "ix_technical_indicators_lookup",
            "stock_id",
            "indicator_type",
            "period",
            "trade_date",
        ),
    )

    stock_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("stocks.id", ondelete="CASCADE"),
        nullable=False,
    )
    trade_date: Mapped[date] = mapped_column(Date, nullable=False)
    indicator_type: Mapped[IndicatorType] = mapped_column(Enum(IndicatorType), nullable=False)
    period: Mapped[int] = mapped_column(Integer, nullable=False)
    value: Mapped[Decimal] = mapped_column(Numeric(18, 6), nullable=False)
    normalized_value: Mapped[Decimal | None] = mapped_column(Numeric(10, 6), nullable=True)
    signal_score: Mapped[Decimal | None] = mapped_column(Numeric(10, 6), nullable=True)
    metadata_json: Mapped[dict[str, Any]] = mapped_column("metadata", JSONB, default=dict, nullable=False)

    stock = relationship("Stock", back_populates="technical_indicators")


class TradingSignal(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "trading_signals"
    __table_args__ = (
        UniqueConstraint("stock_id", "trade_date", "strategy_name", name="uq_signals_stock_date_strategy"),
        CheckConstraint("confidence >= 0 AND confidence <= 1", name="confidence_between_zero_and_one"),
        Index("ix_trading_signals_stock_trade_date", "stock_id", "trade_date"),
        Index("ix_trading_signals_type_trade_date", "signal_type", "trade_date"),
        Index("ix_trading_signals_strategy_identity", "strategy_version", "signal_as_of"),
    )

    stock_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("stocks.id", ondelete="CASCADE"),
        nullable=False,
    )
    trade_date: Mapped[date] = mapped_column(Date, nullable=False)
    signal_type: Mapped[SignalType] = mapped_column(Enum(SignalType), nullable=False)
    confidence: Mapped[Decimal] = mapped_column(Numeric(5, 4), nullable=False)
    momentum_score: Mapped[Decimal | None] = mapped_column(Numeric(5, 4), nullable=True)
    trend_score: Mapped[Decimal | None] = mapped_column(Numeric(5, 4), nullable=True)
    volume_score: Mapped[Decimal | None] = mapped_column(Numeric(5, 4), nullable=True)
    risk_score: Mapped[Decimal | None] = mapped_column(Numeric(5, 4), nullable=True)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    strategy_name: Mapped[str] = mapped_column(String(120), nullable=False)
    strategy_version: Mapped[str | None] = mapped_column(String(80), nullable=True)
    threshold_version: Mapped[str | None] = mapped_column(String(80), nullable=True)
    action_taxonomy: Mapped[str | None] = mapped_column(String(80), nullable=True)
    canonical_recommendation: Mapped[str | None] = mapped_column(String(16), nullable=True)
    signal_as_of: Mapped[date | None] = mapped_column(Date, nullable=True)
    calculated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    shared_decision_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    components: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict, nullable=False)
    metadata_json: Mapped[dict[str, Any]] = mapped_column("metadata", JSONB, default=dict, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    stock = relationship("Stock", back_populates="trading_signals")


class CanonicalDecisionSnapshot(UUIDPrimaryKeyMixin, Base):
    """Append-only audit record for one canonical stock/session/input result."""

    __tablename__ = "canonical_decision_snapshots"
    __table_args__ = (
        UniqueConstraint(
            "shared_decision_id",
            name="uq_canonical_decision_snapshots_shared_decision_id",
        ),
        Index(
            "ix_canonical_decision_snapshots_session",
            "exchange",
            "as_of_date",
            "strategy_version",
        ),
        Index(
            "ix_canonical_decision_snapshots_input_hash",
            "input_hash",
        ),
    )

    stock_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("stocks.id", ondelete="CASCADE"),
        nullable=False,
    )
    exchange: Mapped[ExchangeCode] = mapped_column(Enum(ExchangeCode), nullable=False)
    as_of_date: Mapped[date] = mapped_column(Date, nullable=False)
    calculated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    recorded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    strategy_version: Mapped[str] = mapped_column(String(80), nullable=False)
    threshold_version: Mapped[str] = mapped_column(String(80), nullable=False)
    input_schema_version: Mapped[str] = mapped_column(String(80), nullable=False)
    action_taxonomy: Mapped[str] = mapped_column(String(80), nullable=False)
    shared_decision_id: Mapped[str] = mapped_column(String(64), nullable=False)
    input_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    data_revision: Mapped[str] = mapped_column(String(64), nullable=False)
    event_revision: Mapped[str] = mapped_column(String(64), nullable=False)
    replay_status: Mapped[str] = mapped_column(String(80), nullable=False)
    replay_limitations: Mapped[list[str]] = mapped_column(JSONB, default=list, nullable=False)
    recommendation: Mapped[str] = mapped_column(String(16), nullable=False)
    eligibility_status: Mapped[str] = mapped_column(String(24), nullable=False)
    evidence_strength: Mapped[int] = mapped_column(Integer, nullable=False)
    opportunity_score: Mapped[int] = mapped_column(Integer, nullable=False)
    primary_reason_code: Mapped[str] = mapped_column(String(120), nullable=False)
    result_payload: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)

    stock = relationship("Stock", back_populates="canonical_decision_snapshots")


class MarketPulseSessionSnapshot(UUIDPrimaryKeyMixin, Base):
    """Immutable aggregate Pulse Score observation for one finalized session."""

    __tablename__ = "market_pulse_session_snapshots"
    __table_args__ = (
        CheckConstraint("opportunity_score >= 0 AND opportunity_score <= 100", name="score_range"),
        CheckConstraint("universe_candidate_count >= 0", name="universe_count_non_negative"),
        CheckConstraint("eligible_candidate_count >= 0", name="eligible_count_non_negative"),
        CheckConstraint("excluded_candidate_count >= 0", name="excluded_count_non_negative"),
        UniqueConstraint(
            "exchange",
            "session_date",
            "pulse_score_version",
            "strategy_version",
            "threshold_version",
            "input_schema_version",
            "decision_taxonomy_version",
            name="uq_market_pulse_session_snapshot_identity",
        ),
        Index(
            "ix_market_pulse_session_snapshot_history",
            "exchange",
            "pulse_score_version",
            "strategy_version",
            "threshold_version",
            "input_schema_version",
            "decision_taxonomy_version",
            "session_date",
        ),
        Index(
            "ix_market_pulse_session_snapshot_session",
            "exchange",
            "session_date",
        ),
    )

    exchange: Mapped[ExchangeCode] = mapped_column(Enum(ExchangeCode), nullable=False)
    session_date: Mapped[date] = mapped_column(Date, nullable=False)
    captured_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    pulse_score_version: Mapped[str] = mapped_column(String(80), nullable=False)
    strategy_version: Mapped[str] = mapped_column(String(80), nullable=False)
    threshold_version: Mapped[str] = mapped_column(String(80), nullable=False)
    input_schema_version: Mapped[str] = mapped_column(String(80), nullable=False)
    decision_taxonomy_version: Mapped[str] = mapped_column(String(80), nullable=False)
    opportunity_score: Mapped[int] = mapped_column(Integer, nullable=False)
    universe_candidate_count: Mapped[int] = mapped_column(Integer, nullable=False)
    eligible_candidate_count: Mapped[int] = mapped_column(Integer, nullable=False)
    excluded_candidate_count: Mapped[int] = mapped_column(Integer, nullable=False)
    eligible_population_fingerprint: Mapped[str] = mapped_column(String(64), nullable=False)
    source_last_synced_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    universe_payload_revision: Mapped[str] = mapped_column(String(64), nullable=False)


class MoneySnapshot(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "money_snapshots"
    __table_args__ = (
        UniqueConstraint("user_id", name="uq_money_snapshots_user_id"),
        Index("ix_money_snapshots_user_id", "user_id"),
    )

    user_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    country_code: Mapped[str] = mapped_column(String(2), default="BD", nullable=False)
    currency: Mapped[str] = mapped_column(String(3), default="BDT", nullable=False)
    monthly_savings: Mapped[Decimal | None] = mapped_column(Numeric(20, 4), nullable=True)
    primary_goal: Mapped[WealthGoalCategory | None] = mapped_column(Enum(WealthGoalCategory), nullable=True)
    metadata_json: Mapped[dict[str, Any]] = mapped_column("metadata", JSONB, default=dict, nullable=False)

    user = relationship("User", back_populates="money_snapshot")
    assets = relationship(
        "MoneySnapshotAsset",
        back_populates="snapshot",
        cascade="all, delete-orphan",
    )
    liabilities = relationship(
        "MoneySnapshotLiability",
        back_populates="snapshot",
        cascade="all, delete-orphan",
    )
    history = relationship(
        "MoneySnapshotHistory",
        back_populates="snapshot",
        cascade="all, delete-orphan",
    )


class MoneySnapshotAsset(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "money_snapshot_assets"
    __table_args__ = (
        Index("ix_money_snapshot_assets_snapshot_category", "snapshot_id", "category"),
    )

    snapshot_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("money_snapshots.id", ondelete="CASCADE"),
        nullable=False,
    )
    category: Mapped[MoneySnapshotAssetCategory] = mapped_column(
        Enum(MoneySnapshotAssetCategory),
        nullable=False,
    )
    label: Mapped[str] = mapped_column(String(120), nullable=False)
    value: Mapped[Decimal] = mapped_column(Numeric(20, 4), nullable=False)
    currency: Mapped[str] = mapped_column(String(3), default="BDT", nullable=False)
    liquidity_tier: Mapped[LiquidityTier] = mapped_column(
        Enum(LiquidityTier),
        default=LiquidityTier.IMMEDIATE,
        nullable=False,
    )
    source_scenario_id: Mapped[UUID | None] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("wealth_scenarios.id", ondelete="SET NULL"),
        nullable=True,
    )
    metadata_json: Mapped[dict[str, Any]] = mapped_column("metadata", JSONB, default=dict, nullable=False)

    snapshot = relationship("MoneySnapshot", back_populates="assets")


class MoneySnapshotLiability(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "money_snapshot_liabilities"
    __table_args__ = (
        Index("ix_money_snapshot_liabilities_snapshot_category", "snapshot_id", "category"),
    )

    snapshot_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("money_snapshots.id", ondelete="CASCADE"),
        nullable=False,
    )
    category: Mapped[MoneySnapshotLiabilityCategory] = mapped_column(
        Enum(MoneySnapshotLiabilityCategory),
        nullable=False,
    )
    label: Mapped[str] = mapped_column(String(120), nullable=False)
    balance: Mapped[Decimal] = mapped_column(Numeric(20, 4), nullable=False)
    interest_rate: Mapped[Decimal | None] = mapped_column(Numeric(8, 4), nullable=True)
    monthly_emi: Mapped[Decimal | None] = mapped_column(Numeric(20, 4), nullable=True)
    remaining_months: Mapped[int | None] = mapped_column(Integer, nullable=True)
    source_scenario_id: Mapped[UUID | None] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("wealth_scenarios.id", ondelete="SET NULL"),
        nullable=True,
    )
    metadata_json: Mapped[dict[str, Any]] = mapped_column("metadata", JSONB, default=dict, nullable=False)

    snapshot = relationship("MoneySnapshot", back_populates="liabilities")


class MoneySnapshotHistory(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "money_snapshot_history"
    __table_args__ = (
        Index("ix_money_snapshot_history_snapshot_created", "snapshot_id", "created_at"),
    )

    snapshot_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("money_snapshots.id", ondelete="CASCADE"),
        nullable=False,
    )
    net_worth: Mapped[Decimal] = mapped_column(Numeric(20, 4), nullable=False)
    total_assets: Mapped[Decimal] = mapped_column(Numeric(20, 4), nullable=False)
    total_liabilities: Mapped[Decimal] = mapped_column(Numeric(20, 4), nullable=False)
    summary_json: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict, nullable=False)

    snapshot = relationship("MoneySnapshot", back_populates="history")


class MoneyHolding(TimestampMixin, Base):
    """One paper in My Money: the facts its owner gave. Values are worked out, never stored."""

    __tablename__ = "money_holdings"
    __table_args__ = (
        CheckConstraint(
            "type IN ('dps','fdr','sanchayapatra','loan','cash','gold','stock','property','other')",
            name="type",
        ),
        CheckConstraint("amount >= 0 AND balance >= 0", name="amounts"),
        CheckConstraint("months BETWEEN 1 AND 480", name="months"),
        Index("ix_money_holdings_user_id", "user_id"),
    )

    # Made by the browser, so sending the same paper twice cannot create it twice.
    id: Mapped[UUID] = mapped_column(PostgresUUID(as_uuid=True), primary_key=True)
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    type: Mapped[str] = mapped_column(String(16))
    name: Mapped[str] = mapped_column(String(40), server_default="")
    amount: Mapped[Decimal | None] = mapped_column(Numeric(16, 2))
    balance: Mapped[Decimal | None] = mapped_column(Numeric(16, 2))
    start_on: Mapped[date | None] = mapped_column(Date)
    start_approx: Mapped[bool] = mapped_column(Boolean, server_default=text("false"))
    months: Mapped[int | None] = mapped_column(Integer)
    annual_rate: Mapped[Decimal | None] = mapped_column(Numeric(7, 4))
    promised_total: Mapped[Decimal | None] = mapped_column(Numeric(16, 2))
    tax_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), server_default=text("10"))
    payout_months: Mapped[int] = mapped_column(Integer, server_default=text("0"))
    certificate_type: Mapped[str | None] = mapped_column(String(32))
    gold_ana: Mapped[Decimal | None] = mapped_column(Numeric(10, 2))
    gold_purity: Mapped[str] = mapped_column(String(4), server_default="22k")
    from_portfolio: Mapped[bool] = mapped_column(Boolean, server_default=text("false"))
    institution: Mapped[str] = mapped_column(String(60), server_default="")
    account_no: Mapped[str] = mapped_column(String(40), server_default="")
    note: Mapped[str] = mapped_column(String(200), server_default="")
    size: Mapped[str] = mapped_column(String(40), server_default="")
    cost: Mapped[Decimal | None] = mapped_column(Numeric(16, 2))
    auto_renew: Mapped[bool | None] = mapped_column(Boolean)
    noted_on: Mapped[date | None] = mapped_column(Date)
    checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    added_on: Mapped[date] = mapped_column(Date)
    past_unchecked: Mapped[bool] = mapped_column(Boolean, server_default=text("false"))
    renewed_from_id: Mapped[UUID | None] = mapped_column(PostgresUUID(as_uuid=True))
    # Rises with every change, so a second device cannot overwrite unseen work.
    version: Mapped[int] = mapped_column(Integer)


class MoneyEvent(Base):
    """The owner's answer about one date of a paper. A date without a row has no answer yet."""

    __tablename__ = "money_events"
    __table_args__ = (
        CheckConstraint("status IN ('ok','no','later')", name="status"),
        CheckConstraint("amount >= 0", name="amount"),
    )

    holding_id: Mapped[UUID] = mapped_column(
        ForeignKey("money_holdings.id", ondelete="CASCADE"), primary_key=True
    )
    key: Mapped[str] = mapped_column(String(24), primary_key=True)
    status: Mapped[str] = mapped_column(String(8))
    happened_on: Mapped[date] = mapped_column(Date)
    amount: Mapped[Decimal] = mapped_column(Numeric(16, 2))
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class MoneySettings(Base):
    __tablename__ = "money_settings"

    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    emails: Mapped[bool] = mapped_column(Boolean, server_default=text("false"))
    # The owner's own named dates: [{"on": "2027-06-01", "name": "..."}]
    places: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, server_default=text("'[]'"))


class MoneyEmailLog(Base):
    """One row per message, so running the job again cannot send it again."""

    __tablename__ = "money_email_log"

    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    sent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class WealthGoal(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "wealth_goals"
    __table_args__ = (
        Index("ix_wealth_goals_user_status", "user_id", "status"),
    )

    user_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    category: Mapped[WealthGoalCategory] = mapped_column(Enum(WealthGoalCategory), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    target_amount: Mapped[Decimal] = mapped_column(Numeric(20, 4), nullable=False)
    current_amount: Mapped[Decimal] = mapped_column(Numeric(20, 4), default=Decimal("0"), nullable=False)
    monthly_contribution: Mapped[Decimal | None] = mapped_column(Numeric(20, 4), nullable=True)
    horizon_months: Mapped[int | None] = mapped_column(Integer, nullable=True)
    status: Mapped[WealthGoalStatus] = mapped_column(
        Enum(WealthGoalStatus),
        default=WealthGoalStatus.ACTIVE,
        nullable=False,
    )
    metadata_json: Mapped[dict[str, Any]] = mapped_column("metadata", JSONB, default=dict, nullable=False)

    user = relationship("User", back_populates="wealth_goals")


class WealthScenario(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "wealth_scenarios"
    __table_args__ = (
        Index("ix_wealth_scenarios_user_type", "user_id", "scenario_type"),
    )

    user_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    scenario_type: Mapped[WealthScenarioType] = mapped_column(Enum(WealthScenarioType), nullable=False)
    slug: Mapped[str] = mapped_column(String(80), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    input_json: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict, nullable=False)
    output_json: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict, nullable=False)
    metadata_json: Mapped[dict[str, Any]] = mapped_column("metadata", JSONB, default=dict, nullable=False)

    user = relationship("User", back_populates="wealth_scenarios")


class UserSession(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "user_sessions"
    __table_args__ = (
        UniqueConstraint("session_identifier", name="uq_user_sessions_session_identifier"),
        Index("ix_user_sessions_user_login_at", "user_id", "login_at"),
    )

    user_id: Mapped[UUID | None] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=True,
    )
    session_identifier: Mapped[str] = mapped_column(String(64), nullable=False)
    login_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ip_address: Mapped[str | None] = mapped_column(String(64), nullable=True)
    device_type: Mapped[str | None] = mapped_column(String(32), nullable=True)
    browser: Mapped[str | None] = mapped_column(String(80), nullable=True)
    operating_system: Mapped[str | None] = mapped_column(String(80), nullable=True)
    user_agent: Mapped[str | None] = mapped_column(String(500), nullable=True)
    last_activity_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    logout_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_successful: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    failure_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    metadata_json: Mapped[dict[str, Any]] = mapped_column("metadata", JSONB, default=dict, nullable=False)

    user = relationship("User", back_populates="sessions", foreign_keys=[user_id])


class AdminConfigSetting(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "admin_config_settings"
    __table_args__ = (
        UniqueConstraint("setting_key", name="uq_admin_config_settings_setting_key"),
        Index("ix_admin_config_settings_setting_key", "setting_key"),
        Index("ix_admin_config_settings_category", "category"),
    )

    setting_key: Mapped[str] = mapped_column(String(120), nullable=False)
    setting_value: Mapped[str] = mapped_column(Text, nullable=False)
    value_type: Mapped[ConfigValueType] = mapped_column(
        Enum(ConfigValueType),
        default=ConfigValueType.STRING,
        nullable=False,
    )
    category: Mapped[AdminConfigCategory] = mapped_column(
        Enum(AdminConfigCategory),
        default=AdminConfigCategory.SYSTEM,
        nullable=False,
    )
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    requires_restart: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    updated_by_user_id: Mapped[UUID | None] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )


class SystemJobExecution(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "system_job_executions"
    __table_args__ = (
        Index("ix_system_job_executions_type_started", "job_type", "started_at"),
        Index("ix_system_job_executions_status_started", "status", "started_at"),
        Index(
            "uq_system_job_executions_active_dedupe_key",
            "dedupe_key",
            unique=True,
            postgresql_where=text(
                "dedupe_key IS NOT NULL AND status IN ('PENDING', 'RUNNING')"
            ),
        ),
    )

    job_type: Mapped[SystemJobType] = mapped_column(Enum(SystemJobType), nullable=False)
    job_name: Mapped[str] = mapped_column(String(120), nullable=False)
    dedupe_key: Mapped[str | None] = mapped_column(String(255), nullable=True)
    status: Mapped[SystemJobExecutionStatus] = mapped_column(
        Enum(SystemJobExecutionStatus),
        nullable=False,
    )
    trigger_source: Mapped[SystemJobTriggerSource] = mapped_column(
        Enum(SystemJobTriggerSource),
        nullable=False,
    )
    triggered_by_user_id: Mapped[UUID | None] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    duration_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    attempt_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    metadata_json: Mapped[dict[str, Any]] = mapped_column(
        "metadata",
        JSONB,
        default=dict,
        nullable=False,
    )


class SchedulerHeartbeat(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "scheduler_heartbeats"
    __table_args__ = (
        UniqueConstraint("component_name", name="uq_scheduler_heartbeats_component_name"),
        Index("ix_scheduler_heartbeats_heartbeat_at", "heartbeat_at"),
    )

    component_name: Mapped[str] = mapped_column(String(120), nullable=False)
    heartbeat_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    metadata_json: Mapped[dict[str, Any]] = mapped_column(
        "metadata",
        JSONB,
        default=dict,
        nullable=False,
    )


class EmailCampaign(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "email_campaigns"
    __table_args__ = (
        Index("ix_email_campaigns_status_created", "status", "created_at"),
    )

    subject: Mapped[str] = mapped_column(String(255), nullable=False)
    body_text: Mapped[str] = mapped_column(Text, nullable=False)
    body_html: Mapped[str | None] = mapped_column(Text, nullable=True)
    recipient_scope: Mapped[EmailCampaignRecipientScope] = mapped_column(
        Enum(EmailCampaignRecipientScope),
        nullable=False,
    )
    status: Mapped[EmailCampaignStatus] = mapped_column(
        Enum(EmailCampaignStatus),
        default=EmailCampaignStatus.DRAFT,
        nullable=False,
    )
    filter_criteria_json: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict, nullable=False)
    created_by_user_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    queued_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    total_recipients: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    sent_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    failed_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    system_job_execution_id: Mapped[UUID | None] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("system_job_executions.id", ondelete="SET NULL"),
        nullable=True,
    )
    metadata_json: Mapped[dict[str, Any]] = mapped_column("metadata", JSONB, default=dict, nullable=False)

    recipients = relationship("EmailCampaignRecipient", back_populates="campaign", cascade="all, delete-orphan")


class EmailCampaignRecipient(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "email_campaign_recipients"
    __table_args__ = (
        UniqueConstraint("campaign_id", "email", name="uq_email_campaign_recipients_campaign_email"),
        Index("ix_email_campaign_recipients_campaign_status", "campaign_id", "delivery_status"),
    )

    campaign_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("email_campaigns.id", ondelete="CASCADE"),
        nullable=False,
    )
    user_id: Mapped[UUID | None] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    email: Mapped[str] = mapped_column(String(320), nullable=False)
    display_name: Mapped[str] = mapped_column(String(160), nullable=False)
    delivery_status: Mapped[EmailCampaignRecipientDeliveryStatus] = mapped_column(
        Enum(EmailCampaignRecipientDeliveryStatus),
        default=EmailCampaignRecipientDeliveryStatus.PENDING,
        nullable=False,
    )
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)

    campaign = relationship("EmailCampaign", back_populates="recipients")


class TaxPlannerSettings(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "tax_planner_settings"
    __table_args__ = (
        UniqueConstraint("country_code", name="uq_tax_planner_settings_country_code"),
    )

    country_code: Mapped[str] = mapped_column(String(2), default="BD", nullable=False)
    tax_year_label: Mapped[str] = mapped_column(String(20), nullable=False)
    display_name: Mapped[str] = mapped_column(String(80), nullable=False)
    disclaimer: Mapped[str] = mapped_column(Text, nullable=False)
    minimum_tax_note: Mapped[str] = mapped_column(Text, nullable=False)
    threshold_general: Mapped[Decimal] = mapped_column(Numeric(20, 4), nullable=False)
    threshold_woman_or_senior: Mapped[Decimal] = mapped_column(Numeric(20, 4), nullable=False)
    threshold_person_with_disability: Mapped[Decimal] = mapped_column(Numeric(20, 4), nullable=False)
    threshold_freedom_fighter: Mapped[Decimal] = mapped_column(Numeric(20, 4), nullable=False)
    rebate_taxable_income_limit_pct: Mapped[Decimal] = mapped_column(Numeric(8, 4), nullable=False)
    rebate_investment_pct: Mapped[Decimal] = mapped_column(Numeric(8, 4), nullable=False)
    rebate_maximum_amount: Mapped[Decimal] = mapped_column(Numeric(20, 4), nullable=False)
    max_salary_exemption: Mapped[Decimal] = mapped_column(Numeric(20, 4), nullable=False)
    minimum_tax_national: Mapped[Decimal] = mapped_column(Numeric(20, 4), nullable=False)
    minimum_tax_dhaka_ctg: Mapped[Decimal] = mapped_column(Numeric(20, 4), nullable=False)
    minimum_tax_other_city: Mapped[Decimal] = mapped_column(Numeric(20, 4), nullable=False)
    minimum_tax_rural: Mapped[Decimal] = mapped_column(Numeric(20, 4), nullable=False)
    updated_by_user_id: Mapped[UUID | None] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )


class TaxPlannerSlab(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "tax_slabs"
    __table_args__ = (
        UniqueConstraint("sort_order", name="uq_tax_slabs_sort_order"),
    )

    sort_order: Mapped[int] = mapped_column(Integer, nullable=False)
    band_amount: Mapped[Decimal | None] = mapped_column(Numeric(20, 4), nullable=True)
    rate: Mapped[Decimal] = mapped_column(Numeric(8, 4), nullable=False)
    label: Mapped[str] = mapped_column(String(120), nullable=False)
    is_allowance_band: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class TaxInvestmentCategory(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "tax_investment_categories"
    __table_args__ = (
        UniqueConstraint("category_key", name="uq_tax_investment_categories_category_key"),
        Index("ix_tax_investment_categories_sort_order", "sort_order"),
    )

    category_key: Mapped[str] = mapped_column(String(60), nullable=False)
    display_label: Mapped[str | None] = mapped_column(String(120), nullable=True)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False)
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    updated_by_user_id: Mapped[UUID | None] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )



class TaxPlannerRuleRevision(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """One current or historical tax rule revision, including discarded drafts."""

    __tablename__ = "tax_planner_rule_revisions"
    __table_args__ = (
        UniqueConstraint(
            "country_code", "assessment_year", "revision_number",
            name="uq_tax_planner_rule_revision_number",
        ),
        Index(
            "uq_tax_planner_rule_draft", "country_code", "assessment_year",
            unique=True, postgresql_where=text("status = 'draft'"),
        ),
        Index(
            "uq_tax_planner_rule_published", "country_code", "assessment_year",
            unique=True, postgresql_where=text("status = 'published'"),
        ),
        Index(
            "uq_tax_planner_rule_archive_hash", "country_code", "content_hash",
            unique=True, postgresql_where=text("status = 'archived_legacy'"),
        ),
        CheckConstraint("country_code = 'BD'", name="country"),
        CheckConstraint(
            "status IN ('draft', 'published', 'superseded', 'discarded', 'archived_legacy')",
            name="status",
        ),
        CheckConstraint(
            "(status = 'archived_legacy' AND assessment_year IS NULL "
            "AND income_period_start IS NULL AND income_period_end IS NULL) OR "
            "(status <> 'archived_legacy' AND assessment_year IS NOT NULL "
            "AND assessment_year ~ '^[0-9]{4}-[0-9]{2}$' AND income_period_start IS NOT NULL "
            "AND income_period_end IS NOT NULL AND income_period_start <= income_period_end)",
            name="year_period",
        ),
        CheckConstraint("revision_number > 0 AND edit_version > 0", name="positive_versions"),
        CheckConstraint(
            "payload_schema_version > 0 AND jsonb_typeof(payload) = 'object' "
            "AND content_hash ~ '^[a-f0-9]{64}$'",
            name="payload_identity",
        ),
        CheckConstraint(
            "(status IN ('published', 'superseded') AND published_at IS NOT NULL "
            "AND published_by_user_id IS NOT NULL AND change_reason IS NOT NULL) OR "
            "(status IN ('draft', 'discarded', 'archived_legacy') AND published_at IS NULL "
            "AND published_by_user_id IS NULL AND change_reason IS NULL)",
            name="publication",
        ),
        CheckConstraint(
            "(status = 'discarded' AND discarded_at IS NOT NULL "
            "AND discarded_by_user_id IS NOT NULL AND discard_reason IS NOT NULL "
            "AND btrim(discard_reason) <> '') OR "
            "(status <> 'discarded' AND discarded_at IS NULL "
            "AND discarded_by_user_id IS NULL AND discard_reason IS NULL)",
            name="discard_audit",
        ),
    )

    country_code: Mapped[str] = mapped_column(String(2), nullable=False)
    assessment_year: Mapped[str | None] = mapped_column(String(7))
    income_period_start: Mapped[date | None] = mapped_column(Date)
    income_period_end: Mapped[date | None] = mapped_column(Date)
    revision_number: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False)
    payload_schema_version: Mapped[int] = mapped_column(Integer, nullable=False)
    engine_policy_version: Mapped[str] = mapped_column(String(80), nullable=False)
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    content_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    edit_version: Mapped[int] = mapped_column(Integer, nullable=False)
    # Actor identifiers remain in the audit trail when a user account is deleted.
    created_by_user_id: Mapped[UUID | None] = mapped_column(PostgresUUID(as_uuid=True))
    updated_by_user_id: Mapped[UUID | None] = mapped_column(PostgresUUID(as_uuid=True))
    published_by_user_id: Mapped[UUID | None] = mapped_column(PostgresUUID(as_uuid=True))
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    change_reason: Mapped[str | None] = mapped_column(String(500))
    discarded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    discarded_by_user_id: Mapped[UUID | None] = mapped_column(PostgresUUID(as_uuid=True))
    discard_reason: Mapped[str | None] = mapped_column(String(500))
    copied_from_revision_id: Mapped[UUID | None] = mapped_column(
        PostgresUUID(as_uuid=True), ForeignKey("tax_planner_rule_revisions.id"),
    )
    previewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    preview_content_hash: Mapped[str | None] = mapped_column(String(64))
    preview_edit_version: Mapped[int | None] = mapped_column(Integer)
    preview_engine_policy_version: Mapped[str | None] = mapped_column(String(80))
    preview_against_revision_id: Mapped[UUID | None] = mapped_column(PostgresUUID(as_uuid=True))
    preview_summary: Mapped[dict[str, Any] | None] = mapped_column(JSONB)


class SanchayapatraRateRevision(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Savings certificate rates and rules for one period of purchase dates."""

    __tablename__ = "sanchayapatra_rate_revisions"
    __table_args__ = (
        UniqueConstraint("revision_number", name="uq_sanchayapatra_rate_revision_number"),
        Index(
            "uq_sanchayapatra_rate_draft", "status",
            unique=True, postgresql_where=text("status = 'draft'"),
        ),
        CheckConstraint(
            "status IN ('draft', 'published', 'superseded', 'discarded')", name="status"
        ),
        CheckConstraint("effective_from <= effective_to", name="period"),
        CheckConstraint(
            "(status IN ('published', 'superseded')) = (published_at IS NOT NULL "
            "AND published_by_user_id IS NOT NULL AND change_reason IS NOT NULL)",
            name="publication",
        ),
        CheckConstraint(
            "(status = 'discarded') = (discarded_at IS NOT NULL "
            "AND discarded_by_user_id IS NOT NULL AND discard_reason IS NOT NULL)",
            name="discard",
        ),
        # A purchase date can never match two published rates.
        ExcludeConstraint(
            (text("daterange(effective_from, effective_to, '[]')"), "&&"),
            where=text("status = 'published'"),
            using="gist",
            name="ex_sanchayapatra_rate_published_period",
        ),
    )

    revision_number: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False)
    effective_from: Mapped[date] = mapped_column(Date, nullable=False)
    effective_to: Mapped[date] = mapped_column(Date, nullable=False)
    payload_schema_version: Mapped[int] = mapped_column(Integer, nullable=False)
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    content_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    edit_version: Mapped[int] = mapped_column(Integer, nullable=False)
    # Actor identifiers remain in the audit trail when a user account is deleted.
    created_by_user_id: Mapped[UUID | None] = mapped_column(PostgresUUID(as_uuid=True))
    updated_by_user_id: Mapped[UUID | None] = mapped_column(PostgresUUID(as_uuid=True))
    published_by_user_id: Mapped[UUID | None] = mapped_column(PostgresUUID(as_uuid=True))
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    change_reason: Mapped[str | None] = mapped_column(String(500))
    discarded_by_user_id: Mapped[UUID | None] = mapped_column(PostgresUUID(as_uuid=True))
    discarded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    discard_reason: Mapped[str | None] = mapped_column(String(500))
    copied_from_revision_id: Mapped[UUID | None] = mapped_column(
        PostgresUUID(as_uuid=True), ForeignKey("sanchayapatra_rate_revisions.id"),
    )
    replaces_revision_id: Mapped[UUID | None] = mapped_column(
        PostgresUUID(as_uuid=True), ForeignKey("sanchayapatra_rate_revisions.id"),
    )


class DecisionGenerationCapture(UUIDPrimaryKeyMixin, Base):
    """One complete immutable finalized input/result publication, captured from now onward."""

    __tablename__ = "decision_generation_captures"
    __table_args__ = (
        UniqueConstraint("exchange", "generation_id", name="uq_decision_generation_capture"),
        Index("ix_decision_generation_capture_session", "exchange", "session_date"),
    )
    exchange: Mapped[ExchangeCode] = mapped_column(Enum(ExchangeCode), nullable=False)
    generation_id: Mapped[str] = mapped_column(String(160), nullable=False)
    session_date: Mapped[date] = mapped_column(Date, nullable=False)
    observed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    input_payload: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    result_payload: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    # Invalidation is operational metadata; captured inputs/results are never updated.
    invalidated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class TradingSourceObservation(UUIDPrimaryKeyMixin, Base):
    """Database-triggered append-only source revisions, starting at migration activation."""
    __tablename__ = "trading_source_observations"
    __table_args__ = (
        Index("ix_trading_source_observation_row", "source_table", "source_row_id", "observed_at"),
    )
    source_table: Mapped[str] = mapped_column(String(80), nullable=False)
    source_row_id: Mapped[str] = mapped_column(String(80), nullable=False)
    observed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    operation: Mapped[str] = mapped_column(String(16), nullable=False)
    session_date: Mapped[date | None] = mapped_column(Date)
    finality: Mapped[str] = mapped_column(String(24), nullable=False)
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    previous_payload: Mapped[dict[str, Any] | None] = mapped_column(JSONB)


class TradingShadowSelection(UUIDPrimaryKeyMixin, Base):
    """Sealed paired selections, including explicit empty exchange sessions."""
    __tablename__ = "trading_shadow_selections"
    __table_args__ = (UniqueConstraint("exchange", "session_date", "strategy_version", "experiment_id", name="uq_shadow_selection_session_policy"),)
    source_capture_id: Mapped[UUID] = mapped_column(PostgresUUID(as_uuid=True), ForeignKey("decision_generation_captures.id"), nullable=False)
    exchange: Mapped[ExchangeCode] = mapped_column(Enum(ExchangeCode), nullable=False)
    session_date: Mapped[date] = mapped_column(Date, nullable=False)
    strategy_version: Mapped[str] = mapped_column(String(80), nullable=False)
    experiment_id: Mapped[str] = mapped_column(String(64), nullable=False)
    selected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.clock_timestamp(), nullable=False)
    next_open_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    record_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    invalidated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class TradingShadowOutcome(UUIDPrimaryKeyMixin, Base):
    """Append-only modeled outcome vintages; sealed selections never acquire future bars."""
    __tablename__ = "trading_shadow_outcomes"
    __table_args__ = (UniqueConstraint("selection_id", "outcome_revision", name="uq_shadow_outcome_revision"),)
    selection_id: Mapped[UUID] = mapped_column(PostgresUUID(as_uuid=True), ForeignKey("trading_shadow_selections.id"), nullable=False)
    through_date: Mapped[date] = mapped_column(Date, nullable=False)
    outcome_revision: Mapped[str] = mapped_column(String(64), nullable=False)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.clock_timestamp(), nullable=False)
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    invalidated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class GlobalAsset(Base):
    __tablename__ = "global_assets"

    slug: Mapped[str] = mapped_column(String(40), primary_key=True)
    symbol: Mapped[str] = mapped_column(String(24))
    category: Mapped[str] = mapped_column(String(16))
    currency: Mapped[str] = mapped_column(String(3))
    unit: Mapped[str] = mapped_column(String(16))
    provider: Mapped[str] = mapped_column(String(80))
    last_success_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_attempt_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    retry_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_error: Mapped[str | None] = mapped_column(String(120))
    detected_notice_url: Mapped[str | None] = mapped_column(Text)
    detected_notice_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    detected_rate: Mapped[Decimal | None] = mapped_column(Numeric(24, 8))
    notice_pending: Mapped[bool] = mapped_column(Boolean, server_default=text("false"))


class GlobalPrice(Base):
    __tablename__ = "global_asset_prices"
    __table_args__ = (
        CheckConstraint("price > 0", name="positive_price"),
        CheckConstraint("kind IN ('quote','daily','event')", name="observation_kind"),
        CheckConstraint("volume IS NULL OR volume >= 0", name="nonnegative_volume"),
        CheckConstraint(
            "(open IS NULL AND high IS NULL AND low IS NULL) OR "
            "(open IS NOT NULL AND high IS NOT NULL AND low IS NOT NULL AND "
            "low > 0 AND low <= least(open,price) AND high >= greatest(open,price))",
            name="valid_bar",
        ),
    )

    asset: Mapped[str] = mapped_column(ForeignKey("global_assets.slug"), primary_key=True)
    kind: Mapped[str] = mapped_column(String(8), primary_key=True)
    period_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), primary_key=True)
    source_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ingested_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    price: Mapped[Decimal] = mapped_column(Numeric(24, 8))
    open: Mapped[Decimal | None] = mapped_column(Numeric(24, 8))
    high: Mapped[Decimal | None] = mapped_column(Numeric(24, 8))
    low: Mapped[Decimal | None] = mapped_column(Numeric(24, 8))
    volume: Mapped[Decimal | None] = mapped_column(Numeric(30, 8))
    provider: Mapped[str] = mapped_column(String(80))
    quality: Mapped[str] = mapped_column(String(16))
    source_url: Mapped[str] = mapped_column(String(512))
    vat: Mapped[str | None] = mapped_column(String(16))


class GlobalSyncWindow(Base):
    """Provider-wide reservations survive worker restarts and concurrent backfills."""

    __tablename__ = "global_market_sync_windows"

    channel: Mapped[str] = mapped_column(String(40), primary_key=True)
    next_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
