from dataclasses import dataclass
from decimal import Decimal

from app.core.core_config import Settings

BHORI_GRAMS = Decimal("11.664")
TROY_OUNCE_GRAMS = Decimal("31.1034768")
BAJUS_URL = "https://www.bajus.org/gold-price"
LOCAL_GOLD_PROVIDER = "Gold Price Bangladesh"
LOCAL_GOLD_URL = "https://gold-price.bd/"
LOCAL_METAL_APIS = {
    metal: LOCAL_GOLD_URL + f"api/{metal}/latest.json" for metal in ("gold", "silver")
}
LOCAL_GOLD_QUALITY = "local_reference"
FX_PROVIDER = "Banca d’Italia via Frankfurter"
FX_URL = "https://frankfurter.dev/providers/bdi/"


@dataclass(frozen=True)
class Asset:
    slug: str
    symbol: str
    category: str
    currency: str
    unit: str
    provider: str


BROAD_DOLLAR = Asset(
    "broad-dollar", "DTWEXBGS", "index", "XXX", "index_points", "Federal Reserve Board via FRED"
)

MARKETS = (
    Asset("gold", "XAU", "metal", "USD", "troy_oz", "Gold-API"),
    Asset("silver", "XAG", "metal", "USD", "troy_oz", "Gold-API"),
    Asset("usd-bdt", "USD/BDT", "fx", "BDT", "usd", FX_PROVIDER),
    Asset("platinum", "XPT", "metal", "USD", "troy_oz", "Gold-API"),
    Asset("bitcoin", "BTC", "crypto", "USD", "coin", "Gold-API"),
    Asset("ethereum", "ETH", "crypto", "USD", "coin", "Gold-API"),
)
PURITIES = ("22k", "21k", "18k", "traditional")
LOCAL = tuple(Asset(f"bajus-{p}", p.upper(), "local", "BDT", "gram", "BAJUS") for p in PURITIES)
SILVER_LOCAL = tuple(
    Asset(f"bajus-silver-{p}", p.upper(), "local", "BDT", "gram", "BAJUS") for p in PURITIES
)
CATALOG = {asset.slug: asset for asset in (*MARKETS, *LOCAL, *SILVER_LOCAL)}


def ingestion_assets(settings: Settings) -> list[Asset]:
    enabled = {slug.strip() for slug in settings.global_markets_assets.split(",")}
    markets = [a for a in MARKETS if a.slug in enabled]
    return markets + ([*LOCAL, *SILVER_LOCAL] if settings.global_markets_bajus_public else [])


def public_assets(settings: Settings) -> list[Asset]:
    return [a for a in ingestion_assets(settings) if a.category != "crypto" or settings.global_markets_crypto_public]
