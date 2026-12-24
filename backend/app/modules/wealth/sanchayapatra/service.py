import logging
from calendar import monthrange
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from uuid import UUID
from zoneinfo import ZoneInfo

from pydantic import ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exception_handlers import AppError
from app.models import SanchayapatraRateRevision as Revision

from .calculator import CertificateResult, calculate
from .contracts import (
    CalculateRequest,
    CalculateResponse,
    CreateDraft,
    DiscardDraft,
    PreviewResult,
    PreviewRow,
    PublicCertificate,
    PublicRates,
    PublishDraft,
    RateState,
    RevisionDetail,
    RevisionOverview,
    RevisionSummary,
    SaveDraft,
)
from .rate_pack import (
    SCHEMA_VERSION,
    Certificate,
    RateIssue,
    RatePack,
    publish_blockers,
    publish_warnings,
)
from .repository import SanchayapatraRepository
from .starter import STARTER_PACK

logger = logging.getLogger(__name__)
DHAKA = ZoneInfo("Asia/Dhaka")
EXAMPLE_PRINCIPAL = Decimal("500000")
# How long the last rates may still be shown, clearly marked as old, after they end.
EXPIRED_GRACE_DAYS = 60


def dhaka_today() -> date:
    return datetime.now(DHAKA).date()


class SanchayapatraError(AppError):
    def __init__(self, status: int, code: str, message: str, *, details: dict | None = None) -> None:
        self.status_code = status
        super().__init__(message, error_code=code, details=details)


def _unavailable() -> SanchayapatraError:
    return SanchayapatraError(
        503, "SANCHAYAPATRA_RATES_UNAVAILABLE", "No checked rates are available right now"
    )


def _conflict(message: str = "The draft changed. Reload it and try again.") -> SanchayapatraError:
    return SanchayapatraError(409, "SANCHAYAPATRA_DRAFT_CONFLICT", message)


def _not_found() -> SanchayapatraError:
    return SanchayapatraError(404, "SANCHAYAPATRA_REVISION_NOT_FOUND", "This revision was not found")


def read_pack(row: Revision | None) -> RatePack | None:
    """The stored rules, or None if they are not exactly what was saved. Never guesses."""
    if row is None:
        return None
    try:
        pack = RatePack.model_validate(row.payload)
    except ValidationError:
        logger.warning("Unreadable sanchayapatra revision=%s", row.id)
        return None
    if (
        pack.content_hash() != row.content_hash
        or pack.effective_from != row.effective_from
        or pack.effective_to != row.effective_to
    ):
        logger.warning("Altered sanchayapatra revision=%s", row.id)
        return None
    return pack


def rate_state(pack: RatePack | None, today: date) -> RateState:
    if pack is None:
        return "missing"
    if pack.covers(today):
        return "current"
    return "expired" if (today - pack.effective_to).days <= EXPIRED_GRACE_DAYS else "outdated"


def _example(pack: RatePack, item: Certificate, today: date) -> CertificateResult | None:
    if any(rate is None for row in item.rates for rate in row):
        return None
    return calculate(pack, item, EXAMPLE_PRINCIPAL, purchase_date=today)


def _half_year_end(start: date) -> date:
    """National Savings sets rates for January to June and July to December."""
    month = 6 if start.month <= 6 else 12
    return date(start.year, month, monthrange(start.year, month)[1])


class SanchayapatraService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.repository = SanchayapatraRepository(session)

    # Visitors

    async def public_rates(self, *, today: date) -> PublicRates:
        row = await self.repository.latest_started(today)
        pack = read_pack(row)
        state = rate_state(pack, today)
        if row is None or pack is None:
            return PublicRates(state="missing", as_of=today, example_principal=EXAMPLE_PRINCIPAL)
        return PublicRates(
            state=state,
            as_of=today,
            revision_id=row.id,
            effective_from=pack.effective_from,
            effective_to=pack.effective_to,
            source=pack.source,
            first_slab_limit=pack.slab_limits[0] if pack.slab_limits else None,
            combined_limit_single=pack.combined_limit_single,
            combined_limit_joint=pack.combined_limit_joint,
            earliest_purchase_date=await self.repository.earliest_date(),
            example_principal=EXAMPLE_PRINCIPAL,
            certificates=[
                PublicCertificate(
                    **item.model_dump(include=set(PublicCertificate.model_fields)),
                    card_rate=item.rates[0][-1],
                    example=None if state == "outdated" else _example(pack, item, today),
                )
                for item in pack.certificates
                if item.enabled
            ],
        )

    async def calculate(self, request: CalculateRequest, *, today: date) -> CalculateResponse:
        bought = request.purchase_date
        if bought is not None and bought > today:
            raise SanchayapatraError(
                422, "SANCHAYAPATRA_DATE_IN_FUTURE", "The purchase date is in the future"
            )
        if bought is None or bought == today:
            row = await self.repository.latest_started(today)
            pack = read_pack(row)
            state = rate_state(pack, today)
            if state in ("missing", "outdated"):
                raise _unavailable()
        else:
            row = await self.repository.covering(bought)
            pack = read_pack(row)
            state = "past"
            if pack is not None and pack.covers(today):
                state = "current"
            if pack is None:
                raise SanchayapatraError(
                    422,
                    "SANCHAYAPATRA_RATE_UNKNOWN",
                    "We do not have a checked rate for that purchase date",
                )
        assert row is not None and pack is not None
        certificate = pack.certificate(request.certificate_type)
        if not certificate.enabled and bought is None:
            raise SanchayapatraError(
                422, "SANCHAYAPATRA_NOT_OFFERED", "This certificate is not available now"
            )
        result = calculate(
            pack,
            certificate,
            request.principal,
            purchase_date=bought or today,
            joint=request.joint,
            held_total=max(request.held_total, request.held_same),
            held_same=request.held_same,
        )
        return CalculateResponse(
            **result.model_dump(),
            revision_id=row.id,
            rate_state=state,
            effective_from=pack.effective_from,
            effective_to=pack.effective_to,
            purchase_date=bought or today,
        )

    # Admin

    async def overview(self, *, today: date) -> RevisionOverview:
        rows = await self.repository.all()
        active = await self.repository.latest_started(today)
        state = rate_state(read_pack(active), today)
        # A period that is already published for later removes the reminder.
        last = max((row.effective_to for row in rows if row.status == "published"), default=None)
        return RevisionOverview(
            today=today,
            state=state,
            active_revision_id=active.id if active and state != "missing" else None,
            days_left=(last - today).days if last else None,
            revisions=[RevisionSummary.model_validate(row) for row in rows],
        )

    async def revision(self, revision_id: UUID) -> RevisionDetail:
        row = await self.repository.get(revision_id)
        if row is None:
            raise _not_found()
        return self._detail(row)

    async def create_draft(self, request: CreateDraft, *, actor: UUID) -> RevisionDetail:
        async with self.session.begin():
            await self.repository.lock()
            if await self.repository.draft() is not None:
                raise _conflict("There is already a draft. Publish or discard it first.")
            source: Revision | None = None
            replaces: UUID | None = None
            if request.mode == "correct":
                source = await self.repository.get(request.revision_id) if request.revision_id else None
                if source is None or source.status != "published":
                    raise _not_found()
                pack, replaces = read_pack(source), source.id
            else:
                published = await self.repository.published()
                source = published[0] if published else None
                pack = read_pack(source) if source else STARTER_PACK
                if source and pack:
                    start = pack.effective_to + timedelta(days=1)
                    # Rates carry over as a starting point; the notice and check date must be new.
                    pack = pack.model_copy(
                        deep=True,
                        update={
                            "effective_from": start,
                            "effective_to": _half_year_end(start),
                            "source": pack.source.model_copy(
                                update={"notice_number": "", "notice_date": None, "url": "", "checked_on": None}
                            ),
                        },
                    )
            if pack is None:
                raise _conflict("The rates to copy from cannot be read.")
            row = Revision(
                revision_number=await self.repository.next_number(),
                status="draft",
                payload_schema_version=SCHEMA_VERSION,
                edit_version=1,
                created_by_user_id=actor,
                updated_by_user_id=actor,
                copied_from_revision_id=source.id if source else None,
                replaces_revision_id=replaces,
            )
            self._write(row, pack)
            self.repository.add(row)
            await self.session.flush()
            await self.session.refresh(row)
            return self._detail(row)

    async def save_draft(self, revision_id: UUID, request: SaveDraft, *, actor: UUID) -> RevisionDetail:
        async with self.session.begin():
            row = await self._locked_draft(revision_id, request.edit_version)
            if request.rules.content_hash() != row.content_hash:
                self._write(row, request.rules)
                row.edit_version += 1
                row.updated_by_user_id = actor
                await self.session.flush()
                await self.session.refresh(row)
            return self._detail(row)

    async def discard_draft(self, revision_id: UUID, request: DiscardDraft, *, actor: UUID) -> RevisionDetail:
        async with self.session.begin():
            row = await self._locked_draft(revision_id, request.edit_version, request.content_hash)
            row.status = "discarded"
            row.discarded_at = datetime.now(UTC)
            row.discarded_by_user_id = actor
            row.discard_reason = request.reason
            await self.session.flush()
            await self.session.refresh(row)
            return self._detail(row)

    async def preview(self, revision_id: UUID, *, today: date) -> PreviewResult:
        row = await self.repository.get(revision_id)
        if row is None or row.status != "draft":
            raise _not_found()
        pack = read_pack(row)
        if pack is None:
            raise _conflict("This draft cannot be read. Discard it and start again.")
        previous = await self._previous(row, pack)
        blockers = await self._blockers(row, pack, today)
        return PreviewResult(
            revision_id=row.id,
            edit_version=row.edit_version,
            content_hash=row.content_hash,
            principal=EXAMPLE_PRINCIPAL,
            blockers=blockers,
            warnings=publish_warnings(pack, previous),
            rows=[
                PreviewRow(
                    certificate_type=item.key,
                    name=item.name_en or item.key,
                    before=_example(previous, previous.certificate(item.key), today) if previous else None,
                    after=_example(pack, item, today),
                )
                for item in pack.certificates
            ],
        )

    async def publish(
        self, revision_id: UUID, request: PublishDraft, *, actor: UUID, today: date
    ) -> RevisionDetail:
        async with self.session.begin():
            row = await self._locked_draft(revision_id, request.edit_version, request.content_hash)
            pack = read_pack(row)
            if pack is None:
                raise _conflict("This draft cannot be read. Discard it and start again.")
            blockers = await self._blockers(row, pack, today)
            if blockers:
                raise SanchayapatraError(
                    422,
                    "SANCHAYAPATRA_NOT_READY",
                    "Fix the problems listed before publishing",
                    details={"issues": [issue.model_dump() for issue in blockers]},
                )
            if publish_warnings(pack, await self._previous(row, pack)) and not request.acknowledge_warnings:
                raise SanchayapatraError(
                    422, "SANCHAYAPATRA_WARNINGS", "Confirm that you have read the warnings"
                )
            if row.replaces_revision_id is not None:
                replaced = await self.repository.get(row.replaces_revision_id, for_update=True)
                if replaced is None or replaced.status != "published":
                    raise _conflict("The rates this draft corrects have changed. Start a new draft.")
                replaced.status = "superseded"
                # Free the dates before this draft takes them.
                await self.session.flush()
            row.status = "published"
            row.published_at = datetime.now(UTC)
            row.published_by_user_id = actor
            row.change_reason = request.reason
            await self.session.flush()
            await self.session.refresh(row)
            logger.info("Sanchayapatra rates published revision=%s", row.id)
            return self._detail(row)

    # Shared steps

    @staticmethod
    def _write(row: Revision, pack: RatePack) -> None:
        row.payload = pack.model_dump(mode="json")
        row.content_hash = pack.content_hash()
        row.effective_from = pack.effective_from
        row.effective_to = pack.effective_to

    @staticmethod
    def _detail(row: Revision) -> RevisionDetail:
        return RevisionDetail(
            **RevisionSummary.model_validate(row).model_dump(), rules=read_pack(row)
        )

    async def _locked_draft(
        self, revision_id: UUID, edit_version: int, content_hash: str | None = None
    ) -> Revision:
        await self.repository.lock()
        row = await self.repository.get(revision_id, for_update=True)
        if row is None:
            raise _not_found()
        if (
            row.status != "draft"
            or row.edit_version != edit_version
            or (content_hash is not None and row.content_hash != content_hash)
        ):
            raise _conflict()
        return row

    async def _previous(self, row: Revision, pack: RatePack) -> RatePack | None:
        """What this draft is compared with: the period it corrects, or the one before it."""
        if row.replaces_revision_id is not None:
            return read_pack(await self.repository.get(row.replaces_revision_id))
        return next(
            (
                read_pack(item)
                for item in await self.repository.published()
                if item.effective_from < pack.effective_from
            ),
            None,
        )

    async def _blockers(self, row: Revision, pack: RatePack, today: date) -> list[RateIssue]:
        issues = publish_blockers(pack, today=today)
        for other in await self.repository.published():
            if other.id == row.replaces_revision_id:
                continue
            if other.effective_from <= pack.effective_to and pack.effective_from <= other.effective_to:
                issues.append(
                    RateIssue(
                        section="rates",
                        code="DATES_OVERLAP",
                        message=(
                            f"These dates overlap revision {other.revision_number} "
                            f"({other.effective_from:%d %b %Y} to {other.effective_to:%d %b %Y})."
                        ),
                    )
                )
        return issues
