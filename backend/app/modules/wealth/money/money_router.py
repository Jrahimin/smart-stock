from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends

from app.api.dependencies.auth_dependencies import CurrentUser, allow_public_access
from app.core.exception_handlers import AppError
from app.core.response_handler import ApiResponse, success_response
from app.modules.wealth.money.money_email_token import read_stop_token
from app.modules.wealth.money.money_schemas import (
    AccountMoneyView,
    EmailChoice,
    EmailStop,
    MoneyChange,
    MoneyFacts,
    MoneyView,
)
from app.modules.wealth.money.money_service import MoneyService, get_money_service

router = APIRouter(prefix="/wealth/money", tags=["wealth"])
Service = Annotated[MoneyService, Depends(get_money_service)]


@router.get("", response_model=ApiResponse[AccountMoneyView])
async def get_money(user: CurrentUser, service: Service) -> ApiResponse[AccountMoneyView]:
    return success_response(data=await service.account(UUID(user.user_id)), message="My Money retrieved")


@router.post(
    "/preview",
    response_model=ApiResponse[MoneyView],
    dependencies=[Depends(allow_public_access)],
)
async def preview_money(payload: MoneyFacts, service: Service) -> ApiResponse[MoneyView]:
    """Works out a visitor's papers. Nothing is stored."""
    return success_response(data=await service.view(payload), message="My Money worked out")


@router.post("/changes", response_model=ApiResponse[AccountMoneyView])
async def change_money(
    payload: MoneyChange, user: CurrentUser, service: Service
) -> ApiResponse[AccountMoneyView]:
    data = await service.apply(UUID(user.user_id), payload)
    return success_response(data=data, message="My Money saved")


@router.delete("", response_model=ApiResponse[None])
async def delete_money(user: CurrentUser, service: Service) -> ApiResponse[None]:
    await service.delete_all(UUID(user.user_id))
    return success_response(data=None, message="My Money deleted")


@router.put("/emails", response_model=ApiResponse[EmailChoice])
async def choose_emails(
    payload: EmailChoice, user: CurrentUser, service: Service
) -> ApiResponse[EmailChoice]:
    await service.set_emails(UUID(user.user_id), payload.enabled)
    return success_response(data=payload, message="Email choice saved")


@router.post(
    "/emails/stop",
    response_model=ApiResponse[EmailChoice],
    dependencies=[Depends(allow_public_access)],
)
async def stop_emails(payload: EmailStop, service: Service) -> ApiResponse[EmailChoice]:
    """The link at the bottom of every email. Works without logging in and only turns emails off."""
    user_id = read_stop_token(payload.token)
    if user_id is None:
        raise AppError("This link is not valid", error_code="MONEY_EMAIL_LINK_INVALID")
    await service.stop_emails(user_id)
    return success_response(data=EmailChoice(enabled=False), message="Emails stopped")
