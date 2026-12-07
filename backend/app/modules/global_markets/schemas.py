from app.modules.global_markets.presets import JewelleryPreset
from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field

Currency = Literal["USD", "BDT"]
Kind = Literal["quote", "daily", "event"]
Quality = Literal["sample", "reference", "daily_average", "ohlc", "notice_date", "notice_time", "local_reference"]
Freshness = Literal["fresh", "closed", "awaiting_quote", "stale", "notice", "unavailable"]
VatBasis = Literal["included", "excluded", "unspecified"]
Period = Literal["1w", "1m", "3m", "6m", "1y", "ytd", "all"]
PERIOD_DAYS = {"1w": 7, "1m": 30, "3m": 90, "6m": 180, "1y": 365}


class Observation(BaseModel):
    asset: str
    kind: Kind
    period_at: datetime
    source_at: datetime
    price: Decimal = Field(gt=0, max_digits=24, decimal_places=8)
    provider: str
    quality: Quality
    source_url: str
    open: Decimal | None = None
    high: Decimal | None = None
    low: Decimal | None = None
    volume: Decimal | None = None
    vat: VatBasis | None = None


class Quote(BaseModel):
    slug: str
    symbol: str
    category: str
    currency: Currency
    unit: str
    provider: str
    source_url: str
    price: Decimal | None = None
    as_of: datetime | None = None
    source_generated_at: datetime | None = None
    checked_at: datetime | None = None
    valid_until: datetime | None = None
    verified_at: datetime | None = None
    quality: Quality | None = None
    freshness: Freshness
    last_close: Decimal | None = None
    close_date: date | None = None
    notice_pending: bool = False
    detected_notice_url: str | None = None
    detected_notice_at: datetime | None = None
    change_per_gram: Decimal | None = None
    change_from_date: date | None = None
    change_pct: float | None = None
    sparkline: list[float] = []
    vat: VatBasis | None = None


class FridayGoldEstimate(BaseModel):
    per_bhori: Decimal
    gold_date: date
    fx_date: date


class GoldRate(BaseModel):
    purity: str
    per_gram: Decimal | None
    per_bhori: Decimal | None
    spot_per_gram: Decimal | None
    spot_per_bhori: Decimal | None
    difference_per_gram: Decimal | None
    official: Quote | None
    friday_estimate: FridayGoldEstimate | None = None


class LocalSilverRate(BaseModel):
    purity: str
    per_gram: Decimal | None
    per_bhori: Decimal | None
    official: Quote


class Overview(BaseModel):
    assets: list[Quote]
    gold_rates: list[GoldRate]
    silver_rates: list[LocalSilverRate] = []
    jewellery_presets: list[JewelleryPreset] = []
    bhori_grams: Decimal
    bajus_public: bool
    generated_at: datetime


class Point(BaseModel):
    fx_date: date | None = None
    date: date
    time: datetime
    value: float
    quality: str
    notice_url: str | None = None
    open: float | None = None
    high: float | None = None
    low: float | None = None
    volume: float | None = None
    sma20: float | None = None
    sma50: float | None = None
    sma200: float | None = None


class Indicators(BaseModel):
    as_of: date | None = None
    returns: dict[int, float | None] = {}
    low: float | None = None
    high: float | None = None
    sma20: float | None = None
    rsi14: float | None = None
    volatility_pct: float | None = None
    support: float | None = None
    resistance: float | None = None
    trend: Literal["above", "below", "flat"] | None = None
    pattern: Literal["inside_bar", "outside_bar"] | None = None


class History(BaseModel):
    asset: str
    currency: Currency
    period: Period
    points: list[Point]
    indicators: Indicators
    start_date: date | None = None
    carry_in: Point | None = None
    fx_missing: int = 0


class SyncHealth(BaseModel):
    asset: str
    provider: str
    last_attempt_at: datetime | None
    last_success_at: datetime | None
    last_error: str | None
    retry_at: datetime | None
    daily: int
    samples: int
    events: int
    last_bar: datetime | None
    observations: int
    first_source_at: datetime | None
    last_source_at: datetime | None
    freshness: Freshness


class IndexObservation(BaseModel):
    date: date
    value: float
