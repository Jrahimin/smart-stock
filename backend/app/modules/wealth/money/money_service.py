from datetime import UTC, date, datetime
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.core_config import get_settings
from app.core.database_session import get_db_session
from app.core.enums import ExchangeCode
from app.core.exception_handlers import AppError, NotFoundError
from app.models import MoneyHolding
from app.modules.wealth.money.money_engine import (
    CENT,
    CertificateTerms,
    Market,
    build_papers,
    dhaka_day,
    holding_view,
    totals,
)
from app.modules.wealth.money.money_journey import build_journey
from app.modules.wealth.money.money_repository import MoneyRepository
from app.modules.wealth.money.money_schemas import (
    AccountMoneyView,
    Event,
    GoldPrice,
    Holding,
    MoneyChange,
    MoneyFacts,
    MoneyView,
    Place,
)
from app.modules.portfolios.portfolios_repository import PortfoliosRepository
from app.modules.wealth.sanchayapatra.calculator import calculate
from app.modules.wealth.sanchayapatra.repository import SanchayapatraRepository
from app.modules.wealth.sanchayapatra.service import read_pack
from app.modules.wealth.sanchayapatra.starter import STARTER_PACK
from app.modules.wealth.zakat_service import ZakatService, get_zakat_service

MAX_HOLDINGS = 100
# Set by the server, never by the visitor.
SERVER_FIELDS = {"id", "version"}


class MoneyConflict(AppError):
    status_code = 409
    error_code = "MONEY_CHANGED_ELSEWHERE"
    message = "This was changed on another device. Reload to see it."


class MoneyService:
    def __init__(
        self,
        session: AsyncSession,
        repository: MoneyRepository,
        rates: SanchayapatraRepository,
        gold: ZakatService,
        portfolios: PortfoliosRepository,
    ) -> None:
        self.session = session
        self.repository = repository
        self.rates = rates
        self.gold = gold
        self.portfolios = portfolios

    # Reading

    async def account(self, user_id: UUID, *, now: datetime | None = None) -> AccountMoneyView:
        settings = await self.repository.settings(user_id)
        facts = MoneyFacts(
            holdings=[Holding.model_validate(row) for row in await self.repository.holdings(user_id)],
            events=[Event.model_validate(row) for row in await self.repository.events(user_id)],
            places=[Place.model_validate(place) for place in settings.places] if settings else [],
        )
        linked = any(h.from_portfolio for h in facts.holdings)
        portfolio = await self._portfolio_value(user_id) if linked else None
        view = await self.view(facts, now=now, portfolio_value=portfolio)
        # Without the sender switched on, the page must not offer reminders that would never come.
        emails = bool(settings and settings.emails) if get_settings().money_email_scheduler_enabled else None
        return AccountMoneyView(**dict(view), emails=emails)

    async def _portfolio_value(self, user_id: UUID) -> Decimal:
        """Shares at their last close, plus Portfolio cash. Read directly, without the decision engine."""
        items = await self.portfolios.list_items(user_id=user_id, exchange=ExchangeCode.DSE)
        shares = {i.stock.id: i.entry.quantity for i in items if i.entry.is_holding and i.entry.quantity}
        prices = await self.portfolios.list_latest_positive_prices(stock_ids=list(shares), end_date=None)
        cash = await self.portfolios.get_cash(user_id=user_id)
        return sum((shares[key] * row.close_price for key, row in prices.items()), cash).quantize(CENT)

    async def view(
        self,
        facts: MoneyFacts,
        *,
        now: datetime | None = None,
        portfolio_value: Decimal | None = None,
    ) -> MoneyView:
        now = now or datetime.now(UTC)
        today = dhaka_day(now)
        gold = await self._gold_prices(facts.holdings, now)
        market = Market(
            gold_per_bhori={price.purity: Decimal(str(price.per_bhori)) for price in gold},
            certificates=await self._certificates(facts.holdings, today),
            portfolio_value=portfolio_value,
        )
        papers = build_papers(facts, market, today)
        return MoneyView(
            today=today,
            holdings=[holding_view(paper, today) for paper in papers if not paper.closed],
            finished=[holding_view(paper, today) for paper in papers if paper.closed],
            events=facts.events,
            places=facts.places,
            totals=totals(papers),
            journey=build_journey(papers, today),
            gold=gold,
        )

    async def _gold_prices(self, holdings: list[Holding], now: datetime) -> list[GoldPrice]:
        prices = []
        for purity in sorted({h.gold_purity for h in holdings if h.type == "gold"}):
            saved = await self.gold.saved_rate("gold", purity, now)
            if saved.price:
                prices.append(
                    GoldPrice(
                        purity=purity, per_bhori=float(saved.price), at=saved.at, stale=saved.usable is None
                    )
                )
        return prices

    async def _certificates(self, holdings: list[Holding], today: date) -> dict[UUID, CertificateTerms]:
        """The official terms for each purchase date. A rate read from the paper always wins."""
        found: dict[UUID, CertificateTerms] = {}
        held: dict[str, Decimal] = {}
        certificates = [h for h in holdings if h.type == "sanchayapatra"]
        for h in sorted(certificates, key=lambda h: (h.start_on or date.max, str(h.id))):
            row = await self.rates.covering(h.start_on) if h.start_on else None
            pack = read_pack(row)
            shape = (pack or STARTER_PACK).certificate(h.certificate_type)
            rate, tax = None, h.tax_rate
            if pack and h.amount:
                result = calculate(
                    pack,
                    shape,
                    h.amount,
                    purchase_date=h.start_on,
                    held_total=sum(held.values(), Decimal(0)),
                    held_same=held.get(h.certificate_type, Decimal(0)),
                )
                rate, tax = result.annual_rate, result.tax_rate
            held[h.certificate_type] = held.get(h.certificate_type, Decimal(0)) + (h.amount or 0)
            found[h.id] = CertificateTerms(rate, tax, shape.payout_months or 0, shape.tenure_years * 12)
        return found

    # Changing

    async def apply(self, user_id: UUID, change: MoneyChange) -> AccountMoneyView:
        settings = await self.repository.lock_settings(user_id)
        rows = {row.id: row for row in await self.repository.holdings(user_id, for_update=True)}
        await self.repository.delete_holdings(user_id, change.remove)
        for removed in change.remove:
            rows.pop(removed, None)

        if await self.repository.taken_by_others({h.id for h in change.holdings}, user_id):
            raise NotFoundError()
        for holding in change.holdings:
            self._save_holding(user_id, holding, rows)
        if len(rows) > MAX_HOLDINGS:
            raise AppError("There are too many papers", error_code="MONEY_TOO_MANY")
        await self.session.flush()

        if any(event.holding_id not in rows for event in change.events):
            raise NotFoundError()
        now = datetime.now(UTC)
        answers = {(event.holding_id, event.key): event for event in change.events}
        for (holding_id, key), event in answers.items():
            if event.status is None:
                await self.repository.delete_event(holding_id, key)
        await self.repository.save_events(
            [
                {
                    "holding_id": event.holding_id,
                    "key": event.key,
                    "status": event.status,
                    "happened_on": event.happened_on,
                    "amount": event.amount,
                    "recorded_at": min(event.recorded_at, now),
                }
                for event in answers.values()
                if event.status
            ]
        )
        if change.places is not None:
            settings.places = [place.model_dump(mode="json") for place in change.places]
        await self.session.commit()
        return await self.account(user_id)

    def _save_holding(self, user_id: UUID, holding: Holding, rows: dict[UUID, MoneyHolding]) -> None:
        values = holding.model_dump(exclude=SERVER_FIELDS)
        if holding.checked_at:  # A phone with a fast clock must not hide later answers.
            values["checked_at"] = min(holding.checked_at, datetime.now(UTC))
        row = rows.get(holding.id)
        if row is None:
            if holding.version:
                raise MoneyConflict()
            row = MoneyHolding(id=holding.id, user_id=user_id, version=1, **values)
            self.session.add(row)
            rows[holding.id] = row
            return
        if holding.version == 0:
            return  # Sent twice, for example when moving papers from the browser. The first copy stays.
        if holding.version != row.version:
            raise MoneyConflict()
        for name, value in values.items():
            setattr(row, name, value)
        row.version += 1

    async def set_emails(self, user_id: UUID, enabled: bool) -> None:
        (await self.repository.lock_settings(user_id)).emails = enabled
        await self.session.commit()

    async def stop_emails(self, user_id: UUID) -> None:
        """Changes nothing for someone who no longer has My Money."""
        if settings := await self.repository.settings(user_id):
            settings.emails = False
            await self.session.commit()

    async def delete_all(self, user_id: UUID) -> None:
        await self.repository.delete_holdings(user_id)
        await self.repository.delete_settings(user_id)
        await self.session.commit()


def build_money_service(session: AsyncSession) -> MoneyService:
    return MoneyService(
        session,
        MoneyRepository(session),
        SanchayapatraRepository(session),
        get_zakat_service(session),
        PortfoliosRepository(session),
    )


def get_money_service(
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> MoneyService:
    return build_money_service(session)
