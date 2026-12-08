from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import TypeAdapter, ValidationError

from app.core.enums import ExchangeCode
from app.core.response_handler import ApiResponse, success_response
from app.modules.market_data.news_timeline import InvalidNewsCursor, NoticePageRead, NoticeTag, TimelineRange
from app.modules.portfolios.portfolios_schemas import (
    PortfolioCashRead,
    PortfolioCashWrite,
    PortfolioEmailPreferenceRead,
    PortfolioEmailPreferenceWrite,
    PortfolioLiquidityRead,
    PortfolioUpcomingEventsRead,
    PortfolioWorkspaceRead,
)
from app.modules.portfolios.portfolios_service import PortfoliosService, get_portfolios_service
from app.modules.stock_details.decision.entry_contract import use_entry_contract

router = APIRouter(dependencies=[Depends(use_entry_contract)], prefix="/portfolio", tags=["portfolio"])
notice_tags = TypeAdapter(frozenset[NoticeTag])


@router.put("/cash", response_model=ApiResponse[PortfolioCashRead])
async def save_portfolio_cash(
    payload: PortfolioCashWrite,
    service: Annotated[PortfoliosService, Depends(get_portfolios_service)],
) -> ApiResponse[PortfolioCashRead]:
    return success_response(data=await service.save_cash(payload), message="Portfolio cash saved")


@router.get("/workspace", response_model=ApiResponse[PortfolioWorkspaceRead])
async def get_portfolio_workspace(
    response: Response,
    service: Annotated[PortfoliosService, Depends(get_portfolios_service)],
    exchange: Annotated[ExchangeCode, Query()] = ExchangeCode.DSE,
) -> ApiResponse[PortfolioWorkspaceRead]:
    response.headers["Cache-Control"] = "private, no-store"
    workspace = await service.get_workspace(exchange=exchange)
    return success_response(data=workspace, message="Portfolio workspace retrieved")


@router.get("/liquidity", response_model=ApiResponse[PortfolioLiquidityRead])
async def get_portfolio_liquidity(
    response: Response,
    service: Annotated[PortfoliosService, Depends(get_portfolios_service)],
    exchange: Annotated[ExchangeCode, Query()] = ExchangeCode.DSE,
) -> ApiResponse[PortfolioLiquidityRead]:
    response.headers["Cache-Control"] = "private, no-store"
    return success_response(data=await service.get_liquidity(exchange=exchange), message="Portfolio liquidity retrieved")


@router.get("/upcoming-events", response_model=ApiResponse[PortfolioUpcomingEventsRead])
async def get_portfolio_upcoming_events(
    response: Response,
    service: Annotated[PortfoliosService, Depends(get_portfolios_service)],
    exchange: Annotated[ExchangeCode, Query()] = ExchangeCode.DSE,
) -> ApiResponse[PortfolioUpcomingEventsRead]:
    response.headers["Cache-Control"] = "private, no-store"
    return success_response(data=await service.get_upcoming_events(exchange=exchange), message="Portfolio events retrieved")


@router.get("/news-timeline", response_model=ApiResponse[NoticePageRead])
async def get_portfolio_news_timeline(
    response: Response,
    service: Annotated[PortfoliosService, Depends(get_portfolios_service)],
    exchange: Annotated[ExchangeCode, Query()] = ExchangeCode.DSE,
    selected_range: Annotated[TimelineRange, Query(alias="range")] = "recent",
    tag: Annotated[str | None, Query(max_length=80, description="Comma-separated announcement categories")] = None,
    q: Annotated[str | None, Query(max_length=80)] = None,
    ticker: Annotated[str | None, Query(min_length=1, max_length=32)] = None,
    cursor: Annotated[str | None, Query(max_length=512)] = None,
    limit: Annotated[int, Query(ge=1, le=30)] = 12,
) -> ApiResponse[NoticePageRead]:
    response.headers["Cache-Control"] = "private, no-store"
    try:
        tags = notice_tags.validate_python(tag.split(",") if tag else [])
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail="Unknown announcement category.") from exc
    try:
        timeline = await service.get_news_timeline(
            exchange=exchange, selected_range=selected_range, tags=tags, query=q, cursor=cursor, limit=limit,
            ticker=ticker.strip().upper() if ticker else None,
        )
    except InvalidNewsCursor as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return success_response(data=timeline, message="Portfolio notices retrieved")


@router.get("/email-preference", response_model=ApiResponse[PortfolioEmailPreferenceRead])
async def get_portfolio_email_preference(
    service: Annotated[PortfoliosService, Depends(get_portfolios_service)],
) -> ApiResponse[PortfolioEmailPreferenceRead]:
    preference = await service.get_email_preference()
    return success_response(data=preference, message="Portfolio email preference retrieved")


@router.put("/email-preference", response_model=ApiResponse[PortfolioEmailPreferenceRead])
async def save_portfolio_email_preference(
    payload: PortfolioEmailPreferenceWrite,
    service: Annotated[PortfoliosService, Depends(get_portfolios_service)],
) -> ApiResponse[PortfolioEmailPreferenceRead]:
    preference = await service.save_email_preference(payload)
    return success_response(data=preference, message="Portfolio email preference saved")
