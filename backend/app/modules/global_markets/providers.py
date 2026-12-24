"""Validate public provider responses before opening an observation transaction."""

import asyncio
import csv
import json
import re
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal
from email.utils import parsedate_to_datetime
from typing import Literal
from urllib.parse import unquote, urljoin, urlsplit
from zoneinfo import ZoneInfo

import httpx
from bs4 import BeautifulSoup
from pydantic import AwareDatetime, BaseModel, Field, field_validator, model_validator

from app.modules.global_markets.catalog import (
    BAJUS_URL,
    BHORI_GRAMS,
    BROAD_DOLLAR,
    CATALOG,
    FX_PROVIDER,
    FX_URL,
    LOCAL,
    LOCAL_GOLD_PROVIDER,
    LOCAL_GOLD_QUALITY,
    LOCAL_METAL_APIS,
    PURITIES,
    SILVER_LOCAL,
    Asset,
)
from app.modules.global_markets.schemas import Observation, VatBasis

DHAKA = ZoneInfo("Asia/Dhaka")
GOLD_API = "https://api.gold-api.com"
FX_API = "https://api.frankfurter.dev/v2/rates"


def midnight(day: date) -> datetime:
    return datetime.combine(day, time.min, UTC)


class ProviderError(Exception):
    def __init__(self, description: str, retry_seconds: int = 300):
        super().__init__(description)
        self.retry_seconds = retry_seconds


def retry_after(value: str | None, now: datetime) -> int:
    try:
        seconds = int(value or "")
    except ValueError:
        try:
            seconds = int((parsedate_to_datetime(value or "") - now).total_seconds())
        except (TypeError, ValueError, OverflowError):
            seconds = 3600
    return max(60, seconds)


async def fetch_json(client: httpx.AsyncClient, url: str, *, params=None, headers=None, attempts=2):
    for attempt in range(1, attempts + 1):
        try:
            response = await client.get(url, params=params, headers=headers)
        except httpx.TransportError:
            if attempt == attempts:
                raise ProviderError("Connection or timeout") from None
        else:
            if response.status_code == 429:
                delay = retry_after(response.headers.get("Retry-After"), datetime.now(UTC))
                raise ProviderError("HTTP 429", delay)
            if response.is_success:
                return json.loads(response.content, parse_float=Decimal)
            if response.status_code < 500 or attempt == attempts:
                raise ProviderError(f"Provider HTTP {response.status_code}")
        await asyncio.sleep(1)
    raise ProviderError("Provider unavailable")


def number(raw: object) -> Decimal:
    value = Decimal(str(raw))
    if not value.is_finite() or not Decimal("0") < value < Decimal("1e16"):
        raise ValueError("Invalid market price")
    result = value.quantize(Decimal("0.00000001"))
    if not result:
        raise ValueError("Price below supported precision")
    return result


async def local_metal_rates(
    client: httpx.AsyncClient, observed_at: datetime, metal: Literal["gold", "silver"] = "gold"
) -> list[Observation]:
    url = LOCAL_METAL_APIS[metal]
    data = await fetch_json(client, url, attempts=1)
    if not isinstance(data, dict) or (
        (data.get("commodity"), data.get("currency"), data.get("unit"))
        != (metal, "BDT", "gram")
        or data.get("bhoriInGrams") != BHORI_GRAMS
        or data.get("source") != BAJUS_URL
    ):
        raise ValueError(f"Unexpected Bangladesh {metal} feed")
    generated_at = datetime.fromisoformat(data["lastUpdate"])
    if generated_at.tzinfo is None or generated_at > observed_at + timedelta(minutes=2):
        raise ValueError(f"Invalid Bangladesh {metal} feed build time")
    rates = data["latest"]
    keys = ("k22", "k21", "k18", "traditional")
    if not isinstance(rates, dict) or any(type(rates.get(k)) not in (int, Decimal) for k in keys):
        raise ValueError(f"Expected four numeric Bangladesh {metal} rates")
    prices = [number(rates[key]) for key in keys]
    if prices != sorted(prices, reverse=True):
        raise ValueError(f"Bangladesh {metal} rates are out of purity order")
    return [
        Observation(
            asset=asset.slug,
            kind="quote",
            period_at=observed_at,
            source_at=generated_at,
            price=price,
            provider=LOCAL_GOLD_PROVIDER,
            quality=LOCAL_GOLD_QUALITY,
            source_url=url,
            vat="unspecified",
        )
        for asset, price in zip(LOCAL if metal == "gold" else SILVER_LOCAL, prices, strict=True)
    ]


async def spot(client: httpx.AsyncClient, asset: Asset, now: datetime) -> list[Observation]:
    url = f"{GOLD_API}/price/{asset.symbol}"
    row = await fetch_json(client, url)
    if row["symbol"] != asset.symbol or row.get("currency", "USD") != "USD":
        raise ValueError("Unexpected quoted instrument")
    stamp = datetime.fromisoformat(row["updatedAt"])
    if stamp.tzinfo is None or stamp > now + timedelta(minutes=2):
        raise ValueError("Invalid source timestamp")
    stamp = stamp.astimezone(UTC)
    return [
        Observation(
            asset=asset.slug,
            kind="quote",
            period_at=midnight(stamp.date()),
            source_at=stamp,
            price=number(row["price"]),
            provider=asset.provider,
            quality="sample",
            source_url=url,
        )
    ]


async def fx_history(client: httpx.AsyncClient, start: date, end: date) -> list[Observation]:
    rows = await fetch_json(
        client,
        FX_API,
        params={
            "base": "USD",
            "quotes": "BDT",
            "providers": "BDI",
            "from": start.isoformat(),
            "to": end.isoformat(),
        },
    )
    if not isinstance(rows, list):
        raise ValueError("Invalid FX response")
    result = {}
    for row in rows:
        day = date.fromisoformat(row["date"])
        if (row["base"], row["quote"]) != ("USD", "BDT"):
            raise ValueError("Unexpected FX series")
        if not start <= day <= end:
            continue
        stamp = midnight(day)
        result[day] = Observation(
            asset="usd-bdt",
            kind="daily",
            period_at=stamp,
            source_at=stamp,
            price=number(row["rate"]),
            provider=FX_PROVIDER,
            quality="reference",
            source_url=FX_URL,
        )
    return list(result.values())


async def metal_reference_history(
    client: httpx.AsyncClient, asset: Asset, start: date, end: date
) -> list[Observation]:
    # Use Frankfurter's own blend. Individual institution rates have separate terms.
    rows = await fetch_json(
        client,
        FX_API,
        params={
            "base": asset.symbol,
            "quotes": "USD",
            "from": start.isoformat(),
            "to": end.isoformat(),
        },
    )
    if not isinstance(rows, list):
        raise ValueError("Invalid metal reference response")
    result = {}
    for row in rows:
        day = date.fromisoformat(row["date"])
        if (row["base"], row["quote"]) != (asset.symbol, "USD") or not start <= day <= end:
            raise ValueError("Unexpected metal reference series")
        # Match the weekday spot-history calendar. The blend can emit weekend marks.
        if day.weekday() >= 5:
            continue
        if day in result:
            raise ValueError("Duplicate metal reference date")
        stamp = midnight(day)
        result[day] = Observation(
            asset=asset.slug,
            kind="daily",
            period_at=stamp,
            source_at=stamp,
            price=number(row["rate"]),
            provider="Frankfurter",
            quality="reference",
            source_url=f"https://frankfurter.dev/currencies/{asset.symbol.lower()}/",
        )
    return list(result.values())


async def crypto_daily_averages(client: httpx.AsyncClient, asset: Asset, start: date, end: date, key: str) -> list[Observation]:
    if asset.category != "crypto" or not start <= end < datetime.now(UTC).date():
        raise ValueError("Invalid completed crypto range")
    url = f"{GOLD_API}/history"
    data = await fetch_json(client, url, params={
        "symbol": asset.symbol, "startTimestamp": int(midnight(start).timestamp()),
        "endTimestamp": int((midnight(end) + timedelta(days=1, seconds=-1)).timestamp()),
        "groupBy": "day", "aggregation": "avg", "orderBy": "asc",
    }, headers={"x-api-key": key}, attempts=1)
    if not isinstance(data, list):
        raise ValueError("Invalid crypto history response")
    result = []
    seen = set()
    for item in data:
        day = datetime.fromisoformat(item["day"]).date()
        if not start <= day <= end or day in seen:
            raise ValueError("Invalid or duplicate crypto history date")
        seen.add(day)
        stamp = midnight(day)
        result.append(Observation(asset=asset.slug, kind="daily", period_at=stamp,
            source_at=stamp, price=number(item["avg_price"]), provider=asset.provider,
            quality="daily_average", source_url=url))
    return sorted(result, key=lambda r: r.period_at)


async def daily_bar(client: httpx.AsyncClient, asset: Asset, day: date, key: str) -> Observation:
    start = midnight(day)
    end = start + timedelta(days=1, seconds=-1)
    if end >= datetime.now(UTC):
        raise ValueError("Day is incomplete")
    params = {"startTimestamp": int(start.timestamp()), "endTimestamp": int(end.timestamp())}
    url = f"{GOLD_API}/ohlc/{asset.symbol}"
    row = await fetch_json(client, url, params=params, headers={"x-api-key": key}, attempts=1)
    if any(row[k] != v for k, v in params.items()):
        raise ValueError("Unexpected OHLC interval")
    o, h, lo, c = [number(row[k]) for k in ("open", "high", "low", "close")]
    if not lo <= min(o, c) <= max(o, c) <= h:
        raise ValueError("Inconsistent OHLC")
    return Observation(
        asset=asset.slug,
        kind="daily",
        period_at=start,
        source_at=end,
        price=c,
        open=o,
        high=h,
        low=lo,
        provider=asset.provider,
        quality="ohlc",
        source_url=url,
    )


class BajusNotice(BaseModel):
    """A reviewer transcribes a dated BAJUS circular. Never infer its date from retrieval."""

    effective: date | AwareDatetime
    source_url: str = Field(max_length=512)
    unit: Literal["BDT/gram"]
    vat: VatBasis
    metal: Literal["gold", "silver"] = "gold"
    rates: dict[str, Decimal]

    @field_validator("source_url")
    @classmethod
    def official_url(cls, value: str) -> str:
        url = urlsplit(value)
        if (
            url.scheme != "https"
            or url.hostname not in {"bajus.org", "www.bajus.org"}
            or url.username
            or not url.path.lower().endswith(".pdf")
        ):
            raise ValueError("Use the official BAJUS notice PDF URL")
        return value

    @model_validator(mode="after")
    def validate_rates(self):
        if set(self.rates) != set(PURITIES):
            raise ValueError("A notice must contain the four published purity categories")
        values = [number(self.rates[p]) for p in PURITIES]
        if values != sorted(values, reverse=True):
            raise ValueError("Check the order of the published purity rates")
        return self

    def observations(self, now: datetime) -> list[Observation]:
        timed = isinstance(self.effective, datetime)
        stamp = self.effective if timed else datetime.combine(self.effective, time.min, DHAKA)
        if stamp > now:
            raise ValueError("Notice is not yet effective")
        prefix = "bajus-silver-" if self.metal == "silver" else "bajus-"
        return [
            Observation(
                asset=f"{prefix}{p}",
                kind="event",
                period_at=stamp,
                source_at=stamp,
                price=number(v),
                provider=CATALOG[f"{prefix}{p}"].provider,
                quality="notice_time" if timed else "notice_date",
                source_url=self.source_url,
                vat=self.vat,
            )
            for p, v in self.rates.items()
        ]


async def published_notice(client: httpx.AsyncClient) -> tuple[str, dict[str, Decimal]]:
    """Check the published board against a reviewed notice without inferring its effective time."""
    try:
        response = await client.get(BAJUS_URL)
    except httpx.TransportError:
        raise ProviderError("BAJUS connection or timeout") from None
    if response.status_code == 429:
        raise ProviderError(
            "HTTP 429", retry_after(response.headers.get("Retry-After"), datetime.now(UTC))
        )
    if not response.is_success:
        if response.status_code == 403 and response.headers.get("cf-mitigated") == "challenge":
            raise ProviderError("BAJUS Cloudflare challenge (HTTP 403)")
        raise ProviderError(f"BAJUS HTTP {response.status_code}")
    soup = BeautifulSoup(response.content, "html.parser")
    links = [
        urljoin(BAJUS_URL, a["href"])
        for a in soup.select("a[href]")
        if a.get_text(" ", strip=True).casefold() == "view in pdf"
    ]
    if len(links) != 1:
        raise ValueError("Missing rate notice")
    notice = BajusNotice.official_url(links[0])
    rates = {}
    silver = {}
    for tr in soup.select("table tr"):
        cells = [c.get_text(" ", strip=True) for c in tr.find_all(["th", "td"], recursive=False)]
        if len(cells) < 2:
            continue
        product = re.fullmatch(
            r"(22 KARAT|21 KARAT|18 KARAT|TRADITIONAL) (Gold|Silver)", cells[0], re.I
        )
        if product:
            amount = re.fullmatch(r"([\d,]+(?:\.\d+)?)\s*BDT\s*/\s*GRAM", cells[-1], re.I)
            if not amount:
                raise ValueError("Unknown published unit")
            purity = product[1].lower().replace(" karat", "k")
            target = silver if product[2].lower() == "silver" else rates
            if purity in target:
                raise ValueError("Duplicate published rate")
            target[purity] = number(amount[1].replace(",", ""))
    if set(rates) != set(PURITIES):
        raise ValueError("Incomplete published gold board")
    if set(silver) == set(PURITIES):
        rates.update({"silver-" + p: v for p, v in silver.items()})
    return unquote(notice), rates


async def broad_dollar_history(
    client: httpx.AsyncClient, start: date, end: date
) -> list[Observation]:
    source = "https://fred.stlouisfed.org/series/DTWEXBGS"
    try:
        response = await client.get(
            "https://fred.stlouisfed.org/graph/fredgraph.csv",
            params={"id": BROAD_DOLLAR.symbol, "cosd": start.isoformat()},
        )
    except httpx.TransportError:
        raise ProviderError("FRED connection or timeout") from None
    if response.status_code != 200:
        raise ProviderError(
            f"FRED HTTP {response.status_code}",
            retry_after(response.headers.get("Retry-After"), datetime.now(UTC)),
        )
    reader = csv.DictReader(response.text.splitlines())
    if reader.fieldnames != ["observation_date", BROAD_DOLLAR.symbol]:
        raise ValueError("Unexpected FRED series")
    rows = []
    for entry in reader:
        day = date.fromisoformat(entry["observation_date"])
        value = entry[BROAD_DOLLAR.symbol]
        if not start <= day <= end or value in {"", "."}:
            continue
        rows.append(
            Observation(
                asset=BROAD_DOLLAR.slug,
                kind="daily",
                period_at=midnight(day),
                source_at=midnight(day),
                price=number(value),
                quality="reference",
                source_url=source,
                provider=BROAD_DOLLAR.provider,
            )
        )
    if not rows:
        raise ProviderError("No published broad dollar observations")
    return rows
