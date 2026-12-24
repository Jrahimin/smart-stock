from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies.auth_dependencies import CurrentAdmin
from app.core.core_config import get_settings
from app.core.database_session import get_db_session
from app.core.redis_client import get_redis_client
from app.core.response_handler import ApiResponse, success_response
from app.modules.global_markets.repository import MarketRepository
from app.modules.global_markets.schemas import (
    Currency,
    History,
    IndexObservation,
    Overview,
    Period,
    SyncHealth,
)
from app.modules.global_markets.service import MarketService, UnknownMarket, UnsupportedCurrency

router = APIRouter(prefix="/global-markets", tags=["global markets"])


def market_service(db: Annotated[AsyncSession, Depends(get_db_session)]) -> MarketService:
    return MarketService(MarketRepository(db), get_settings())


Service = Annotated[MarketService, Depends(market_service)]


@router.get("/overview")
async def overview(service: Service) -> ApiResponse[Overview]:
    cache = get_redis_client()
    key = (
        "global-markets:v2:overview:"
        + ",".join(service.assets)
        + f":{service.settings.global_markets_quote_minutes}"
    )
    cached = await cache.get_json(key)
    if cached is not None:
        try:
            return success_response(Overview.model_validate(cached))
        except ValidationError:
            await cache.delete(key)
    result = await service.overview(datetime.now(UTC))
    local_rates = [*result.gold_rates, *result.silver_rates]
    quotes = [*result.assets, *(rate.official for rate in local_rates if rate.official)]
    deadlines = [
        (q.valid_until - result.generated_at).total_seconds()
        for q in quotes
        if q.valid_until and q.freshness in {"fresh", "closed", "notice"}
    ]
    ttl = int(min([60, *deadlines]))
    if ttl > 0:
        await cache.set_json(key, result.model_dump(mode="json"), ttl_seconds=ttl)
    return success_response(result)


@router.get("/history/{slug}")
async def history(
    slug: str, service: Service, period: Period = "1m", currency: Currency | None = None
) -> ApiResponse[History]:
    try:
        return success_response(await service.history(slug, period, currency, datetime.now(UTC)))
    except UnknownMarket as exc:
        raise HTTPException(404, str(exc)) from exc
    except UnsupportedCurrency as exc:
        raise HTTPException(422, str(exc)) from exc


@router.get("/health")
async def health(service: Service, _: CurrentAdmin) -> ApiResponse[list[SyncHealth]]:
    return success_response(await service.health(datetime.now(UTC)))


@router.get("/comparison/dsex")
async def dsex_comparison(service: Service) -> ApiResponse[list[IndexObservation]]:
    return success_response(await service.dsex_comparison(datetime.now(UTC)))


@router.get("/comparison/broad-dollar")
async def broad_dollar_comparison(service: Service) -> ApiResponse[list[IndexObservation]]:
    return success_response(await service.broad_dollar_comparison(datetime.now(UTC)))
