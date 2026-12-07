from datetime import UTC, date, datetime, timedelta
from math import log, sqrt
from statistics import stdev

from app.core.technical_math import calculate_rsi, calculate_sma
from app.models import GlobalPrice
from app.modules.global_markets.catalog import Asset
from app.modules.global_markets.providers import DHAKA
from app.modules.global_markets.schemas import Freshness, Indicators, Point


def pct(value: float, base: float) -> float:
    return round((value / base - 1) * 100, 4)


def metal_closed(now: datetime) -> bool:
    now = now.astimezone(UTC)
    return (
        now.weekday() == 5
        or (now.weekday() == 4 and now.hour >= 22)
        or (now.weekday() == 6 and now.hour < 22)
    )


def freshness(asset: Asset, stamp: datetime | None, now: datetime, quote_minutes: int) -> Freshness:
    if stamp is None:
        return "unavailable"
    if asset.category == "local":
        return "notice"
    age = now - stamp
    if asset.category == "fx":
        return "fresh" if age < timedelta(days=5) else "stale"
    if asset.category == "metal" and metal_closed(now):
        friday = metal_weekend_friday(now)
        return "closed" if stamp.date() == friday and stamp.hour >= 18 else "stale"
    return "fresh" if age < timedelta(minutes=quote_minutes * 3) else "stale"


def metal_weekend_friday(now: datetime) -> date:
    now = now.astimezone(UTC)
    days_since_friday = (now.weekday() - 4) % 7
    if days_since_friday == 0 and now.hour < 22:
        days_since_friday = 7
    return now.date() - timedelta(days=days_since_friday)


def point(row: GlobalPrice, *, local_history: bool = False) -> Point:
    local = row.kind == "event" or local_history
    stamp = row.period_at if row.kind == "quote" and local_history else row.source_at
    when = stamp.astimezone(DHAKA if local else UTC)
    return Point(
        date=when.date(),
        time=when if local else row.period_at,
        value=float(row.price),
        notice_url=row.source_url if row.kind == "event" else None,
        quality=row.quality,
        open=row.open,
        high=row.high,
        low=row.low,
        volume=row.volume,
    )


def completed(rows: list[GlobalPrice], asset: Asset, now: datetime) -> list[Point]:
    """Prefer provider bars. Accept late samples only after the UTC day has finished."""
    by_day = {}
    for row in rows:
        day = row.period_at.date()
        if day >= now.date() or row.kind == "event":
            continue
        if row.kind == "quote":
            if asset.category == "crypto" or row.source_at.hour < 20 or (asset.category == "metal" and day.weekday() >= 5):
                continue
            if day in by_day and by_day[day].kind == "daily":
                continue
        by_day[day] = row
    return [point(by_day[d]) for d in sorted(by_day)]


def market_indicators(points: list[Point], start: date, crypto: bool) -> Indicators:
    visible = [p for p in points if p.date >= start]
    if not visible:
        return Indicators()
    last = visible[-1]
    lows = [p.low if p.low is not None else p.value for p in visible]
    highs = [p.high if p.high is not None else p.value for p in visible]
    result = Indicators(as_of=last.date, low=min(lows), high=max(highs))
    # A missing week breaks indicator continuity. Keep the actual dates on the price chart.
    run: list[Point] = []
    for p in points:
        if run and (crypto and p.quality != run[-1].quality or any(
            crypto or (run[-1].date + timedelta(days=d)).weekday() < 5
            for d in range(1, (p.date - run[-1].date).days)
        )):
            run = []
        run.append(p)
        window = [item.value for item in run[-200:]]
        p.sma20 = calculate_sma(window, 20)
        p.sma50 = calculate_sma(window, 50)
        p.sma200 = calculate_sma(window, 200)
    prices = [p.value for p in run]
    for days in (7, 30, 90, 365):
        target = last.date - timedelta(days=days)
        base = next((p for p in reversed(points) if p.date <= target), None)
        result.returns[days] = (
            pct(last.value, base.value)
            if base and (not crypto or (base.quality == last.quality and all(p.quality == last.quality for p in points if base.date <= p.date <= last.date))) and (target - base.date).days <= (0 if crypto else 4)
            else None
        )
    result.sma20 = last.sma20
    if last.sma20 is not None:
        result.trend = (
            "above" if last.value > last.sma20 else "below" if last.value < last.sma20 else "flat"
        )
    result.rsi14 = calculate_rsi(prices, 14)
    if len(prices) >= 21:
        logs = [log(b / a) for a, b in zip(prices[-21:-1], prices[-20:], strict=True)]
        result.volatility_pct = stdev(logs) * sqrt(365 if crypto else 252) * 100
    bars = run[-20:]
    if len(bars) == 20 and all(p.high is not None and p.low is not None for p in bars):
        # Most recent confirmed two-sided swing on the appropriate side of the close.
        for i in range(2, len(bars) - 2):
            neighbours = bars[i - 2 : i] + bars[i + 1 : i + 3]
            bar = bars[i]
            if bar.low < min(p.low for p in neighbours) and bar.low <= last.value:
                result.support = bar.low
            if bar.high > max(p.high for p in neighbours) and bar.high >= last.value:
                result.resistance = bar.high
    if len(run) >= 2 and all(p.high is not None and p.low is not None for p in run[-2:]):
        prev = run[-2]
        if last.high < prev.high and last.low > prev.low:
            result.pattern = "inside_bar"
        elif last.high > prev.high and last.low < prev.low:
            result.pattern = "outside_bar"
    return result
