from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from .calculator import CertificateResult
from .rate_pack import CertificateKey, RateIssue, RatePack, RateSource

RateState = Literal["current", "expired", "outdated", "missing"]
RevisionStatus = Literal["draft", "published", "superseded", "discarded"]


class PublicCertificate(BaseModel):
    key: CertificateKey
    name_bn: str
    name_en: str
    audience_bn: str
    audience_en: str
    buyers_bn: str
    buyers_en: str
    tenure_years: int
    payout_months: int | None
    # Full-term yearly rate for the first amount step.
    card_rate: Decimal
    minimum_amount: Decimal
    single_limit: Decimal
    joint_limit: Decimal | None
    # Result for the page's opening amount, so the first view and card taps need no extra request.
    example: CertificateResult | None


class PublicRates(BaseModel):
    state: RateState
    as_of: date
    revision_id: UUID | None = None
    effective_from: date | None = None
    effective_to: date | None = None
    source: RateSource | None = None
    # The card rates hold up to this amount.
    first_slab_limit: Decimal | None = None
    combined_limit_single: Decimal | None = None
    combined_limit_joint: Decimal | None = None
    earliest_purchase_date: date | None = None
    example_principal: Decimal
    certificates: list[PublicCertificate] = Field(default_factory=list)


class CalculateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    certificate_type: CertificateKey
    principal: Decimal = Field(gt=0, le=Decimal("1000000000000"))
    purchase_date: date | None = None
    joint: bool = False
    # Certificates already owned: all kinds together, and this kind alone.
    held_total: Decimal = Field(default=Decimal(0), ge=0, le=Decimal("1000000000000"))
    held_same: Decimal = Field(default=Decimal(0), ge=0, le=Decimal("1000000000000"))


class CalculateResponse(CertificateResult):
    revision_id: UUID
    rate_state: Literal["current", "expired", "past"]
    effective_from: date
    effective_to: date
    purchase_date: date


class RevisionSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    revision_number: int
    status: RevisionStatus
    effective_from: date
    effective_to: date
    edit_version: int
    content_hash: str
    created_at: datetime
    updated_at: datetime
    published_at: datetime | None
    change_reason: str | None
    discard_reason: str | None
    copied_from_revision_id: UUID | None
    replaces_revision_id: UUID | None


class RevisionDetail(RevisionSummary):
    # None when an old row no longer matches the current shape.
    rules: RatePack | None


class RevisionOverview(BaseModel):
    today: date
    state: RateState
    active_revision_id: UUID | None
    days_left: int | None
    revisions: list[RevisionSummary]


class CreateDraft(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # "correct" fixes a published period; "next" starts the period after the latest one.
    mode: Literal["correct", "next"]
    revision_id: UUID | None = None


class SaveDraft(BaseModel):
    model_config = ConfigDict(extra="forbid")

    edit_version: int = Field(gt=0)
    rules: RatePack


class _Reason(BaseModel):
    model_config = ConfigDict(extra="forbid")

    edit_version: int = Field(gt=0)
    content_hash: str = Field(pattern=r"^[a-f0-9]{64}$")
    reason: str = Field(max_length=500)

    @field_validator("reason")
    @classmethod
    def _not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Write a short reason")
        return value.strip()


class DiscardDraft(_Reason):
    pass


class PublishDraft(_Reason):
    compared_with_notice: Literal[True]
    acknowledge_warnings: bool = False


class PreviewRow(BaseModel):
    certificate_type: CertificateKey
    name: str
    before: CertificateResult | None
    after: CertificateResult | None


class PreviewResult(BaseModel):
    revision_id: UUID
    edit_version: int
    content_hash: str
    principal: Decimal
    blockers: list[RateIssue]
    warnings: list[RateIssue]
    rows: list[PreviewRow]
