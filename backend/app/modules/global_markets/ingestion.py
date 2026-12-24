import asyncio
import logging
from datetime import UTC, date, datetime, timedelta
from decimal import DecimalException
from typing import Literal
from urllib.parse import unquote

import httpx

from app.core.core_config import get_settings
from app.core.database_session import AsyncSessionLocal
from app.modules.global_markets.catalog import (
    BROAD_DOLLAR,
    CATALOG,
    LOCAL,
    LOCAL_GOLD_QUALITY,
    SILVER_LOCAL,
    Asset,
    ingestion_assets,
)
from app.modules.global_markets.providers import (
    BajusNotice,
    ProviderError,
    broad_dollar_history,
    crypto_daily_averages,
    daily_bar,
    fx_history,
    local_metal_rates,
    metal_reference_history,
    midnight,
    published_notice,
    spot,
)
from app.modules.global_markets.repository import MarketRepository

logger = logging.getLogger(__name__)
FAILURES = (ProviderError, ValueError, TypeError, KeyError, DecimalException, OverflowError)


async def reserve_history(repo: MarketRepository, now: datetime, *, priority: bool = False) -> bool:
    if not await repo.reserve("gold-history", now, 1):
        return False
    short_slots = (2, 1) if priority else (1,)
    for i in short_slots:
        if await repo.reserve(f"gold-history-slot-{i}", now, 900):
            break
    else:
        return False
    slots = [7, 8, 1, 2, 3, 4, 5, 6] if priority else range(1, 7)
    for i in slots:
        if await repo.reserve(f"gold-rolling-slot-{i}", now, 3600):
            return True
    return False


async def sync_local_metal(
    client: httpx.AsyncClient, metal: Literal["gold", "silver"], *,
    session_factory=AsyncSessionLocal, now: datetime | None = None,
) -> str:
    if not get_settings().global_markets_bajus_public:
        return "disabled"
    now = now or datetime.now(UTC)
    assets = LOCAL if metal == "gold" else SILVER_LOCAL
    slugs = [a.slug for a in assets]
    channel = f"local-{metal}-latest"
    retry = now + timedelta(hours=1)
    async with session_factory.begin() as session:
        repo = MarketRepository(session)
        if not await repo.reserve(channel, now, 3600):
            return "not due"
        await repo.register(list(assets))
    try:
        rows = await local_metal_rates(client, now, metal)
        async with session_factory.begin() as session:
            repo = MarketRepository(session)
            await repo.lock_assets(slugs)
            recorded = await repo.recent(slugs, now)
            latest = {
                r.asset: r
                for r in sorted(recorded, key=lambda r: r.period_at)
                if r.quality == LOCAL_GOLD_QUALITY
            }
            if latest and rows[0].source_at < max(r.source_at for r in latest.values()):
                raise ProviderError(f"Older Bangladesh {metal} feed build")
            changed = [r for r in rows if r.asset not in latest or r.price != latest[r.asset].price]
            await repo.save(changed)
            for slug in slugs:
                await repo.finish(slug, now, retry=retry, attempted=True)
        return f"stored {len(changed)}"
    except FAILURES as exc:
        reason = str(exc) if isinstance(exc, ProviderError) else f"Invalid Bangladesh {metal} feed"
        async with session_factory.begin() as session:
            repo = MarketRepository(session)
            if isinstance(exc, ProviderError) and exc.retry_seconds > 3600:
                retry = now + timedelta(seconds=exc.retry_seconds)
                await repo.postpone(channel, retry)
            for slug in slugs:
                await repo.finish(slug, now, error=reason, retry=retry, attempted=True)
        logger.warning("Bangladesh %s feed: %s", metal, reason)
        return reason


async def sync_quotes(
    client: httpx.AsyncClient, *, session_factory=AsyncSessionLocal
) -> dict[str, str]:
    settings = get_settings()
    assets = [a for a in ingestion_assets(settings) if a.category != "local"]
    async with session_factory.begin() as session:
        await MarketRepository(session).register(assets)
    results = {}
    for asset in assets:
        now = datetime.now(UTC)
        interval = (
            timedelta(hours=12)
            if asset.category == "fx"
            else timedelta(minutes=settings.global_markets_quote_minutes)
        )
        async with session_factory.begin() as session:
            repo = MarketRepository(session)
            if not await repo.claim(asset.slug, now, interval):
                continue
            fx_days = 8
            if asset.category == "fx" and not await repo.has_prices(asset.slug):
                fx_days = 400
            channel = "frankfurter" if asset.category == "fx" else "gold-spot"
            if not await repo.reserve(channel, now, 1):
                await repo.finish(
                    asset.slug, now, error="Provider cooldown", retry=now + timedelta(minutes=1)
                )
                continue
        try:
            if asset.category == "fx":
                rows = await fx_history(client, now.date() - timedelta(days=fx_days), now.date())
            else:
                rows = await spot(client, asset, now)
            if not rows:
                raise ProviderError("No published observations")
            async with session_factory.begin() as session:
                repo = MarketRepository(session)
                await repo.save(rows)
                await repo.finish(asset.slug, now)
            results[asset.slug] = f"stored {len(rows)}"
        except FAILURES as exc:
            reason = str(exc) if isinstance(exc, ProviderError) else "Invalid provider payload"
            delay = exc.retry_seconds if isinstance(exc, ProviderError) else 1800
            async with session_factory.begin() as session:
                repo = MarketRepository(session)
                until = now + timedelta(seconds=delay)
                await repo.finish(asset.slug, now, error=reason, retry=until)
                if reason == "HTTP 429":
                    await repo.postpone(channel, until)
            results[asset.slug] = reason
            logger.warning("Global market sync %s: %s", asset.slug, reason)
        # The provider asks clients to avoid multiple requests in the same second.
        if asset.category != "fx":
            await asyncio.sleep(1.05)
    return results


async def backfill(
    client: httpx.AsyncClient,
    asset: Asset,
    start: date,
    end: date,
    *,
    session_factory=AsyncSessionLocal,
    month_ends_only: bool = False,
    priority: bool = False,
) -> str:
    now = datetime.now(UTC)
    if not start <= end < now.date() or (end - start).days > 400:
        raise ValueError("Use a completed date range of up to 401 days")
    if asset not in ingestion_assets(get_settings()) or asset.category == "local":
        raise ValueError("Asset is disabled or requires official notices")
    if asset.category == "fx":
        async with session_factory.begin() as session:
            if not await MarketRepository(session).reserve("frankfurter", now, 1):
                return "quota window reserved"
        try:
            rows = await fx_history(client, start, end)
        except ProviderError as exc:
            if str(exc) == "HTTP 429":
                async with session_factory.begin() as session:
                    await MarketRepository(session).postpone(
                        "frankfurter", now + timedelta(seconds=exc.retry_seconds)
                    )
            raise
    else:
        key = get_settings().global_markets_gold_api_key
        if not key:
            raise ValueError("GLOBAL_MARKETS_GOLD_API_KEY is required for provider OHLC")
        async with session_factory.begin() as session:
            repo = MarketRepository(session)
            existing = await repo.ohlc_periods(asset.slug, midnight(start), midnight(end))
            days = [end - timedelta(days=i) for i in range((end - start).days + 1)]
            if month_ends_only:
                days = [d for d in days if (d + timedelta(days=1)).day == 1]
            missing = [
                d
                for d in days
                if midnight(d) not in existing and (asset.category == "crypto" or d.weekday() < 5)
            ]
            if not missing:
                return "complete"
            prefix = "bar:" + asset.slug + ":"
            deferred = await repo.deferred_channels(prefix, now)
            day = next((d for d in missing if prefix + d.isoformat() not in deferred), None)
            if day is None:
                return "unavailable dates deferred"
            if not await reserve_history(repo, now, priority=priority):
                return "quota window reserved"
        try:
            rows = [await daily_bar(client, asset, day, key)]
        except FAILURES as exc:
            async with session_factory.begin() as session:
                repo = MarketRepository(session)
                if isinstance(exc, ProviderError) and str(exc) in {
                    "HTTP 429",
                    "Provider HTTP 401",
                    "Provider HTTP 403",
                }:
                    seconds = exc.retry_seconds if str(exc) == "HTTP 429" else 3600
                    await repo.postpone("gold-history", now + timedelta(seconds=seconds))
                else:
                    delay = (
                        timedelta(seconds=exc.retry_seconds)
                        if isinstance(exc, ProviderError)
                        else timedelta(hours=24)
                    )
                    if isinstance(exc, ProviderError) and str(exc) == "Provider HTTP 404":
                        delay = timedelta(hours=24)
                    await repo.postpone(prefix + day.isoformat(), now + delay)
            raise
    async with session_factory.begin() as session:
        repo = MarketRepository(session)
        await repo.register([asset])
        await repo.save(rows)
    return f"stored {len(rows)}" + (
        f" through {max(r.period_at for r in rows).date()}" if rows else ""
    )


async def backfill_metal_reference(
    client: httpx.AsyncClient,
    asset: Asset,
    start: date,
    end: date,
    *,
    session_factory=AsyncSessionLocal,
) -> str:
    if asset.slug not in {"gold", "silver"} or asset not in ingestion_assets(get_settings()):
        raise ValueError("Reference backfill supports enabled gold and silver only")
    if not start <= end < datetime.now(UTC).date() or (end - start).days > 400:
        raise ValueError("Use a completed date range of up to 401 days")
    rows = await metal_reference_history(client, asset, start, end)
    if not rows:
        return "no reference observations"
    async with session_factory.begin() as session:
        repo = MarketRepository(session)
        await repo.register([asset])
        await repo.save(rows)
    latest = max(r.period_at for r in rows).date()
    return f"processed {len(rows)} reference observations through {latest}"


async def backfill_crypto_averages(client: httpx.AsyncClient, asset: Asset, *, session_factory=AsyncSessionLocal) -> str:
    now = datetime.now(UTC)
    end = now.date() - timedelta(days=1)
    start = date(2009, 1, 1) if asset.slug == "bitcoin" else date(2015, 1, 1)
    key = get_settings().global_markets_gold_api_key
    if asset.category != "crypto" or asset not in ingestion_assets(get_settings()) or not key:
        raise ValueError("Crypto history is disabled or missing an API key")
    marker = "crypto-batches:" + asset.slug
    prefix = "avg-missing:" + asset.slug + ":"
    async with session_factory.begin() as session:
        repo = MarketRepository(session)
        if not await repo.reserve(marker, now, 900):
            return "complete or already running"
        existing = await repo.daily_periods(asset.slug, midnight(start), midnight(end))
        # Only a completed legacy bulk import establishes the earliest known date.
        legacy_complete = await repo.deferred_channels("crypto-averages:" + asset.slug, now)
        if existing and legacy_complete:
            start = min(existing).date()
        unavailable = await repo.deferred_channels(prefix, now)
        missing = [start + timedelta(days=i) for i in range((end - start).days + 1)
                   if midnight(start + timedelta(days=i)) not in existing
                   and prefix + (start + timedelta(days=i)).isoformat() not in unavailable]
        if not missing:
            return "complete"
        first = missing[0]
        split_marker = "avg-split:" + asset.slug + ":" + first.isoformat()
        split = await repo.deferred_channels(split_marker, now)
        batch_end = first
        if not split:
            for day in missing[1:]:
                if day != batch_end + timedelta(days=1) or (day - first).days >= 90:
                    break
                batch_end = day
        if not await reserve_history(repo, now):
            return "quota window reserved"
    try:
        try:
            rows = await crypto_daily_averages(client, asset, first, batch_end, key)
        except ProviderError as exc:
            if str(exc) != "Provider HTTP 404":
                raise
            rows = []
        async with session_factory.begin() as session:
            repo = MarketRepository(session)
            await repo.register([asset])
            for i in range(0, len(rows), 300):
                await repo.save(rows[i:i + 300])
            if not rows:
                if first != batch_end:
                    await repo.postpone(split_marker, now + timedelta(days=36500))
                else:
                    retry = "avg-retry:" + asset.slug + ":" + first.isoformat()
                    if not await repo.reserve(retry, now, 36500 * 86400):
                        await repo.postpone(prefix + first.isoformat(), now + timedelta(days=36500))
                        logger.warning("Global market average %s unavailable for %s after two empty responses", asset.slug, first)
        return f"processed {len(rows)} averages for {first} through {batch_end}"
    except FAILURES as exc:
        if isinstance(exc, ProviderError) and str(exc) in {"HTTP 429", "Provider HTTP 401", "Provider HTTP 403"}:
            delay = exc.retry_seconds if str(exc) == "HTTP 429" else 3600
            async with session_factory.begin() as session:
                await MarketRepository(session).postpone("gold-history", now + timedelta(seconds=delay))
        raise


async def import_notice(notice: BajusNotice, *, session_factory=AsyncSessionLocal) -> int:
    rows = notice.observations(datetime.now(UTC))
    async with session_factory.begin() as session:
        repo = MarketRepository(session)
        await repo.register([CATALOG[r.asset] for r in rows])
        await repo.lock_assets([r.asset for r in rows])
        existing = await repo.recent([r.asset for r in rows], datetime.now(UTC))
        latest = {
            r.asset: r
            for r in sorted(existing, key=lambda r: r.source_at)
            if r.quality != LOCAL_GOLD_QUALITY
        }
        changed = any(
            r.asset not in latest
            or r.source_at > latest[r.asset].source_at
            or (
                r.source_at == latest[r.asset].source_at
                and (r.price, r.source_url, r.vat)
                != (latest[r.asset].price, latest[r.asset].source_url, latest[r.asset].vat)
            )
            for r in rows
        )
        await repo.save(rows)
        if changed and notice.metal == "silver":
            for r in rows:
                await repo.finish(
                    r.asset,
                    datetime.now(UTC),
                    error="Awaiting board check",
                    retry=datetime.now(UTC),
                )
    return len(rows)


async def verify_bajus(client: httpx.AsyncClient, *, session_factory=AsyncSessionLocal) -> str:
    if not get_settings().global_markets_bajus_public:
        return "disabled"
    instruments = (*LOCAL, *SILVER_LOCAL)
    now = datetime.now(UTC)
    async with session_factory.begin() as session:
        repo = MarketRepository(session)
        await repo.register(list(instruments))
        if not await repo.claim(LOCAL[0].slug, now, timedelta(hours=6)):
            return "not due"
        for a in instruments[1:]:
            await repo.claim(a.slug, now, timedelta(hours=6))
    reason = None
    retry = now + timedelta(hours=6)
    try:
        url, rates = await published_notice(client)
    except FAILURES as exc:
        reason = str(exc) if isinstance(exc, ProviderError) else "BAJUS board could not be verified"
        if isinstance(exc, ProviderError):
            retry = max(retry, now + timedelta(seconds=exc.retry_seconds))
    async with session_factory.begin() as session:
        repo = MarketRepository(session)
        slugs = [a.slug for a in instruments]
        await repo.lock_assets(slugs)
        if reason is None:
            records = await repo.recent(slugs, now)
            latest = {r.asset: r for r in sorted(records, key=lambda r: r.source_at)}
            states = {a.slug: a for a in await repo.assets(slugs)}
            pending = False
            for group in (LOCAL, SILVER_LOCAL):
                if group == SILVER_LOCAL and not any(
                    a.slug in latest or a.slug.removeprefix("bajus-") in rates for a in group
                ):
                    continue
                mismatch = any(
                    a.slug not in latest
                    or unquote(latest[a.slug].source_url) != url
                    or latest[a.slug].price != rates.get(a.slug.removeprefix("bajus-"))
                    for a in group
                )
                for a in group:
                    state = states.get(a.slug)
                    observed = rates.get(a.slug.removeprefix("bajus-"))
                    if state is not None:
                        if state.detected_notice_url != url or state.detected_rate != observed:
                            state.detected_notice_at = now
                        state.detected_notice_url = url
                        state.detected_rate = observed
                        state.notice_pending = mismatch
                    await repo.finish(
                        a.slug,
                        now,
                        error="Published BAJUS notice needs review" if mismatch else None,
                        retry=retry,
                    )
                pending |= mismatch
            reason = "Published BAJUS notice needs review" if pending else None
        else:
            for a in instruments:
                await repo.finish(a.slug, now, error=reason, retry=retry)
    if reason:
        logger.warning("BAJUS verification: %s", reason)
    return reason or "verified"


async def sync_broad_dollar(
    client: httpx.AsyncClient, *, session_factory=AsyncSessionLocal
) -> None:
    now = datetime.now(UTC)
    slug = BROAD_DOLLAR.slug
    async with session_factory.begin() as session:
        repo = MarketRepository(session)
        await repo.register([BROAD_DOLLAR])
        if not await repo.claim(slug, now, timedelta(days=1)):
            return
    try:
        rows = await broad_dollar_history(client, now.date() - timedelta(days=420), now.date())
        async with session_factory.begin() as session:
            repo = MarketRepository(session)
            await repo.save(rows)
            await repo.finish(slug, now)
    except FAILURES as exc:
        reason = str(exc) if isinstance(exc, ProviderError) else "Invalid broad dollar series"
        delay = max(3600, exc.retry_seconds) if isinstance(exc, ProviderError) else 3600
        async with session_factory.begin() as session:
            await MarketRepository(session).finish(
                slug, now, error=reason, retry=now + timedelta(seconds=delay)
            )
        logger.warning("Broad dollar history: %s", reason)


async def scheduled_sync():
    settings = get_settings()
    async with httpx.AsyncClient(timeout=10) as client:
        result = await sync_quotes(client)
        for metal in ("gold", "silver"):
            local = await sync_local_metal(client, metal)
            if local not in {"disabled", "not due"}:
                logger.info("Bangladesh %s feed: %s", metal, local)
        await sync_broad_dollar(client)
        if result:
            logger.info("Global market quotes: %s", result)
        now = datetime.now(UTC)
        yesterday = now.date() - timedelta(days=1)
        for asset in ingestion_assets(settings):
            if asset.slug not in {"gold", "silver"}:
                continue
            channel = f"metal-reference:{asset.slug}"
            async with AsyncSessionLocal.begin() as session:
                due = await MarketRepository(session).reserve(channel, now, 12 * 3600)
            if due:
                try:
                    status = await backfill_metal_reference(
                        client, asset, yesterday - timedelta(days=7), yesterday
                    )
                    logger.info("Global market reference %s: %s", asset.slug, status)
                except FAILURES as exc:
                    if isinstance(exc, ProviderError) and str(exc) == "HTTP 429":
                        async with AsyncSessionLocal.begin() as session:
                            await MarketRepository(session).postpone(
                                channel, now + timedelta(seconds=exc.retry_seconds)
                            )
                    logger.warning(
                        "Global market reference %s: %s",
                        asset.slug,
                        exc if isinstance(exc, ProviderError) else "invalid provider data",
                    )


async def order_crypto_for_history(assets: list[Asset]) -> list[Asset]:
    if len(assets) < 2:
        return assets
    async with AsyncSessionLocal.begin() as session:
        last_saved = await MarketRepository(session).latest_ohlc_ingestion([a.slug for a in assets])
    return sorted(assets, key=lambda asset: last_saved.get(asset.slug, datetime.min.replace(tzinfo=UTC)))


async def scheduled_history():
    settings = get_settings()
    if not settings.global_markets_gold_api_key:
        return
    now = datetime.now(UTC)
    yesterday = now.date() - timedelta(days=1)
    enabled = ingestion_assets(settings)
    metals = [a for a in enabled if a.category == "metal"]
    crypto = [a for a in enabled if a.category == "crypto"]
    # Give existing metal synchronization first claim on each quota window.
    # Prioritize the coin that has waited longest for a saved candle. The
    # timestamps are persisted, so process restarts do not reset fairness.
    crypto = await order_crypto_for_history(crypto)
    windows = [(metals, 0), (metals, 6), (crypto, 0), (crypto, 30), (crypto, 90)]
    async with httpx.AsyncClient(timeout=45) as client:
        for assets, days in windows:
            for asset in assets:
                try:
                    status = await backfill(
                        client, asset, yesterday - timedelta(days=days), yesterday,
                        priority=days == 0,
                    )
                except FAILURES as exc:
                    logger.warning(
                        "Global market OHLC %s: %s",
                        asset.slug,
                        str(exc) if isinstance(exc, ProviderError) else "invalid provider data",
                    )
                    if isinstance(exc, ProviderError) and str(exc) in {
                        "HTTP 429",
                        "Provider HTTP 401",
                        "Provider HTTP 403",
                    }:
                        return
                    await asyncio.sleep(1.05)
                    continue
                if status == "quota window reserved":
                    return
                if status.startswith("stored "):
                    logger.info("Global market OHLC %s: %s", asset.slug, status)
                    await asyncio.sleep(1.05)
            if assets is crypto and days == 90:
                for asset in crypto:
                    try:
                        status = await backfill_crypto_averages(client, asset)
                        logger.info("Global market crypto averages %s: %s", asset.slug, status)
                        if status == "quota window reserved":
                            return
                    except FAILURES as exc:
                        logger.warning("Global market crypto averages %s: %s", asset.slug, exc)
                        if isinstance(exc, ProviderError) and str(exc) in {"HTTP 429", "Provider HTTP 401", "Provider HTTP 403"}:
                            return
                    await asyncio.sleep(1.05)
        for month_ends in (True, False):
            for asset in crypto:
                async with AsyncSessionLocal.begin() as session:
                    first = await MarketRepository(session).first_observation(asset.slug)
                if first is None:
                    continue
                earliest = first.date()
                end = yesterday - timedelta(days=91)
                while end >= earliest:
                    start = max(earliest, end - timedelta(days=400))
                    try:
                        status = await backfill(client, asset, start, end, month_ends_only=month_ends)
                    except FAILURES as exc:
                        logger.warning("Global market crypto enrichment %s: %s", asset.slug, exc)
                        if isinstance(exc, ProviderError) and str(exc) in {"HTTP 429", "Provider HTTP 401", "Provider HTTP 403"}:
                            return
                        break
                    if status == "quota window reserved":
                        return
                    if status.startswith("stored "):
                        logger.info("Global market OHLC %s: %s", asset.slug, status)
                        await asyncio.sleep(1.05)
                        return
                    end = start - timedelta(days=1)
