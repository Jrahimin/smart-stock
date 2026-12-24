"""The admin-managed rules for savings certificates: one pack covers one period of purchase dates."""

from datetime import date, timedelta
from decimal import Decimal
from hashlib import sha256
from json import dumps
from typing import Literal
from urllib.parse import urlsplit

from pydantic import BaseModel, ConfigDict, Field, model_validator

SCHEMA_VERSION = 1
MAX_RATE = Decimal("20")
CHECK_VALID_DAYS = 30
RATE_MOVE_WARNING = Decimal("1")
# National Savings publishes its signed notices on the government's own storage.
OFFICIAL_STORAGE_HOST = "objectstorage.ap-dcc-gazipur-1.oraclecloud15.com"

CertificateKey = Literal[
    "family-savings", "pensioner-savings", "three-month-profit", "five-year-bangladesh"
]
CERTIFICATE_KEYS: tuple[CertificateKey, ...] = (
    "family-savings",
    "pensioner-savings",
    "three-month-profit",
    "five-year-bangladesh",
)
SlabMethod = Literal["whole", "excess", "unconfirmed"]
Money = Decimal


class _Model(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class RateSource(_Model):
    notice_number: str = Field(default="", max_length=120)
    notice_date: date | None = None
    url: str = Field(default="", max_length=600)
    checked_on: date | None = None


class Certificate(_Model):
    key: CertificateKey
    enabled: bool = True
    name_bn: str = Field(default="", max_length=80)
    name_en: str = Field(default="", max_length=80)
    # Card text, for example "নারী, ৬৫+".
    audience_bn: str = Field(default="", max_length=40)
    audience_en: str = Field(default="", max_length=40)
    buyers_bn: str = Field(default="", max_length=300)
    buyers_en: str = Field(default="", max_length=300)
    tenure_years: int = Field(ge=1, le=10)
    # None means all profit is paid once, when the certificate is cashed in.
    payout_months: Literal[1, 3, 12] | None
    # rates[slab][year - 1], yearly profit in percent.
    rates: list[list[Decimal | None]]
    minimum_amount: Money = Field(gt=0, le=Decimal("1000000000"))
    single_limit: Money = Field(gt=0, le=Decimal("1000000000"))
    joint_limit: Money | None = Field(default=None, gt=0, le=Decimal("1000000000"))
    counts_toward_combined_limit: bool = True
    tax_rate: Decimal = Field(ge=0, le=50)
    # No tax while all certificates of this kind together stay at or below this amount.
    tax_free_total: Money | None = Field(default=None, gt=0, le=Decimal("1000000000"))


class RatePack(_Model):
    schema_version: Literal[1] = SCHEMA_VERSION
    effective_from: date
    effective_to: date
    source: RateSource
    # Upper limit of every slab except the last, which has none.
    slab_limits: list[Money] = Field(max_length=3)
    slab_method: SlabMethod
    combined_limit_single: Money = Field(gt=0, le=Decimal("1000000000"))
    combined_limit_joint: Money = Field(gt=0, le=Decimal("1000000000"))
    certificates: list[Certificate]

    @model_validator(mode="after")
    def _shape(self) -> "RatePack":
        if self.effective_to < self.effective_from:
            raise ValueError("The end date must not be before the start date")
        if [item.key for item in self.certificates] != list(CERTIFICATE_KEYS):
            raise ValueError("All four certificates must be present, in their usual order")
        if any(limit <= 0 for limit in self.slab_limits) or self.slab_limits != sorted(
            set(self.slab_limits)
        ):
            raise ValueError("Amount steps must rise from low to high")
        # A changed term or number of steps leaves empty boxes to fill in, never a stale shape.
        for item in self.certificates:
            rows = [list(row) for row in item.rates[: len(self.slab_limits) + 1]]
            rows += [[] for _ in range(len(self.slab_limits) + 1 - len(rows))]
            item.rates = [
                (row + [None] * item.tenure_years)[: item.tenure_years] for row in rows
            ]
        return self

    def certificate(self, key: str) -> Certificate:
        return next(item for item in self.certificates if item.key == key)

    def covers(self, day: date) -> bool:
        return self.effective_from <= day <= self.effective_to

    def content_hash(self) -> str:
        return sha256(
            dumps(self.model_dump(mode="json"), sort_keys=True, ensure_ascii=False).encode()
        ).hexdigest()


class RateIssue(BaseModel):
    code: str
    section: Literal["rates", "limits", "tax", "source"]
    message: str
    certificate: CertificateKey | None = None


def is_official_url(url: str) -> bool:
    try:
        parts = urlsplit(url)
        host = (parts.hostname or "").lower()
    except ValueError:
        return False
    if parts.scheme != "https" or parts.username or parts.password:
        return False
    if host.endswith(".gov.bd"):
        return True
    return host == OFFICIAL_STORAGE_HOST and "/office-nationalsavings/" in parts.path


def publish_blockers(pack: RatePack, *, today: date) -> list[RateIssue]:
    """Everything that must be fixed before visitors may see these rates."""
    issues: list[RateIssue] = []

    def add(section, code, message, certificate=None) -> None:
        issues.append(
            RateIssue(section=section, code=code, message=message, certificate=certificate)
        )

    if not any(item.enabled for item in pack.certificates):
        add("rates", "NOTHING_ENABLED", "Show at least one certificate.")
    if pack.combined_limit_joint < pack.combined_limit_single:
        add("limits", "COMBINED_LIMIT", "The joint combined limit is below the single one.")
    for item in pack.certificates:
        name = item.name_en or item.key
        flat = [rate for row in item.rates for rate in row]
        if any(rate is None for rate in flat):
            add("rates", "RATE_MISSING", f"{name}: fill in every year for every amount.", item.key)
        elif any(rate <= 0 or rate > MAX_RATE for rate in flat):
            add("rates", "RATE_RANGE", f"{name}: rates must be above 0 and at most 20.", item.key)
        else:
            if any(row != sorted(row) for row in item.rates):
                add("rates", "RATE_ORDER", f"{name}: a later year pays less than an earlier one.", item.key)
            if any(
                high > low
                for lower, higher in zip(item.rates, item.rates[1:], strict=False)
                for low, high in zip(lower, higher, strict=True)
            ):
                add("rates", "SLAB_ORDER", f"{name}: a higher amount pays a higher rate.", item.key)
        if not all(
            (item.name_bn, item.name_en, item.audience_bn, item.audience_en, item.buyers_bn, item.buyers_en)
        ):
            add("limits", "TEXT_MISSING", f"{name}: fill in the Bangla and English text.", item.key)
        if item.single_limit < item.minimum_amount:
            add("limits", "LIMIT_BELOW_MINIMUM", f"{name}: the limit is below the minimum.", item.key)
        if item.joint_limit is not None and item.joint_limit < item.single_limit:
            add("limits", "JOINT_LIMIT", f"{name}: the joint limit is below the single limit.", item.key)
    source = pack.source
    if not source.notice_number or source.notice_date is None:
        add("source", "NOTICE_MISSING", "Add the notice number and its date.")
    elif source.notice_date > today:
        add("source", "NOTICE_DATE", "The notice date is in the future.")
    if not is_official_url(source.url):
        add("source", "SOURCE_LINK", "Add a secure link on a government website.")
    if source.checked_on is None:
        add("source", "CHECK_MISSING", "Add the date you checked these rates.")
    elif source.checked_on > today:
        add("source", "CHECK_DATE", "The checked date is in the future.")
    elif today - source.checked_on > timedelta(days=CHECK_VALID_DAYS):
        add("source", "CHECK_OLD", "These rates were checked more than 30 days ago. Check them again.")
    return issues


def publish_warnings(pack: RatePack, previous: RatePack | None) -> list[RateIssue]:
    """Unusual but allowed. The person publishing must say they have seen these."""
    issues: list[RateIssue] = []
    if pack.slab_limits and pack.slab_method == "unconfirmed":
        issues.append(
            RateIssue(
                section="rates",
                code="SLAB_METHOD",
                message="It is not confirmed how larger amounts are paid. Visitors will see the lower result, marked “at least”.",
            )
        )
    if previous is None:
        return issues
    for item in pack.certificates:
        before = previous.certificate(item.key)
        old, new = _last_rate(before), _last_rate(item)
        if old is not None and new is not None and abs(new - old) > RATE_MOVE_WARNING:
            issues.append(
                RateIssue(
                    section="rates",
                    code="RATE_MOVE",
                    certificate=item.key,
                    message=f"{item.name_en or item.key}: the full-term rate moves from {old}% to {new}%.",
                )
            )
    return issues


def _last_rate(item: Certificate) -> Decimal | None:
    return item.rates[0][-1] if item.rates and item.rates[0] else None
