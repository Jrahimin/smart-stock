from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.core_config import get_settings
from app.core.database_session import get_db_session
from app.modules.global_markets.catalog import BHORI_GRAMS, LOCAL_GOLD_QUALITY, LOCAL_GOLD_URL
from app.modules.global_markets.repository import MarketRepository
from app.modules.global_markets.service import MarketService
from app.modules.wealth.formulas.financial_formulas import calculate_zakat_amount
from app.modules.wealth.zakat_schemas import (
    GoldRead,
    NisabRead,
    ZakatBasis,
    ZakatCalculateRequest,
    ZakatCalculateResponse,
)

NISAB_BHORI: dict[ZakatBasis, Decimal] = {"silver": Decimal("52.5"), "gold": Decimal("7.5")}
# The highest local grade in the saved rates; the feed has no pure metal price.
NISAB_PURITY = "22k"
ZAKAT_RATE = Decimal("2.5")
ANA_PER_BHORI = 16
CENT = Decimal("0.01")


@dataclass(frozen=True)
class SavedRate:
    status: Literal["fresh", "stale", "missing"]
    price: Decimal | None = None
    at: datetime | None = None
    provider: str | None = None
    source_url: str | None = None

    @property
    def usable(self) -> Decimal | None:
        """A saved rate counts only while it is fresh. An old one is reported, never used."""
        return self.price if self.status == "fresh" else None


class ZakatService:
    def __init__(self, markets: MarketService):
        self.markets = markets

    async def saved_rate(self, metal: ZakatBasis, purity: str, now: datetime) -> SavedRate:
        quote = await self.markets.local_rate(metal, purity, now)
        if not quote or not quote.price:
            return SavedRate("missing")
        return SavedRate(
            status="fresh" if quote.freshness in {"fresh", "notice"} else "stale",
            price=(quote.price * BHORI_GRAMS).quantize(CENT),
            at=quote.checked_at or quote.verified_at or quote.as_of,
            provider=quote.provider,
            source_url=LOCAL_GOLD_URL if quote.quality == LOCAL_GOLD_QUALITY else quote.source_url,
        )

    async def nisab(
        self, basis: ZakatBasis, own_price: Decimal | None, now: datetime
    ) -> NisabRead:
        saved = await self.saved_rate(basis, NISAB_PURITY, now)
        price = own_price if own_price is not None else saved.usable
        return NisabRead(
            basis=basis,
            weight_bhori=NISAB_BHORI[basis],
            purity=NISAB_PURITY,
            price_per_bhori=price,
            amount=(price * NISAB_BHORI[basis]).quantize(CENT) if price is not None else None,
            price_from="user" if own_price is not None else "saved" if price is not None else None,
            saved_price_status=saved.status,
            saved_price_per_bhori=saved.price,
            saved_price_at=saved.at,
            provider=saved.provider,
            source_url=saved.source_url,
        )

    async def gold(self, payload: ZakatCalculateRequest, now: datetime) -> GoldRead:
        """Gold given by weight, valued at the rate for its purity."""
        saved = await self.saved_rate("gold", payload.gold_purity, now)
        price = saved.usable
        # The visitor's own 22K gold price sets both the nisab and the value of their gold.
        if payload.basis == "gold" and payload.gold_purity == NISAB_PURITY:
            price = payload.price_per_bhori or price
        bhori = payload.gold_bhori + payload.gold_ana / ANA_PER_BHORI
        return GoldRead(
            purity=payload.gold_purity,
            price_per_bhori=price,
            price_status=saved.status,
            price_at=saved.at,
            provider=saved.provider,
            source_url=saved.source_url,
            value=Decimal("0")
            if bhori == 0
            else (price * bhori).quantize(CENT)
            if price is not None
            else None,
        )

    async def calculate(
        self, payload: ZakatCalculateRequest, now: datetime | None = None
    ) -> ZakatCalculateResponse:
        now = now or datetime.now(UTC)
        nisab = await self.nisab(payload.basis, payload.price_per_bhori, now)
        weighed = await self.gold(payload, now)
        gold = payload.gold + (weighed.value or 0)
        others = payload.cash + payload.investments + payload.receivables
        wealth = gold + others - payload.liabilities
        known = nisab.amount is not None and weighed.value is not None
        return ZakatCalculateResponse(
            status="price_needed"
            if not known
            else "due"
            if wealth >= nisab.amount
            else "not_due",
            wealth=wealth,
            zakat_amount=calculate_zakat_amount(
                wealth, nisab_threshold=nisab.amount, zakat_rate=ZAKAT_RATE
            )
            if known
            else None,
            zakat_rate=ZAKAT_RATE,
            gold_only=gold > 0 and others == 0,
            nisab_gap=wealth - nisab.amount if known else None,
            nisab=nisab,
            gold=weighed,
        )


def get_zakat_service(db: Annotated[AsyncSession, Depends(get_db_session)]) -> ZakatService:
    return ZakatService(MarketService(MarketRepository(db), get_settings()))
