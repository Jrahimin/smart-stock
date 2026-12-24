from datetime import UTC, datetime, timedelta
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import httpx
import pytest
from pydantic import ValidationError

from app.core.core_config import Settings
from app.models import GlobalPrice
from app.modules.global_markets.analytics import completed, freshness, market_indicators
from app.modules.global_markets.catalog import CATALOG, public_assets
from app.modules.global_markets.providers import (
    BajusNotice,
    ProviderError,
    broad_dollar_history,
    daily_bar,
    fetch_json,
    fx_history,
    local_metal_rates,
    metal_reference_history,
    midnight,
    published_notice,
    spot,
)
from app.modules.global_markets.service import MarketService, UnknownMarket

NOW = datetime(2026, 5, 12, 12, tzinfo=UTC)
DAY = NOW.date()
SETTINGS = Settings(_env_file=None, global_markets_bajus_public=True, global_markets_crypto_public=False)
NOTICE = dict(
    effective="2026-05-12",
    source_url="https://www.bajus.org/storage/rates.pdf",
    vat="included",
    unit="BDT/gram",
    rates={"22k": 8000, "21k": 7600, "18k": 6900, "traditional": 6000},
)


def row(slug, day, price, *, kind="daily", hour=0, ohlc=None):
    t = midnight(day)
    return GlobalPrice(
        asset=slug,
        kind=kind,
        period_at=t,
        source_at=t + timedelta(hours=hour),
        price=Decimal(str(price)),
        provider=CATALOG[slug].provider,
        source_url="https://example.org/",
        quality="sample" if kind == "quote" else "ohlc" if ohlc else "reference",
        open=ohlc[0] if ohlc else None,
        high=ohlc[1] if ohlc else None,
        low=ohlc[2] if ohlc else None,
    )


def client(handler):
    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


@pytest.mark.parametrize("value", ["-1", "NaN", "Infinity", "0", None])
async def test_invalid_spot_is_rejected(value):
    async with client(
        lambda r: httpx.Response(
            200, json={"price": value, "symbol": "XAU", "updatedAt": NOW.isoformat()}
        )
    ) as c:
        with pytest.raises((ValueError, ArithmeticError)):
            await spot(c, CATALOG["gold"], NOW)


async def test_429_honors_retry_and_does_not_retry_immediately():
    calls = []

    def throttle(req):
        calls.append(req)
        return httpx.Response(429, headers={"Retry-After": "7200"})

    async with client(throttle) as c:
        with pytest.raises(ProviderError) as err:
            await fetch_json(c, "https://example.org")
    assert err.value.retry_seconds == 7200 and len(calls) == 1


async def test_transient_failure_retries(monkeypatch):
    attempts = iter([httpx.Response(503), httpx.Response(200, json={"ok": 1})])
    monkeypatch.setattr("app.modules.global_markets.providers.asyncio.sleep", AsyncMock())
    async with client(lambda _: next(attempts)) as c:
        assert await fetch_json(c, "https://example.org") == {"ok": 1}


async def test_fx_validates_pair_and_dates():
    async with client(
        lambda r: httpx.Response(
            200, json=[{"date": str(DAY), "base": "EUR", "quote": "BDT", "rate": 111}]
        )
    ) as c:
        with pytest.raises(ValueError):
            await fx_history(c, DAY, DAY)


async def test_fx_history_ignores_extra_dates_and_preserves_requested_rates():
    rows = [
        {"date": (DAY + timedelta(days=offset)).isoformat(), "base": "USD", "quote": "BDT", "rate": 120 + offset}
        for offset in (-1, 0, 1)
    ]
    async with client(lambda request: httpx.Response(200, json=rows)) as c:
        result = await fx_history(c, DAY, DAY)
    assert len(result) == 1
    assert result[0].period_at == midnight(DAY)
    assert result[0].price == Decimal("120")


async def test_local_history_prefers_official_notice_without_replacing_current_quote():
    reference = row("bajus-22k", DAY, 100, kind="daily")
    reference.quality = "reference"
    notice = row("bajus-22k", DAY, 120, kind="event", hour=1)
    notice.quality = "notice_time"
    repo = SimpleNamespace(records=AsyncMock(return_value=[reference, notice]), prior_event=AsyncMock(return_value=None))
    service = MarketService(repo, SETTINGS)
    history = await service.history("bajus-22k", "1w", "BDT", NOW)
    assert [p.value for p in history.points] == [120]
    assert service.quote(CATALOG["bajus-22k"], [reference, notice], NOW).price == 120


def test_local_change_skips_unchanged_source_transition():
    older = row("bajus-22k", DAY - timedelta(days=2), 17370, kind="event")
    same = row("bajus-22k", DAY - timedelta(days=1), 17955, kind="event")
    latest = row("bajus-22k", DAY, 17955, kind="quote")
    latest.quality = "local_reference"
    quote = MarketService(None, SETTINGS).quote(CATALOG["bajus-22k"], [older, same, latest], NOW)
    assert quote.change_per_gram == Decimal("585")


async def test_completed_daily_bar_validates_window_and_range():
    d = DAY - timedelta(days=2)

    def payload(req):
        return {
            **{k: int(v) for k, v in req.url.params.items()},
            "open": 11,
            "close": 12,
            "high": 15,
            "low": 10,
        }

    async with client(lambda r: httpx.Response(200, json=payload(r))) as c:
        bar = await daily_bar(c, CATALOG["gold"], d, "test-key")
        assert bar.volume is None and bar.price == 12 and bar.quality == "ohlc"
    async with client(lambda r: httpx.Response(200, json={**payload(r), "low": 14})) as c:
        with pytest.raises(ValueError):
            await daily_bar(c, CATALOG["gold"], d, "test-key")


def test_bajus_effective_day_is_dhaka_date_and_intraday_is_preserved():
    notice = BajusNotice.model_validate(NOTICE)
    event = notice.observations(NOW)[0]
    assert event.period_at.astimezone(UTC) == midnight(DAY) - timedelta(hours=6)
    assert event.quality == "notice_date" and event.vat == "included"
    timed = BajusNotice.model_validate(
        {**NOTICE, "effective": "2026-05-12T10:30:00+06:00"}
    ).observations(NOW)[0]
    assert timed.quality == "notice_time" and timed.period_at.minute == 30


def test_batch_accepts_gold_and_silver_on_same_date_but_rejects_duplicate(tmp_path):
    from app.jobs.global_markets import read_notice_csv

    path = tmp_path / "reviewed.csv"
    header = "metal,effective,source_url,unit,vat,22k,21k,18k,traditional\n"
    fields = ",2026-05-12,https://www.bajus.org/storage/rates.pdf,BDT/gram,included,100,95,80,75\n"
    path.write_text(header + "gold" + fields + "silver" + fields)
    gold, silver = read_notice_csv(path)
    assert gold.observations(NOW)[0].asset == "bajus-22k"
    prices = silver.observations(NOW)
    assert len(prices) == 4
    assert all(p.asset.startswith("bajus-silver-") and p.vat == "included" for p in prices)
    with path.open("a") as stream:
        stream.write("silver" + fields)
    with pytest.raises(ValueError, match="CSV row 4"):
        read_notice_csv(path)


def test_jewellery_policy_requires_a_dated_official_source():
    from app.modules.global_markets.presets import JewelleryPreset

    sample = dict(kind="making", percent=5, as_of=DAY, source_url=NOTICE["source_url"])
    assert JewelleryPreset(**sample).as_of == DAY
    for invalid in ({"source_url": "https://example.com"}, {"percent": 101}, {"as_of": None}):
        with pytest.raises(ValidationError):
            JewelleryPreset(**(sample | invalid))


@pytest.mark.parametrize(
    "change",
    [
        {"source_url": "https://other.test/rate.pdf"},
        {"rates": {"22k": 12}},
        {"unit": "BDT/bhori"},
        {"effective": "2026-05-12T10:20:00"},
    ],
)
def test_bajus_rejects_ambiguous_notices(change):
    with pytest.raises(ValidationError):
        BajusNotice.model_validate({**NOTICE, **change})


async def test_bajus_matches_gold_table_only():
    names = ["22 KARAT", "21 KARAT", "18 KARAT", "TRADITIONAL"]
    html = (
        '<a href="/notices/gold.pdf">View In PDF</a><table>'
        + "".join(
            f"<tr><th>{name} Gold</th><td>Hallmarked</td><td>12,345 BDT/GRAM</td></tr>"
            for name in names
        )
        + "<tr><td>22 KARAT Silver</td><td>85 BDT/GRAM</td></tr></table>"
    )
    async with client(lambda r: httpx.Response(200, text=html)) as c:
        url, values = await published_notice(c)
        assert url == "https://www.bajus.org/notices/gold.pdf" and set(values.values()) == {
            Decimal(12345)
        }


def test_sampled_day_does_not_fabricate_ohlc_or_turn_an_incomplete_day_into_history():
    gold = CATALOG["gold"]
    monday = DAY - timedelta(days=1)
    sample = row("gold", monday, 15, kind="quote", hour=22)
    actual = row("gold", monday, 16, ohlc=(15, 17, 13))
    today = row("gold", DAY, 20, kind="quote", hour=22)
    early = row("gold", monday - timedelta(days=3), 14, kind="quote", hour=3)
    assert completed([today, early], gold, NOW) == []
    point = completed([sample], gold, NOW)[0]
    assert point.value == 15 and point.open is None and point.volume is None
    assert completed([actual, sample, today], gold, NOW)[0].value == 16


def test_analytics_returns_lookback_and_gaps():
    rows = [row("bitcoin", DAY - timedelta(days=40 - i), 100 + i) for i in range(40)]
    points = completed(rows, CATALOG["bitcoin"], NOW)
    info = market_indicators(points, DAY - timedelta(days=7), True)
    assert info.returns[7] == pytest.approx((139 / 132 - 1) * 100, abs=0.0001)
    assert info.returns[90] is None and info.rsi14 == 100 and info.sma20 == 129.5
    assert info.low == 133 and info.high == 139 and info.support is None
    assert market_indicators(points[:5] + points[-1:], points[0].date, True).sma20 is None


async def test_historical_bdt_uses_matching_day_and_suppresses_converted_ohlc():
    market = [row("gold", DAY - timedelta(days=i), 10, ohlc=(10, 12, 8)) for i in [3, 2, 1]]
    fx = [row("usd-bdt", DAY - timedelta(days=i), n) for i, n in [(3, 100), (1, 120), (0, 200)]]
    repo = SimpleNamespace(records=AsyncMock(side_effect=[market, fx]))
    h = await MarketService(repo, SETTINGS).history("gold", "1w", "BDT", NOW)
    assert [p.value for p in h.points] == [1000, 1200] and h.fx_missing == 1
    assert all(p.open is None and p.high is None and p.volume is None for p in h.points)


async def test_overview_purity_bhori_and_stale_or_missing_fx():
    spec = BajusNotice.model_validate(NOTICE)
    notices = [GlobalPrice(**r.model_dump()) for r in spec.observations(NOW)]
    feed = {
        "commodity": "gold", "currency": "BDT", "unit": "gram", "bhoriInGrams": 11.664,
        "source": "https://www.bajus.org/gold-price",
        "lastUpdate": (NOW - timedelta(days=1)).isoformat(),
        "latest": {"k22": 8000, "k21": 7600, "k18": 6900, "traditional": 6000},
    }
    async with client(lambda _: httpx.Response(200, json=feed)) as http:
        rates = await local_metal_rates(http, NOW)
        assert all(r.source_at != r.period_at and r.vat == "unspecified" for r in rates)
    with pytest.raises(ValueError):
        async with client(lambda _: httpx.Response(200, json={**feed, "latest": {"k22": 8000}})) as http:
            await local_metal_rates(http, NOW)
    gold = row("gold", DAY, Decimal("3110.34768"), kind="quote", hour=12)
    fx = row("usd-bdt", DAY, 120)
    repo = SimpleNamespace(
        recent=AsyncMock(return_value=[gold, fx, *notices, *(GlobalPrice(**r.model_dump()) for r in rates)]),
        assets=AsyncMock(
            return_value=[
                SimpleNamespace(
                    slug=r.asset,
                    last_success_at=NOW,
                    last_error="temporary failure",
                    notice_pending=True,
                    detected_notice_url=None,
                    detected_notice_at=None,
                )
                for r in notices
            ]
        ),
    )
    service = MarketService(repo, SETTINGS)
    result = await service.overview(NOW)
    value = result.gold_rates[0]
    assert value.spot_per_gram == 11000 and value.per_bhori == Decimal("93312")
    assert value.difference_per_gram == -3000 and result.gold_rates[-1].spot_per_gram is None
    assert value.official.freshness == "fresh" and not value.official.notice_pending
    assert value.official.checked_at == NOW and value.official.as_of == NOW
    assert value.official.source_generated_at == NOW - timedelta(days=1)
    old = await service.overview(NOW + timedelta(days=10))
    assert (
        old.gold_rates[0].spot_per_gram is None and old.gold_rates[0].official.freshness == "stale"
    )
    assert old.gold_rates[0].difference_per_gram is None


@pytest.mark.parametrize("slug", ["bitcoin", "bajus-22k", "not-a-market"])
async def test_disabled_or_unknown_market_is_private_on_direct_route(slug):
    s = Settings(_env_file=None, global_markets_assets="gold,bitcoin", global_markets_bajus_public=False, global_markets_crypto_public=False)
    assert [a.slug for a in public_assets(s)] == ["gold"]
    with pytest.raises(UnknownMarket):
        await MarketService(None, s).history(slug, "1w", None, NOW)


def test_crypto_markets_are_public_by_default():
    settings = Settings(_env_file=None)
    assert {"bitcoin", "ethereum"}.issubset({asset.slug for asset in public_assets(settings)})


def test_sessions_do_not_follow_dse_or_hide_old_quote():
    saturday = datetime(2026, 5, 9, 10, tzinfo=UTC)
    assert freshness(CATALOG["gold"], saturday - timedelta(hours=15), saturday, 30) == "closed"
    assert freshness(CATALOG["gold"], saturday - timedelta(days=7), saturday, 30) == "stale"
    assert freshness(CATALOG["bitcoin"], saturday - timedelta(hours=15), saturday, 30) == "stale"


def test_spot_quote_ignores_later_bar_and_stale_friday_fallback():
    service = MarketService(None, SETTINGS)
    quote = row("gold", DAY, 100, kind="quote", hour=12)
    bar = row("gold", DAY, 95, hour=23, ohlc=(94, 100, 90))
    result = service.quote(CATALOG["gold"], [bar, quote], NOW)
    assert result.price == 100 and result.valid_until == NOW + timedelta(minutes=45)
    assert service.quote(CATALOG["gold"], [bar], NOW).price is None
    sat = datetime(2026, 12, 5, 10, tzinfo=UTC)
    assert freshness(CATALOG["gold"], sat - timedelta(hours=62), sat, 30) == "stale"


async def test_weekend_gold_valuation_uses_friday_close_then_resumes_spot():
    reopened = datetime(2026, 12, 6, 22, 10, tzinfo=UTC)
    saturday = reopened - timedelta(days=1)
    friday = saturday.date() - timedelta(days=1)
    close = row("gold", friday, 3800, hour=23, ohlc=(3750, 3825, 3710))
    sample = row("gold", friday, 3798, kind="quote", hour=21)
    weekend = row("gold", saturday.date(), 4100, kind="quote", hour=14)
    fx = row("usd-bdt", friday, 125)
    settings = Settings(_env_file=None, global_markets_bajus_public=False)
    repo = SimpleNamespace(recent=AsyncMock(return_value=[close, sample, weekend, fx]))
    service = MarketService(repo, settings)

    result = await service.overview(saturday)
    gold = next(q for q in result.assets if q.slug == "gold")
    assert (gold.price, gold.freshness, gold.as_of.date()) == (3800, "closed", friday)
    assert gold.valid_until == reopened - timedelta(minutes=10)
    assert result.gold_rates[0].spot_per_bhori.quantize(Decimal("0.01")) == Decimal("163284.00")

    repo.recent.return_value = [sample, weekend, fx]
    assert (await service.overview(saturday)).assets[0].price == 3798
    repo.recent.return_value = [weekend, fx]
    assert (await service.overview(saturday)).gold_rates[0].spot_per_bhori is None

    preopen = row("gold", reopened.date(), 4100, kind="quote", hour=21)
    fresh = row("gold", reopened.date(), 3900, kind="quote", hour=22)
    repo.recent.return_value = [close, preopen, fx]
    result = await service.overview(reopened)
    gold = next(q for q in result.assets if q.slug == "gold")
    assert (gold.price, gold.freshness, gold.as_of.date()) == (3800, "awaiting_quote", friday)
    assert gold.valid_until is None
    assert result.gold_rates[0].spot_per_bhori.quantize(Decimal("0.01")) == Decimal("163284.00")
    assert (await service.overview(reopened + timedelta(days=1))).assets[
        0
    ].freshness == "awaiting_quote"
    repo.recent.return_value = [close, fresh, fx]
    result = await service.overview(reopened)
    assert result.assets[0].freshness == "fresh" and result.assets[0].price == 3900
    assert result.gold_rates[0].spot_per_bhori is not None
    assert (await service.overview(reopened + timedelta(hours=3))).assets[0].freshness == "stale"


async def test_friday_bdt_estimate_keeps_its_original_reference_when_fx_is_delayed():
    friday = datetime(2026, 12, 4, tzinfo=UTC).date()
    reopened = datetime(2026, 12, 7, 11, 5, tzinfo=UTC)
    friday_gold = row("gold", friday, 3800, hour=23, ohlc=(3750, 3825, 3710))
    friday_fx = row("usd-bdt", friday - timedelta(days=3), 125)
    new_gold = row("gold", reopened.date(), 3900, kind="quote", hour=11)
    new_fx = row("usd-bdt", reopened.date(), 126)
    settings = Settings(_env_file=None, global_markets_bajus_public=False)
    repo = SimpleNamespace(recent=AsyncMock(return_value=[friday_gold, friday_fx]))
    service = MarketService(repo, settings)

    waiting = (await service.overview(reopened)).gold_rates[0]
    assert waiting.spot_per_bhori is None
    estimate = waiting.friday_estimate
    assert (estimate.gold_date, estimate.fx_date) == (friday, friday_fx.source_at.date())
    assert estimate.per_bhori.quantize(Decimal("0.01")) == Decimal("163284.00")

    repo.recent.return_value = [friday_gold, friday_fx, new_gold]
    result = await service.overview(reopened)
    assert result.gold_rates[0].spot_per_bhori is None
    assert result.gold_rates[0].friday_estimate == estimate
    assert result.gold_rates[-1].friday_estimate is None

    repo.recent.return_value.append(new_fx)
    converted = (await service.overview(reopened)).gold_rates[0]
    assert converted.spot_per_bhori > estimate.per_bhori
    assert converted.friday_estimate == estimate


def test_sparse_weekday_observations_do_not_produce_daily_indicators():
    rows = [row("gold", DAY - timedelta(days=4 * i), 150 - i) for i in range(25, 0, -1)]
    points = completed(rows, CATALOG["gold"], NOW)
    info = market_indicators(points, points[0].date, False)
    assert info.volatility_pct is None and info.sma20 is None and info.rsi14 is None


async def test_metal_reference_uses_usd_blended_weekdays_without_ohlc():
    monday = DAY - timedelta(days=1)
    sunday = DAY - timedelta(days=2)

    def payload(request):
        assert request.url.params["base"] == "XAU"
        assert request.url.params["quotes"] == "USD"
        assert "providers" not in request.url.params
        return httpx.Response(
            200,
            json=[
                {"date": str(sunday), "base": "XAU", "quote": "USD", "rate": 101},
                {"date": str(monday), "base": "XAU", "quote": "USD", "rate": 102},
            ],
        )

    async with client(payload) as provider:
        rows = await metal_reference_history(provider, CATALOG["gold"], sunday, monday)
    assert len(rows) == 1
    assert rows[0].period_at == midnight(monday)
    assert rows[0].price == 102 and rows[0].quality == "reference"
    assert rows[0].provider == "Frankfurter" and rows[0].open is None and rows[0].volume is None


async def test_bajus_cloudflare_challenge_is_reported_as_access_failure():
    async with client(
        lambda _: httpx.Response(403, headers={"cf-mitigated": "challenge"})
    ) as provider:
        with pytest.raises(ProviderError, match="BAJUS Cloudflare challenge"):
            await published_notice(provider)


def test_reference_history_never_becomes_a_spot_movement_baseline():
    service = MarketService(None, SETTINGS)
    latest = row("gold", DAY, 100, kind="quote", hour=12)
    reference = row("gold", DAY - timedelta(days=1), 90)
    reference.provider = "Frankfurter"
    quote = service.quote(CATALOG["gold"], [latest, reference], NOW)
    assert quote.price == 100 and quote.change_pct is None
    assert quote.sparkline == [90]


async def test_history_scheduler_fetches_both_assets_then_stops_at_quota(monkeypatch):
    from app.modules.global_markets import ingestion

    settings = Settings(_env_file=None, global_markets_gold_api_key="test-key", global_markets_crypto_public=False)
    fetch = AsyncMock(side_effect=["stored 1", "stored 1", "quota window reserved"])
    monkeypatch.setattr(ingestion, "get_settings", lambda: settings)
    monkeypatch.setattr(ingestion, "order_crypto_for_history", AsyncMock(side_effect=lambda assets: assets))
    monkeypatch.setattr(ingestion, "backfill", fetch)
    monkeypatch.setattr(ingestion.asyncio, "sleep", AsyncMock())
    await ingestion.scheduled_history()
    assert [call.args[1].slug for call in fetch.call_args_list] == ["gold", "silver", "gold"]


async def test_history_scheduler_stops_immediately_on_provider_rate_limit(monkeypatch):
    from app.modules.global_markets import ingestion

    settings = Settings(_env_file=None, global_markets_gold_api_key="test-key")
    fetch = AsyncMock(side_effect=ProviderError("HTTP 429", 3600))
    monkeypatch.setattr(ingestion, "get_settings", lambda: settings)
    monkeypatch.setattr(ingestion, "order_crypto_for_history", AsyncMock(side_effect=lambda assets: assets))
    monkeypatch.setattr(ingestion, "backfill", fetch)
    await ingestion.scheduled_history()
    assert fetch.await_count == 1


@pytest.mark.parametrize("period", ["all", "ytd"])
async def test_long_history_preserves_available_completed_dates(period):
    first = DAY - timedelta(days=500)
    stored = [row("gold", first, 40), row("gold", DAY - timedelta(days=1), 50)]
    repo = AsyncMock()
    repo.first_observation.return_value = midnight(first)
    repo.records.return_value = stored
    history = await MarketService(repo, SETTINGS).history("gold", period, "USD", NOW)
    assert [p.value for p in history.points] == ([40, 50] if period == "all" else [50])
    assert all(p.open is None for p in history.points)


async def test_detected_notice_survives_failed_verification(monkeypatch):
    from app.modules.global_markets import ingestion

    states = [
        SimpleNamespace(
            slug=a.slug,
            detected_notice_url=None,
            detected_notice_at=None,
            detected_rate=None,
            notice_pending=False,
        )
        for a in ingestion.LOCAL
    ]
    repo = AsyncMock()
    repo.claim.return_value = True
    repo.recent.return_value = []
    repo.assets.return_value = states
    monkeypatch.setattr(ingestion, "MarketRepository", lambda _: repo)
    monkeypatch.setattr(ingestion, "get_settings", lambda: SETTINGS)
    rates = {key: Decimal(v) for key, v in NOTICE["rates"].items()}
    board = (NOTICE["source_url"], rates)
    monkeypatch.setattr(
        ingestion,
        "published_notice",
        AsyncMock(
            side_effect=[board, board, ProviderError("BAJUS Cloudflare challenge (HTTP 403)")]
        ),
    )
    session_factory = MagicMock()
    for attempt in range(3):
        await ingestion.verify_bajus(AsyncMock(), session_factory=session_factory)
        identity = [(s.detected_notice_url, s.detected_notice_at, s.detected_rate) for s in states]
        assert all(s.notice_pending for s in states)
        if attempt == 0:
            initial = identity
        else:
            assert identity == initial


async def test_broad_dollar_csv_keeps_calendar_gaps_and_validates_series():
    csv = "observation_date,DTWEXBGS\n2026-05-08,123.1\n2026-05-11,\n2026-05-12,124"
    async with httpx.AsyncClient(
        transport=httpx.MockTransport(lambda _: httpx.Response(200, text=csv))
    ) as client:
        rows = await broad_dollar_history(client, DAY - timedelta(days=4), DAY)
        assert [(r.period_at.date(), r.price) for r in rows] == [
            (DAY - timedelta(days=4), Decimal("123.1")),
            (DAY, 124),
        ]
        csv = csv.replace("DTWEXBGS", "DXY")
        with pytest.raises(ValueError, match="Unexpected FRED series"):
            await broad_dollar_history(client, DAY - timedelta(days=4), DAY)


def test_historical_archive_import_preserves_units_sources_and_missing_values(tmp_path):
    from app.jobs.global_markets import read_historical_gold_csv

    path = tmp_path / "archive.csv"
    path.write_text(
        "date_as_published,22k_bdt_per_gram,21k_bdt_per_gram,18k_bdt_per_gram,"
        "traditional_bdt_per_gram,source_url\n"
        "2007-03-07,1620,1547,,1372,https://www.alaminjewellers.com/gold-price-history-bangladesh/\n",
        encoding="utf-8",
    )
    rows = read_historical_gold_csv(path)
    assert {row.asset for row in rows} == {"bajus-22k", "bajus-21k", "bajus-traditional"}
    assert next(row for row in rows if row.asset == "bajus-22k").price == Decimal("1620")
    assert all(row.kind == "daily" and row.quality == "reference" for row in rows)
    assert all(row.provider == "www.alaminjewellers.com" for row in rows)


@pytest.mark.parametrize("slug", ["bitcoin", "ethereum"])
async def test_crypto_weekend_conversion_uses_dated_prior_fx(slug):
    settings = Settings(_env_file=None, global_markets_crypto_public=True)
    friday = DAY - timedelta(days=4)
    dates = [friday - timedelta(days=1), friday, friday + timedelta(days=2)]
    market = [row(slug, d, 10, ohlc=(9, 11, 8)) for d in dates]
    fx = [row("usd-bdt", friday - timedelta(days=7), 80), row("usd-bdt", friday, 100)]
    repo = SimpleNamespace(records=AsyncMock(side_effect=[market, fx]))
    result = await MarketService(repo, settings).history(slug, "1w", "BDT", NOW)
    assert [(p.date, p.fx_date, p.value) for p in result.points] == [
        (d, friday, 1000) for d in dates[1:]
    ]
    assert result.fx_missing == 1 and all(p.high is None for p in result.points)
    assert not completed([row(slug, friday, 10, kind="quote", hour=23)], CATALOG[slug], NOW)
    assert freshness(CATALOG[slug], midnight(dates[-1]), midnight(dates[-1]), 15) == "fresh"
    assert slug not in MarketService(repo, SETTINGS).assets

async def test_crypto_backfill_uses_spare_capacity_while_public_flag_is_off(monkeypatch):
    from app.modules.global_markets import ingestion

    settings = Settings(_env_file=None, global_markets_gold_api_key="test-key")
    fetch = AsyncMock(side_effect=["complete"] * 7 + ["quota window reserved"])
    bulk = AsyncMock(return_value="complete or already running")
    monkeypatch.setattr(ingestion, "get_settings", lambda: settings)
    monkeypatch.setattr(ingestion, "order_crypto_for_history", AsyncMock(side_effect=lambda assets: assets))
    monkeypatch.setattr(ingestion, "backfill", fetch)
    monkeypatch.setattr(ingestion, "backfill_crypto_averages", bulk)
    monkeypatch.setattr(ingestion.asyncio, "sleep", AsyncMock())
    await ingestion.scheduled_history()
    windows = [(call.args[1].slug, (call.args[3] - call.args[2]).days) for call in fetch.call_args_list]
    assert windows[:4] == [("gold", 0), ("silver", 0), ("gold", 6), ("silver", 6)]
    assert set(windows[4:6]) == {(slug, 0) for slug in ("bitcoin", "ethereum")}
    assert bulk.await_count == 0  # The recent OHLC windows run before bulk history.


def test_crypto_volatility_uses_calendar_days_and_resets_on_a_missing_sunday():
    from math import log, sqrt
    from statistics import stdev

    values = [100 + i + i % 3 for i in range(21)]
    rows = [row("ethereum", DAY - timedelta(days=21 - i), price) for i, price in enumerate(values)]
    points = completed(rows, CATALOG["ethereum"], NOW)
    result = market_indicators(points, points[0].date, True)
    expected = stdev(log(b / a) for a, b in zip(values, values[1:])) * sqrt(365) * 100
    assert result.volatility_pct == pytest.approx(expected)
    incomplete = [p for p in points if p.date != DAY - timedelta(days=2)]
    assert market_indicators(incomplete, points[0].date, True).volatility_pct is None


async def test_crypto_history_averages_validate_and_preserve_daily_quality():
    from app.modules.global_markets.providers import crypto_daily_averages

    async with client(lambda _: httpx.Response(200, json=[
        {"day": "2026-05-10 00:00:00", "avg_price": "101.25"},
        {"day": "2026-05-11 00:00:00", "avg_price": "103"},
    ])) as c:
        rows = await crypto_daily_averages(c, CATALOG["bitcoin"], DAY - timedelta(days=2), DAY - timedelta(days=1), "test")
    assert [r.quality for r in rows] == ["daily_average", "daily_average"]
    assert rows[0].price == Decimal("101.25") and rows[0].open is None


def test_crypto_indicators_do_not_cross_average_close_boundary():
    points = completed([row("bitcoin", DAY - timedelta(days=30-i), 100+i) for i in range(30)], CATALOG["bitcoin"], NOW)
    for p in points[:20]:
        p.quality = "daily_average"
    signals = market_indicators(points, points[0].date, True)
    assert signals.returns[7] is not None and signals.returns[30] is None
    assert signals.sma20 is None and signals.rsi14 is None

async def test_history_reservation_stops_after_first_available_rolling_slot():
    from app.modules.global_markets.ingestion import reserve_history

    repo = SimpleNamespace(reserve=AsyncMock(return_value=True))
    assert await reserve_history(repo, NOW)
    assert [call.args[0] for call in repo.reserve.call_args_list] == [
        "gold-history", "gold-history-slot-1", "gold-rolling-slot-1"
    ]


async def test_crypto_history_order_uses_last_persisted_candle(monkeypatch):
    from contextlib import asynccontextmanager
    from app.modules.global_markets import ingestion

    last_saved = {"bitcoin": NOW, "ethereum": NOW - timedelta(minutes=30)}
    @asynccontextmanager
    async def transaction():
        yield object()

    repo = SimpleNamespace(latest_ohlc_ingestion=AsyncMock(side_effect=lambda _: last_saved.copy()))
    monkeypatch.setattr(ingestion, "AsyncSessionLocal", SimpleNamespace(begin=transaction))
    monkeypatch.setattr(ingestion, "MarketRepository", lambda session: repo)
    assets = [CATALOG["bitcoin"], CATALOG["ethereum"]]
    assert [a.slug for a in await ingestion.order_crypto_for_history(assets)] == ["ethereum", "bitcoin"]
    last_saved["ethereum"] = NOW + timedelta(minutes=15)
    assert [a.slug for a in await ingestion.order_crypto_for_history(assets)] == ["bitcoin", "ethereum"]


async def test_latest_ohlc_ingestion_reads_database_rows():
    from app.modules.global_markets.repository import MarketRepository

    class Rows:
        def keys(self):
            return ("asset", "timestamp")

        def __iter__(self):
            return iter([("bitcoin", NOW), ("ethereum", NOW - timedelta(minutes=15))])

    session = SimpleNamespace(execute=AsyncMock(return_value=Rows()))
    assert await MarketRepository(session).latest_ohlc_ingestion(["bitcoin", "ethereum"]) == {
        "bitcoin": NOW, "ethereum": NOW - timedelta(minutes=15)
    }


async def test_backfill_cannot_consume_priority_reservations():
    from app.modules.global_markets.ingestion import reserve_history

    async def reserve(channel, now, seconds):
        return channel in {"gold-history", "gold-history-slot-1", "gold-history-slot-2", "gold-rolling-slot-7", "gold-rolling-slot-8"}

    repo = SimpleNamespace(reserve=AsyncMock(side_effect=reserve))
    assert not await reserve_history(repo, NOW)
    assert await reserve_history(repo, NOW, priority=True)
    assert all(call.args[0] not in {"gold-rolling-slot-7", "gold-rolling-slot-8"}
               for call in repo.reserve.call_args_list[:8])


async def test_crypto_average_history_rejects_duplicate_dates():
    from app.modules.global_markets.providers import crypto_daily_averages

    async with client(lambda _: httpx.Response(200, json=[
        {"day": "2026-05-11", "avg_price": "101"},
        {"day": "2026-05-11", "avg_price": "102"},
    ])) as c:
        with pytest.raises(ValueError, match="duplicate"):
            await crypto_daily_averages(c, CATALOG["bitcoin"], DAY - timedelta(days=2), DAY - timedelta(days=1), "key")


async def test_average_batches_resume_missing_dates_without_overwriting_ohlc(monkeypatch):
    from contextlib import asynccontextmanager
    from app.modules.global_markets import ingestion

    yesterday = datetime.now(UTC).date() - timedelta(days=1)
    first = yesterday - timedelta(days=3)
    saved = {midnight(first)}
    calls = []

    class Repo:
        def __init__(self, session):
            pass

        async def reserve(self, channel, now, seconds):
            return True

        async def daily_periods(self, slug, start, end):
            return saved.copy()

        async def deferred_channels(self, prefix, now):
            return {prefix} if prefix.startswith("crypto-averages:") else set()

        async def register(self, assets):
            pass

        async def save(self, rows):
            saved.update(r.period_at for r in rows)

    @asynccontextmanager
    async def transaction():
        yield object()

    async def history(client, asset, start, end, key):
        calls.append((start, end))
        day = start if len(calls) == 1 else end
        return [SimpleNamespace(period_at=midnight(day))]

    monkeypatch.setattr(ingestion, "MarketRepository", Repo)
    monkeypatch.setattr(ingestion, "get_settings", lambda: Settings(_env_file=None, global_markets_gold_api_key="key"))
    monkeypatch.setattr(ingestion, "crypto_daily_averages", history)
    monkeypatch.setattr(ingestion, "reserve_history", AsyncMock(return_value=True))
    factory = SimpleNamespace(begin=transaction)
    await ingestion.backfill_crypto_averages(None, CATALOG["bitcoin"], session_factory=factory)
    await ingestion.backfill_crypto_averages(None, CATALOG["bitcoin"], session_factory=factory)
    assert calls == [(first + timedelta(days=1), yesterday), (first + timedelta(days=2), yesterday)]
    assert midnight(first) in saved
