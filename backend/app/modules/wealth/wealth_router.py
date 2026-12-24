from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.dependencies.auth_dependencies import allow_public_access
from app.core.response_handler import ApiResponse, success_response
from app.core.security_config import UserContext
from app.modules.wealth.tax_config.tax_config_schemas import TaxPlannerConfigRead
from app.modules.wealth.tax_config.tax_config_service import (
    TaxConfigService,
    get_tax_config_service,
)
from app.modules.wealth.tax_planner_service import TaxPlannerService, get_tax_planner_service
from app.modules.wealth.tax_planner_v2.http_controls import (
    TaxPlannerRoute,
    require_legacy_tax_planner,
)
from app.modules.wealth.wealth_calculation_service import WealthCalculationService
from app.modules.wealth.wealth_comparison_service import WealthComparisonService
from app.modules.wealth.wealth_guide_service import WealthGuideService
from app.modules.wealth.wealth_schemas import (
    MoneySnapshotPatch,
    MoneySnapshotRead,
    TaxPlannerCalculateRequest,
    TaxPlannerCalculateResponse,
    WealthComparisonEvaluateRequest,
    WealthComparisonEvaluateResponse,
    WealthDashboardRead,
    WealthScenarioCreate,
    WealthScenarioRead,
    WealthSeasonalContextRead,
    WealthToolCalculateRequest,
    WealthToolCalculateResponse,
)
from app.modules.wealth.wealth_service import WealthService, get_wealth_service
from app.modules.wealth.zakat_schemas import ZakatCalculateRequest, ZakatCalculateResponse
from app.modules.wealth.zakat_service import ZakatService, get_zakat_service

router = APIRouter(prefix="/wealth", tags=["wealth"])
legacy_tax_router = APIRouter(route_class=TaxPlannerRoute)


def get_wealth_calculation_service() -> WealthCalculationService:
    return WealthCalculationService()


def get_wealth_comparison_service() -> WealthComparisonService:
    return WealthComparisonService()


def get_wealth_guide_service() -> WealthGuideService:
    return WealthGuideService()


@router.post(
    "/tools/zakat/calculate",
    response_model=ApiResponse[ZakatCalculateResponse],
    dependencies=[Depends(allow_public_access)],
)
async def calculate_zakat(
    payload: ZakatCalculateRequest,
    zakat_service: Annotated[ZakatService, Depends(get_zakat_service)],
) -> ApiResponse[ZakatCalculateResponse]:
    return success_response(
        data=await zakat_service.calculate(payload), message="Zakat calculated"
    )


@router.post("/tools/{tool_slug}/calculate", response_model=ApiResponse[WealthToolCalculateResponse])
async def calculate_wealth_tool(
    tool_slug: str,
    payload: WealthToolCalculateRequest,
    user_context: Annotated[UserContext, Depends(allow_public_access)],
    calculation_service: Annotated[WealthCalculationService, Depends(get_wealth_calculation_service)],
) -> ApiResponse[WealthToolCalculateResponse]:
    del user_context
    result = calculation_service.calculate(tool_slug, payload.inputs, payload.assumptions)
    return success_response(data=result, message="Wealth tool calculated")


@legacy_tax_router.get(
    "/tax-planner/config",
    response_model=ApiResponse[TaxPlannerConfigRead],
    dependencies=[Depends(require_legacy_tax_planner)],
)
async def get_tax_planner_config(
    user_context: Annotated[UserContext, Depends(allow_public_access)],
    tax_config_service: Annotated[TaxConfigService, Depends(get_tax_config_service)],
    country_code: str = "BD",
) -> ApiResponse[TaxPlannerConfigRead]:
    del user_context
    config = await tax_config_service.get_public_config(country_code=country_code)
    return success_response(data=config, message="Tax planner config retrieved")


@legacy_tax_router.post(
    "/tax-planner/calculate",
    response_model=ApiResponse[TaxPlannerCalculateResponse],
    dependencies=[Depends(require_legacy_tax_planner)],
)
async def calculate_tax_planner(
    payload: TaxPlannerCalculateRequest,
    user_context: Annotated[UserContext, Depends(allow_public_access)],
    tax_planner_service: Annotated[TaxPlannerService, Depends(get_tax_planner_service)],
) -> ApiResponse[TaxPlannerCalculateResponse]:
    del user_context
    result = await tax_planner_service.calculate(payload)
    return success_response(data=result, message="Tax planner calculated")


router.include_router(legacy_tax_router)


@router.post("/comparisons/{comparison_slug}/evaluate", response_model=ApiResponse[WealthComparisonEvaluateResponse])
async def evaluate_wealth_comparison(
    comparison_slug: str,
    payload: WealthComparisonEvaluateRequest,
    user_context: Annotated[UserContext, Depends(allow_public_access)],
    comparison_service: Annotated[WealthComparisonService, Depends(get_wealth_comparison_service)],
) -> ApiResponse[WealthComparisonEvaluateResponse]:
    del user_context
    result = comparison_service.evaluate(comparison_slug, payload)
    return success_response(data=result, message="Wealth comparison evaluated")


@router.get("/seasonal-context", response_model=ApiResponse[WealthSeasonalContextRead])
async def get_wealth_seasonal_context(
    user_context: Annotated[UserContext, Depends(allow_public_access)],
    guide_service: Annotated[WealthGuideService, Depends(get_wealth_guide_service)],
) -> ApiResponse[WealthSeasonalContextRead]:
    del user_context
    data = guide_service.get_seasonal_context()
    return success_response(data=WealthSeasonalContextRead.model_validate(data), message="Seasonal context retrieved")


@router.get("/snapshot", response_model=ApiResponse[MoneySnapshotRead])
async def get_money_snapshot(
    service: Annotated[WealthService, Depends(get_wealth_service)],
) -> ApiResponse[MoneySnapshotRead]:
    snapshot = await service.get_snapshot()
    return success_response(data=snapshot, message="Money Snapshot retrieved")


@router.patch("/snapshot", response_model=ApiResponse[MoneySnapshotRead])
async def patch_money_snapshot(
    payload: MoneySnapshotPatch,
    service: Annotated[WealthService, Depends(get_wealth_service)],
) -> ApiResponse[MoneySnapshotRead]:
    snapshot = await service.patch_snapshot(payload)
    return success_response(data=snapshot, message="Money Snapshot updated")


@router.get("/dashboard", response_model=ApiResponse[WealthDashboardRead])
async def get_wealth_dashboard(
    service: Annotated[WealthService, Depends(get_wealth_service)],
) -> ApiResponse[WealthDashboardRead]:
    dashboard = await service.get_dashboard()
    return success_response(data=dashboard, message="Wealth dashboard retrieved")


@router.post("/scenarios", response_model=ApiResponse[WealthScenarioRead])
async def save_wealth_scenario(
    payload: WealthScenarioCreate,
    service: Annotated[WealthService, Depends(get_wealth_service)],
) -> ApiResponse[WealthScenarioRead]:
    scenario = await service.save_scenario(payload)
    return success_response(data=scenario, message="Scenario saved")
