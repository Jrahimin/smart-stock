from datetime import UTC, datetime, timedelta
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock

import httpx
import pytest
from fastapi import FastAPI

from app.api.dependencies.auth_dependencies import allow_public_access
from app.core.core_config import Settings
from app.models import GlobalPrice
from app.modules.global_markets import ingestion
from app.modules.global_markets.providers import local_metal_rates
from app.modules.global_markets.service import MarketService
from app.modules.wealth.wealth_router import router
from app.modules.wealth.zakat_schemas import ZakatCalculateRequest
from app.modules.wealth.zakat_service import ZakatService, get_zakat_service

NOW = datetime(2026, 12, 24, 13, tzinfo=UTC)
SETTINGS = Settings(_env_file=None, global_markets_bajus_public=True)
# 22K per gram on 24 December 2026, so 52.5 bhori of silver and 7.5 bhori of gold.
RATES = {"bajus-silver-22k": Decimal("275"), "bajus-22k": Decimal("17325")}
NISAB = {"silver": Decimal("168399.00"), "gold": Decimal("1515591.00")}


def zakat_service(rates=RATES, checked=NOW - timedelta(hours=1), settings=SETTINGS) -> ZakatService:
    async def recent(slugs, now):
        return [
            GlobalPrice(
                asset=slug, kind="quote", period_at=checked, source_at=checked, price=rates[slug],
                provider="Gold Price Bangladesh", quality="local_reference",
                source_url="https://gold-price.bd/api/x/latest.json", vat="unspecified",
            )
            for slug in slugs if slug in rates
        ]

    async def assets(slugs):
        return [
            SimpleNamespace(
                slug=slug, last_success_at=checked, last_error=None, notice_pending=False,
                detected_notice_url=None, detected_notice_at=None,
            )
            for slug in slugs
        ]

    return ZakatService(MarketService(SimpleNamespace(recent=recent, assets=assets), settings))


async def calculate(service=None, **inputs):
    return await (service or zakat_service()).calculate(ZakatCalculateRequest(**inputs), NOW)


@pytest.mark.parametrize("basis", ["silver", "gold"])
async def test_nisab_boundary_on_both_bases(basis):
    nisab = NISAB[basis]
    below = await calculate(basis=basis, cash=nisab - Decimal("0.01"))
    assert below.nisab.amount == nisab
    assert (below.status, below.zakat_amount) == ("not_due", Decimal("0.00"))
    for wealth in (nisab, nisab + Decimal("0.01")):
        due = await calculate(basis=basis, cash=wealth)
        assert due.status == "due"
        assert due.zakat_amount == (wealth * Decimal("0.025")).quantize(Decimal("0.01"))


async def test_five_lakh_is_due_on_silver_but_not_on_gold():
    silver = await calculate(cash=500000)
    assert (silver.nisab.basis, silver.status, silver.zakat_amount) == ("silver", "due", 12500)
    assert silver.nisab_gap == silver.wealth - silver.nisab.amount
    assert (await calculate(cash=500000, basis="gold")).status == "not_due"


async def test_answer_carries_price_date_and_source():
    nisab = (await calculate(cash=1)).nisab
    assert (nisab.price_per_bhori, nisab.price_from) == (Decimal("3207.60"), "saved")
    assert nisab.saved_price_at == NOW - timedelta(hours=1)
    assert nisab.source_url == "https://gold-price.bd/"


@pytest.mark.parametrize("basis", ["silver", "gold"])
@pytest.mark.parametrize(
    ("service", "price_status"),
    [
        (zakat_service(rates={}), "missing"),
        (zakat_service(checked=NOW - timedelta(hours=24)), "stale"),
        (zakat_service(settings=Settings(_env_file=None, global_markets_bajus_public=False)), "missing"),
    ],
)
async def test_missing_or_old_price_gives_no_answer_until_the_user_enters_one(basis, service, price_status):
    unknown = await calculate(service, basis=basis, cash=500000)
    assert (unknown.status, unknown.zakat_amount, unknown.nisab.amount) == ("price_needed", None, None)
    assert unknown.wealth == 500000 and unknown.nisab.saved_price_status == price_status
    assert (unknown.nisab.saved_price_per_bhori is None) == (price_status == "missing")
    own = await calculate(service, basis=basis, cash=500000, price_per_bhori=2000)
    assert own.nisab.price_from == "user" and own.status == "due" and own.zakat_amount == 12500


async def test_liabilities_and_gold_only_are_reported():
    result = await calculate(cash=100000, gold=100000, liabilities=50000)
    assert result.wealth == 150000 and result.status == "not_due" and not result.gold_only
    assert (await calculate(gold=500000)).gold_only
    assert (await calculate(cash=100, liabilities=500)).wealth == -400


@pytest.mark.parametrize(
    ("purity", "per_gram"), [("22k", 17325), ("21k", 16545), ("18k", 14215), ("traditional", 11585)]
)
async def test_gold_by_weight_uses_the_rate_for_its_purity(purity, per_gram):
    service = zakat_service({**RATES, f"bajus-{purity}": Decimal(per_gram)})
    result = await calculate(service, gold_bhori=2, gold_ana=8, gold_purity=purity)
    price = Decimal(per_gram) * Decimal("11.664")
    assert result.gold.price_per_bhori == price
    assert result.wealth == result.gold.value == (price * Decimal("2.5")).quantize(Decimal("0.01"))
    assert result.gold_only and result.status == "due"


async def test_seven_and_a_half_bhori_reaches_the_gold_nisab_exactly():
    assert (await calculate(basis="gold", gold_bhori=7, gold_ana=8)).status == "due"
    assert (await calculate(basis="gold", gold_bhori=7, gold_ana=7)).status == "not_due"
    own = await calculate(basis="gold", gold_bhori=7, gold_ana=8, price_per_bhori=150000)
    assert (own.status, own.wealth) == ("due", 1125000)


async def test_gold_by_weight_is_never_valued_at_an_old_rate():
    old = await calculate(
        zakat_service(checked=NOW - timedelta(hours=30)), gold_bhori=2, price_per_bhori=3000
    )
    assert (old.status, old.gold.value, old.gold.price_status) == ("price_needed", None, "stale")
    typed = await calculate(
        zakat_service(checked=NOW - timedelta(hours=30)), gold=500000, price_per_bhori=3000
    )
    assert typed.status == "due"


async def test_route_uses_the_nisab_calculation_and_rejects_bad_input():
    app = FastAPI()
    app.include_router(router)
    app.dependency_overrides[allow_public_access] = lambda: None
    app.dependency_overrides[get_zakat_service] = lambda: zakat_service()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        url = "/wealth/tools/zakat/calculate"
        assert "nisab" in (await client.post(url, json={"cash": 1})).json()["data"]
        for bad in ({"cash": -5}, {"cash": "abc"}, {"price_per_bhori": 0}, {"basis": "copper"}):
            assert (await client.post(url, json=bad)).status_code == 422


def silver_feed(**change):
    return {
        "commodity": "silver", "currency": "BDT", "unit": "gram", "bhoriInGrams": 11.664,
        "source": "https://www.bajus.org/gold-price", "lastUpdate": "2026-12-24T18:57:05+06:00",
        "latest": {"k18": 225, "k21": 265, "k22": 275, "traditional": 170}, **change,
    }


async def test_silver_feed_is_saved_under_silver_and_never_accepts_gold():
    def reply(payload):
        transport = httpx.MockTransport(lambda _: httpx.Response(200, json=payload))
        return httpx.AsyncClient(transport=transport)

    async with reply(silver_feed()) as client:
        rows = await local_metal_rates(client, NOW, "silver")
    assert {r.asset: r.price for r in rows}["bajus-silver-22k"] == 275 and len(rows) == 4
    async with reply(silver_feed(commodity="gold")) as client:
        with pytest.raises(ValueError):
            await local_metal_rates(client, NOW, "silver")


async def test_scheduled_sync_collects_both_metals(monkeypatch):
    metals = AsyncMock(return_value="not due")
    monkeypatch.setattr(ingestion, "sync_local_metal", metals)
    monkeypatch.setattr(ingestion, "sync_quotes", AsyncMock(return_value={}))
    monkeypatch.setattr(ingestion, "sync_broad_dollar", AsyncMock())
    monkeypatch.setattr(ingestion, "ingestion_assets", lambda _: [])
    await ingestion.scheduled_sync()
    assert [call.args[1] for call in metals.call_args_list] == ["gold", "silver"]
