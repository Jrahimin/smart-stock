from bisect import bisect_right
from collections import defaultdict
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal
from typing import Literal

from app.core.core_config import Settings
from app.models import GlobalPrice
from app.modules.global_markets.analytics import (
    completed,
    freshness,
    market_indicators,
    metal_closed,
    metal_weekend_friday,
    pct,
    point,
)
from app.modules.global_markets.catalog import (
    BAJUS_URL,
    BHORI_GRAMS,
    BROAD_DOLLAR,
    CATALOG,
    FX_URL,
    LOCAL,
    LOCAL_GOLD_PROVIDER,
    LOCAL_GOLD_QUALITY,
    LOCAL_GOLD_URL,
    PURITIES,
    SILVER_LOCAL,
    TROY_OUNCE_GRAMS,
    Asset,
    ingestion_assets,
    public_assets,
)
from app.modules.global_markets.providers import DHAKA, midnight
from app.modules.global_markets.repository import MarketRepository
from app.modules.global_markets.schemas import (
    PERIOD_DAYS,
    Currency,
    FridayGoldEstimate,
    GoldRate,
    History,
    IndexObservation,
    LocalSilverRate,
    Indicators,
    Overview,
    Period,
    Quote,
    SyncHealth,
)


LOCAL_GOLD_SLUGS = {asset.slug for asset in LOCAL}
LOCAL_FEED_SLUGS = LOCAL_GOLD_SLUGS | {asset.slug for asset in SILVER_LOCAL}
LOCAL_GOLD_MAX_AGE = timedelta(hours=24)


class UnknownMarket(ValueError):
    pass


class UnsupportedCurrency(ValueError):
    pass


def friday_gold_close(rows: list[GlobalPrice], friday: date, now: datetime) -> GlobalPrice | None:
    return max(
        (
            row
            for row in rows
            if row.provider == CATALOG["gold"].provider
            and row.source_at <= now
            and (
                (row.kind == "daily" and row.quality == "ohlc" and row.period_at.date() == friday)
                or (
                    row.kind == "quote"
                    and row.source_at.date() == friday
                    and row.source_at.hour >= 18
                )
            )
        ),
        key=lambda row: (row.kind == "daily", row.source_at),
        default=None,
    )


def gold_bdt_per_gram(gold_usd: Decimal, usd_bdt: Decimal, purity: str) -> Decimal:
    return gold_usd * usd_bdt / TROY_OUNCE_GRAMS * Decimal(purity[:-1]) / 24


class MarketService:
    def __init__(self, repository: MarketRepository, settings: Settings):
        self.repo = repository
        self.settings = settings
        self.assets = {a.slug: a for a in public_assets(settings)}

    def quote(self, asset: Asset, rows: list[GlobalPrice], now: datetime) -> Quote:
        kind = {"local": "event", "fx": "daily"}.get(asset.category, "quote")
        latest = max((r for r in rows if r.kind == kind), key=lambda r: r.source_at, default=None)
        local_reference = max(
            (r for r in rows if r.quality == LOCAL_GOLD_QUALITY),
            key=lambda r: r.period_at,
            default=None,
        ) if asset.slug in LOCAL_FEED_SLUGS else None
        if local_reference is not None:
            latest = local_reference
        friday_close = None
        closed = asset.category == "metal" and metal_closed(now)
        friday = metal_weekend_friday(now)
        reopening = datetime.combine(friday + timedelta(days=2), time(22), UTC)
        # A weekend sample can advance its timestamp before the session reopens.
        if asset.slug == "gold" and (closed or latest is None or latest.source_at < reopening):
            friday_close = friday_gold_close(rows, friday, now)
            if friday_close is not None:
                latest = friday_close
        stamp = latest.source_at if latest else None
        if local_reference is not None:
            stamp = local_reference.period_at
        if friday_close is not None and friday_close.kind == "daily":
            stamp = friday_close.period_at
        status = freshness(asset, stamp, now, self.settings.global_markets_quote_minutes)
        if friday_close is not None:
            status = "closed" if closed else "awaiting_quote"
        elif asset.slug == "gold" and stamp and metal_closed(stamp):
            # Weekend quotes can keep moving their timestamp before the session reopens.
            status = "stale"
        source = (
            LOCAL_GOLD_URL
            if asset.slug in LOCAL_FEED_SLUGS
            else BAJUS_URL
            if asset.category == "local"
            else FX_URL
            if asset.category == "fx"
            else "https://gold-api.com/"
        )
        q = Quote(
            slug=asset.slug,
            symbol=asset.symbol,
            category=asset.category,
            currency=asset.currency,
            unit=asset.unit,
            provider=latest.provider if local_reference is not None else asset.provider,
            price=latest.price if latest else None,
            as_of=stamp,
            source_generated_at=local_reference.source_at if local_reference is not None else None,
            quality=latest.quality if latest else None,
            source_url=latest.source_url if latest else source,
            vat=latest.vat if latest else None,
            freshness=status,
        )
        if stamp and q.freshness == "closed":
            q.valid_until = datetime.combine(stamp.date() + timedelta(days=2), time(22), UTC)
        elif stamp and asset.category != "local" and status != "awaiting_quote":
            lifetime = (
                timedelta(days=5)
                if asset.category == "fx"
                else timedelta(minutes=3 * self.settings.global_markets_quote_minutes)
            )
            q.valid_until = stamp + lifetime
        if latest and asset.category == "local":
            prior = max(
                (
                    r for r in rows
                    if (r.kind == "event" or r.quality == LOCAL_GOLD_QUALITY)
                    and r.period_at < latest.period_at
                    and r.price != latest.price
                ),
                key=lambda r: r.period_at,
                default=None,
            )
            if prior:
                q.change_per_gram = latest.price - prior.price
        if asset.category != "local":
            points = completed(rows, asset, now)
            q.sparkline = [p.value for p in points[-7:]]
            bars = [r for r in rows if r.quality == "ohlc" and r.period_at.date() < now.date()]
            if bars:
                last_bar = max(bars, key=lambda r: r.period_at)
                q.last_close = last_bar.price
                q.close_date = last_bar.period_at.date()
            if latest is None or status == "awaiting_quote":
                return q
            # A change in the source's valuation time or method can look like a price move.
            native = completed([r for r in rows if r.provider == latest.provider], asset, now)
            previous = next((p for p in reversed(native) if p.date < stamp.date()
                             and (asset.category != "crypto" or p.quality == "ohlc")), None)
            if previous and (stamp.date() - previous.date).days <= (
                1 if asset.category == "crypto" else 5
            ):
                q.change_from_date = previous.date
                q.change_pct = pct(float(latest.price), previous.value)
        return q

    async def _apply_local_checks(self, quotes: dict[str, Quote], now: datetime) -> None:
        if not self.settings.global_markets_bajus_public:
            return
        # A stored notice supplies an effective date; its board verification can expire.
        for quote in quotes.values():
            if quote.category == "local" and quote.price is not None:
                quote.freshness = "stale"
        for a in await self.repo.assets([s for s in quotes if s.startswith("bajus-")]):
            q = quotes[a.slug]
            if q.quality == LOCAL_GOLD_QUALITY:
                q.checked_at = a.last_success_at
                if q.checked_at:
                    q.valid_until = q.checked_at + LOCAL_GOLD_MAX_AGE
                    if now < q.valid_until:
                        q.freshness = "fresh"
                continue
            if a.slug in LOCAL_GOLD_SLUGS:
                # Preserve the last historical rate while the new feed starts up.
                continue
            q.notice_pending = a.notice_pending
            q.detected_notice_url = a.detected_notice_url
            q.detected_notice_at = a.detected_notice_at
            q.verified_at = a.last_success_at
            q.valid_until = (
                a.last_success_at + timedelta(hours=24) if a.last_success_at else None
            )
            if q.price is not None and self.current_notice(a, now):
                q.freshness = "notice"

    async def local_rate(
        self, metal: Literal["gold", "silver"], purity: str, now: datetime
    ) -> Quote | None:
        """One saved Bangladesh rate with the same freshness rules as the overview."""
        slug = ("bajus-silver-" if metal == "silver" else "bajus-") + purity
        asset = self.assets.get(slug)
        if asset is None:
            return None
        quotes = {slug: self.quote(asset, await self.repo.recent([slug], now), now)}
        await self._apply_local_checks(quotes, now)
        return quotes[slug]

    async def overview(self, now: datetime) -> Overview:
        rows = defaultdict(list)
        for row in await self.repo.recent(list(self.assets), now):
            rows[row.asset].append(row)
        quotes = {s: self.quote(a, rows[s], now) for s, a in self.assets.items()}
        await self._apply_local_checks(quotes, now)
        gold, fx = quotes.get("gold"), quotes.get("usd-bdt")
        usable = (
            gold
            and fx
            and gold.price
            and fx.price
            and gold.freshness in {"fresh", "closed", "awaiting_quote"}
            and fx.freshness == "fresh"
            and abs(gold.as_of - fx.as_of) <= timedelta(days=5)
        )
        friday = metal_weekend_friday(now)
        friday_gold = friday_gold_close(rows["gold"], friday, now)
        friday_cutoff = datetime.combine(friday, time(22), UTC)
        friday_fx = max(
            (
                row
                for row in rows["usd-bdt"]
                if row.kind == "daily"
                and timedelta(0) <= friday_cutoff - row.source_at < timedelta(days=5)
            ),
            key=lambda row: row.source_at,
            default=None,
        )
        rates = []
        for p in PURITIES:
            official = quotes.get(f"bajus-{p}")
            local = official.price if official else None
            equivalent = None
            if usable and p != "traditional":
                equivalent = gold_bdt_per_gram(gold.price, fx.price, p)
            friday_estimate = None
            if friday_gold and friday_fx and p != "traditional":
                friday_estimate = FridayGoldEstimate(
                    per_bhori=gold_bdt_per_gram(friday_gold.price, friday_fx.price, p)
                    * BHORI_GRAMS,
                    gold_date=friday,
                    fx_date=friday_fx.source_at.date(),
                )
            rates.append(
                GoldRate(
                    purity=p,
                    per_gram=local,
                    per_bhori=local * BHORI_GRAMS if local else None,
                    spot_per_gram=equivalent,
                    spot_per_bhori=equivalent * BHORI_GRAMS if equivalent else None,
                    difference_per_gram=local - equivalent
                    if local and equivalent and official.freshness == "fresh"
                    else None,
                    official=official,
                    friday_estimate=friday_estimate,
                )
            )
        return Overview(
            assets=[q for q in quotes.values() if q.category != "local"],
            gold_rates=rates,
            silver_rates=[
                LocalSilverRate(
                    purity=p,
                    official=q,
                    per_gram=q.price,
                    per_bhori=q.price * BHORI_GRAMS if q.price is not None else None,
                )
                for p in PURITIES
                if (q := quotes.get("bajus-silver-" + p)) is not None
            ],
            jewellery_presets=list(
                {
                    preset.kind: preset
                    for preset in sorted(
                        self.settings.global_markets_jewellery_presets, key=lambda item: item.as_of
                    )
                    if self.settings.global_markets_bajus_public
                    and preset.as_of <= now.astimezone(DHAKA).date()
                }.values()
            ),
            bhori_grams=BHORI_GRAMS,
            bajus_public=self.settings.global_markets_bajus_public,
            generated_at=now,
        )

    async def broad_dollar_comparison(self, now: datetime) -> list[IndexObservation]:
        start = await self.repo.first_observation(BROAD_DOLLAR.slug)
        if not start:
            return []
        records = await self.repo.records(BROAD_DOLLAR.slug, start, now)
        return [IndexObservation(date=r.period_at.date(), value=r.price) for r in records]

    async def dsex_comparison(self, now: datetime):
        today = now.astimezone(DHAKA).date()
        return await self.repo.dsex_observations(today - timedelta(days=364), today)

    async def history(
        self, slug: str, period: Period, currency: Currency | None, now: datetime
    ) -> History:
        asset = self.assets.get(slug)
        if asset is None:
            raise UnknownMarket("Market unavailable")
        display = currency or asset.currency
        if asset.currency == "BDT" and display != "BDT":
            raise UnsupportedCurrency("This series is published in BDT")
        local = asset.category == "local"
        today = now.astimezone(DHAKA if local else UTC).date()
        if period == "all":
            earliest = await self.repo.first_observation(slug)
            start = earliest.astimezone(DHAKA if local else UTC).date() if earliest else today
        elif period == "ytd":
            start = today.replace(month=1, day=1)
        else:
            start = today - timedelta(days=PERIOD_DAYS[period] - 1)
        start_at = datetime.combine(start, time.min, DHAKA) if local else midnight(start)
        if local:
            events = await self.repo.records(slug, start_at, now)
            official_dates = {r.source_at.astimezone(DHAKA).date() for r in events if r.kind == "event"}
            events = [r for r in events if r.kind == "event" or r.quality == LOCAL_GOLD_QUALITY or (
                r.kind == "daily" and r.quality == "reference"
                and r.source_at.astimezone(DHAKA).date() not in official_dates
            )]
            prior = await self.repo.prior_event(slug, start_at)
            if prior and not events:
                states = await self.repo.assets([slug])
                checked = states[0].last_success_at if states else None
                if not checked or checked < start_at:
                    prior = None
            return History(
                asset=slug,
                currency=display,
                period=period,
                start_date=start,
                points=[point(r, local_history=True) for r in events],
                carry_in=point(prior, local_history=True) if prior else None,
                indicators=Indicators(),
            )
        since = midnight(min(today - timedelta(days=420), start))
        points = completed(await self.repo.records(slug, since, now), asset, now)
        missing = 0
        if display != asset.currency:
            if "usd-bdt" not in self.assets:
                raise UnsupportedCurrency("FX series unavailable")
            rates = completed(
                await self.repo.records("usd-bdt", since - timedelta(days=4), now), CATALOG["usd-bdt"], now
            )
            fx = {p.date: p.value for p in rates}
            fx_days = sorted(fx)
            converted = []
            for p in points:
                fx_day = p.date
                if fx_day not in fx and asset.category == "crypto":
                    index = bisect_right(fx_days, p.date) - 1
                    if index >= 0 and (p.date - fx_days[index]).days <= 4:
                        fx_day = fx_days[index]
                if fx_day not in fx:
                    missing += int(p.date >= start)
                    continue
                # One daily FX reference supports a converted close, not intraday extremes.
                converted.append(p.model_copy(update={
                    "value": p.value * fx[fx_day], "open": None, "high": None,
                    "low": None, "volume": None, "fx_date": fx_day,
                }))
            points = converted
        signals = market_indicators(points, start, asset.category == "crypto")
        return History(
            asset=slug,
            currency=display,
            period=period,
            indicators=signals,
            points=[p for p in points if p.date >= start],
            fx_missing=missing,
        )

    @staticmethod
    def current_notice(asset, now: datetime) -> bool:
        return bool(
            asset
            and not asset.notice_pending
            and not asset.last_error
            and asset.last_success_at
            and now - asset.last_success_at <= timedelta(hours=24)
        )

    async def health(self, now: datetime) -> list[SyncHealth]:
        monitored = ingestion_assets(self.settings)
        coverage = {a.slug: (a, *stats) for a, *stats in await self.repo.health([a.slug for a in monitored])}
        result = []
        for spec in monitored:
            slug = spec.slug
            a, count, first, last, daily, samples, events, bar, last_spot = coverage.get(
                slug, (None, 0, None, None, 0, 0, 0, None, None)
            )
            state = freshness(
                spec,
                last_spot if spec.category in {"metal", "crypto"} else last,
                now,
                self.settings.global_markets_quote_minutes,
            )
            if state == "notice":
                if slug in LOCAL_GOLD_SLUGS or samples:
                    state = (
                        "fresh" if samples and a and a.last_success_at
                        and now - a.last_success_at < LOCAL_GOLD_MAX_AGE else "stale"
                    )
                elif not self.current_notice(a, now):
                    state = "stale"
            result.append(
                SyncHealth(
                    asset=slug,
                    provider=LOCAL_GOLD_PROVIDER if slug in LOCAL_FEED_SLUGS else spec.provider,
                    observations=count or 0,
                    daily=daily or 0,
                    samples=samples or 0,
                    events=events or 0,
                    last_bar=bar,
                    first_source_at=first,
                    last_source_at=last,
                    last_error=a.last_error if a else None,
                    last_attempt_at=a.last_attempt_at if a else None,
                    retry_at=a.retry_at if a else None,
                    last_success_at=a.last_success_at if a else None,
                    freshness=state,
                )
            )
        return result
