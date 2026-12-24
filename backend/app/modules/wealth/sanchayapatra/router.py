from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies.auth_dependencies import (
    CurrentAdmin,
    CurrentSuperAdmin,
    allow_public_access,
)
from app.core.database_session import get_db_session
from app.core.exception_handlers import UnauthorizedError
from app.core.response_handler import ApiResponse, success_response
from app.core.security_config import UserContext

from .contracts import (
    CalculateRequest,
    CalculateResponse,
    CreateDraft,
    DiscardDraft,
    PreviewResult,
    PublicRates,
    PublishDraft,
    RevisionDetail,
    RevisionOverview,
    SaveDraft,
)
from .service import SanchayapatraService, dhaka_today

public_router = APIRouter(
    prefix="/wealth/sanchayapatra",
    tags=["sanchayapatra"],
    dependencies=[Depends(allow_public_access)],
)
admin_router = APIRouter(prefix="/admin/sanchayapatra", tags=["admin sanchayapatra"])


def get_service(
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> SanchayapatraService:
    return SanchayapatraService(session)


Service = Annotated[SanchayapatraService, Depends(get_service)]


def _actor_id(actor: UserContext) -> UUID:
    try:
        return UUID(actor.user_id)
    except ValueError:
        raise UnauthorizedError() from None


@public_router.get("/rates", response_model=ApiResponse[PublicRates])
async def public_rates(service: Service) -> ApiResponse[PublicRates]:
    return success_response(
        await service.public_rates(today=dhaka_today()), "Sanchayapatra rates retrieved"
    )


@public_router.post("/calculate", response_model=ApiResponse[CalculateResponse])
async def calculate(request: CalculateRequest, service: Service) -> ApiResponse[CalculateResponse]:
    return success_response(
        await service.calculate(request, today=dhaka_today()), "Sanchayapatra calculated"
    )


@admin_router.get("/revisions", response_model=ApiResponse[RevisionOverview])
async def list_revisions(service: Service, _: CurrentAdmin) -> ApiResponse[RevisionOverview]:
    return success_response(
        await service.overview(today=dhaka_today()), "Sanchayapatra revisions retrieved"
    )


@admin_router.get("/revisions/{revision_id}", response_model=ApiResponse[RevisionDetail])
async def get_revision(
    revision_id: UUID, service: Service, _: CurrentAdmin
) -> ApiResponse[RevisionDetail]:
    return success_response(
        await service.revision(revision_id), "Sanchayapatra revision retrieved"
    )


@admin_router.post("/drafts", response_model=ApiResponse[RevisionDetail])
async def create_draft(
    request: CreateDraft, service: Service, actor: CurrentSuperAdmin
) -> ApiResponse[RevisionDetail]:
    return success_response(
        await service.create_draft(request, actor=_actor_id(actor)), "Draft ready"
    )


@admin_router.put("/drafts/{revision_id}", response_model=ApiResponse[RevisionDetail])
async def save_draft(
    revision_id: UUID, request: SaveDraft, service: Service, actor: CurrentSuperAdmin
) -> ApiResponse[RevisionDetail]:
    return success_response(
        await service.save_draft(revision_id, request, actor=_actor_id(actor)), "Draft saved"
    )


@admin_router.get("/drafts/{revision_id}/preview", response_model=ApiResponse[PreviewResult])
async def preview_draft(
    revision_id: UUID, service: Service, _: CurrentAdmin
) -> ApiResponse[PreviewResult]:
    return success_response(
        await service.preview(revision_id, today=dhaka_today()), "Draft checked"
    )


@admin_router.post("/drafts/{revision_id}/discard", response_model=ApiResponse[RevisionDetail])
async def discard_draft(
    revision_id: UUID, request: DiscardDraft, service: Service, actor: CurrentSuperAdmin
) -> ApiResponse[RevisionDetail]:
    return success_response(
        await service.discard_draft(revision_id, request, actor=_actor_id(actor)),
        "Draft discarded and kept in history",
    )


@admin_router.post("/drafts/{revision_id}/publish", response_model=ApiResponse[RevisionDetail])
async def publish_draft(
    revision_id: UUID, request: PublishDraft, service: Service, actor: CurrentSuperAdmin
) -> ApiResponse[RevisionDetail]:
    return success_response(
        await service.publish(
            revision_id, request, actor=_actor_id(actor), today=dhaka_today()
        ),
        "Rates published",
    )
