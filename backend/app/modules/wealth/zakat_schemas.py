from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

ZakatBasis = Literal["silver", "gold"]
GoldPurity = Literal["22k", "21k", "18k", "traditional"]
Amount = Annotated[Decimal, Field(ge=0, le=Decimal("1000000000000"))]


class ZakatCalculateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    cash: Amount = Decimal("0")
    gold: Amount = Decimal("0")
    # Gold given by weight is valued at the saved local rate and added to `gold`.
    gold_bhori: Annotated[Decimal, Field(ge=0, le=Decimal("100000"))] = Decimal("0")
    gold_ana: Annotated[Decimal, Field(ge=0, lt=16)] = Decimal("0")
    gold_purity: GoldPurity = "22k"
    investments: Amount = Decimal("0")
    receivables: Amount = Decimal("0")
    liabilities: Amount = Decimal("0")
    basis: ZakatBasis = "silver"
    price_per_bhori: Annotated[Decimal, Field(gt=0, le=Decimal("100000000"))] | None = None


class NisabRead(BaseModel):
    basis: ZakatBasis
    weight_bhori: Decimal
    purity: str
    price_per_bhori: Decimal | None
    amount: Decimal | None
    price_from: Literal["saved", "user"] | None
    saved_price_status: Literal["fresh", "stale", "missing"]
    saved_price_per_bhori: Decimal | None
    saved_price_at: datetime | None
    provider: str | None
    source_url: str | None


class GoldRead(BaseModel):
    purity: GoldPurity
    price_per_bhori: Decimal | None
    price_status: Literal["fresh", "stale", "missing"]
    price_at: datetime | None
    provider: str | None
    source_url: str | None
    value: Decimal | None


class ZakatCalculateResponse(BaseModel):
    status: Literal["due", "not_due", "price_needed"]
    wealth: Decimal
    zakat_amount: Decimal | None
    zakat_rate: Decimal
    gold_only: bool
    nisab_gap: Decimal | None
    nisab: NisabRead
    gold: GoldRead
