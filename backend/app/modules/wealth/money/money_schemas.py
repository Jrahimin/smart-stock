from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    PlainSerializer,
    StringConstraints,
    model_validator,
)

HoldingType = Literal[
    "dps", "fdr", "sanchayapatra", "loan", "cash", "gold", "stock", "property", "other"
]
CertificateType = Literal[
    "family-savings", "pensioner-savings", "three-month-profit", "five-year-bangladesh"
]
# "later" keeps a date without an answer and only says when to ask again.
EventStatus = Literal["ok", "no", "later"]
Status = Literal["ok", "no", "due", "unchecked", "ahead"]
ScheduleKind = Literal["pay", "receive", "mature"]
# Exact inside, a plain number in JSON.
Number = Annotated[Decimal, PlainSerializer(float, return_type=float, when_used="json")]
Taka = Annotated[Number, Field(ge=0, le=Decimal("1000000000000"), decimal_places=2)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, max_length=40)]
# pay:12, receive:3      one date of the schedule, counted from 1
# mature, closed         the end, as planned or early
# open                   money that left cash to start this paper
# extra:<id>             loan money paid outside the EMIs
# adjust:<id>            the lender's own figure differs; cash does not move
EventKey = Annotated[
    str, StringConstraints(pattern=r"^(pay:\d{1,3}|receive:\d{1,3}|mature|closed|open|(extra|adjust):[a-z0-9]{1,12})$")
]


class Holding(BaseModel):
    """One paper: only what the owner told us. An unknown fact stays empty."""

    model_config = ConfigDict(from_attributes=True, extra="ignore")

    id: UUID
    type: HoldingType
    name: Name = ""
    # DPS and EMI: each payment. FDR and Sanchayapatra: the money put in. Others: today's value.
    amount: Taka | None = None
    # Loan only: what was left when it was added.
    balance: Taka | None = None
    start_on: date | None = None
    start_approx: bool = False
    months: int | None = Field(default=None, ge=1, le=480)
    annual_rate: Number | None = Field(default=None, gt=0, le=60, decimal_places=4)
    # DPS and FDR: the final amount written on the paper, before tax. It goes before the rate.
    promised_total: Taka | None = None
    tax_rate: Number = Field(default=Decimal("10"), ge=0, le=50, decimal_places=2)
    payout_months: Literal[0, 1, 3, 12] = 0
    certificate_type: CertificateType | None = None
    gold_ana: Number | None = Field(default=None, gt=0, le=160000, decimal_places=2)
    gold_purity: Literal["22k", "21k", "18k"] = "22k"
    from_portfolio: bool = False
    # Who holds it: a bank, a broker, a lender or a person.
    institution: Annotated[str, StringConstraints(strip_whitespace=True, max_length=60)] = ""
    # Account, registration, loan, BO or deed number. Private: never in an email or a log.
    account_no: Annotated[str, StringConstraints(strip_whitespace=True, max_length=40)] = ""
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] = ""
    size: Annotated[str, StringConstraints(strip_whitespace=True, max_length=40)] = ""
    # What was paid for it. Loan: how much was borrowed.
    cost: Taka | None = None
    # FDR only. Empty when the owner is not sure.
    auto_renew: bool | None = None
    # A date that changes no figure: bought (gold, property) or due back (other).
    noted_on: date | None = None
    # When a typed value, such as cash, was last checked.
    checked_at: datetime | None = None
    added_on: date
    # True when older dates were added without knowing whether they all went through.
    past_unchecked: bool = False
    renewed_from_id: UUID | None = None
    version: int = Field(default=0, ge=0)

    @model_validator(mode="after")
    def _needed(self) -> "Holding":
        needed = {"loan": self.balance, "gold": self.gold_ana}.get(self.type, self.amount)
        if needed is None and not self.from_portfolio:
            raise ValueError("The amount is missing")
        if self.type == "sanchayapatra" and not self.certificate_type:
            raise ValueError("The certificate type is missing")
        return self


class Event(BaseModel):
    """One answer from the owner about one date."""

    model_config = ConfigDict(from_attributes=True)

    holding_id: UUID
    key: EventKey
    status: EventStatus
    # The day it really happened, or the day to ask again.
    happened_on: date
    amount: Taka = Decimal(0)
    recorded_at: datetime


class EventChange(BaseModel):
    """A new answer. Without a status, the earlier answer is taken back."""

    holding_id: UUID
    key: EventKey
    status: EventStatus | None = None
    happened_on: date | None = None
    amount: Taka = Decimal(0)
    recorded_at: datetime | None = None

    @model_validator(mode="after")
    def _dated(self) -> "EventChange":
        if self.status and (self.happened_on is None or self.recorded_at is None):
            raise ValueError("An answer needs its date")
        return self


class Place(BaseModel):
    on: date
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=24)]


class MoneyFacts(BaseModel):
    holdings: list[Holding] = Field(default_factory=list, max_length=100)
    events: list[Event] = Field(default_factory=list, max_length=5000)
    places: list[Place] = Field(default_factory=list, max_length=12)


class MoneyChange(BaseModel):
    """Everything one action changes. Saved together or not at all."""

    holdings: list[Holding] = Field(default_factory=list, max_length=100)
    events: list[EventChange] = Field(default_factory=list, max_length=5000)
    remove: list[UUID] = Field(default_factory=list, max_length=100)
    places: list[Place] | None = Field(default=None, max_length=12)


class ScheduleItem(BaseModel):
    key: str
    kind: ScheduleKind
    on: date
    amount: float
    # Only for "mature": how much is the owner's own money.
    own: float = 0
    status: Status
    # Older than the paper's entry here, so taken as done without an answer of its own.
    assumed: bool = False
    happened_on: date | None = None
    ask_again_on: date | None = None
    # What this answer changed in cash.
    cash: float = 0
    last: bool = False
    # DPS: saved by then. Loan: left to pay by then.
    after: float | None = None


class HoldingView(Holding):
    value: float | None
    # The rate and payout really used, for example the official certificate rate.
    rate: float | None
    gap_months: int
    ends_on: date | None
    # An FDR past its end: when the latest term began, if the bank renewed it each time.
    renewal_on: date | None = None
    payout: float | None = None
    expected_own: float | None = None
    expected_profit: float | None = None
    # Before tax, the way a bank prints it.
    expected_total: float | None = None
    # The one missing fact that would show the most.
    missing: Literal["start", "months", "rate", "price"] | None = None
    schedule: list[ScheduleItem] = Field(default_factory=list)
    closed_on: date | None = None
    # Finished papers: everything earned, after tax.
    profit: float | None = None


class Totals(BaseModel):
    have: float
    owe: float
    parts: dict[str, float]
    # DPS money from older dates that still wait for an answer.
    waiting: float
    # True when confirmed payments add up to more than the cash that was entered.
    cash_short: bool


class Milestone(BaseModel):
    on: date
    kind: Literal["first", "lakh", "half", "opened", "renewed", "half_loan", "extra", "finished"]
    holding_id: UUID
    value: float = 0


class NextMilestone(Milestone):
    payments_left: int


class YearBook(BaseModel):
    year: int
    # Amounts hold every date taken as done; "before" is the assumed part of them.
    saved: float
    saved_before: float
    payouts: float
    payouts_before: float
    # Counts keep what the owner confirmed apart from what was assumed.
    saved_count: int
    saved_count_before: int
    # Months, 1 to 12, with at least one confirmed instalment, and those with only assumed ones.
    saved_months: list[int]
    saved_months_before: list[int]
    payout_count: int
    payout_count_before: int
    matured_profit: float
    finished: list[UUID]
    emi: float
    emi_count: int
    loan_start: float | None
    loan_end: float | None
    # Confirmed dates only.
    stamps: int


class Journey(BaseModel):
    since: date
    # Everything received beyond the owner's own money, after tax.
    profit: float
    next: NextMilestone | None
    days: list[Milestone]
    years: list[YearBook]


class GoldPrice(BaseModel):
    purity: str
    per_bhori: float
    at: datetime | None
    stale: bool


class MoneyView(BaseModel):
    today: date
    holdings: list[HoldingView]
    finished: list[HoldingView]
    events: list[Event]
    places: list[Place]
    totals: Totals
    journey: Journey | None
    gold: list[GoldPrice] = Field(default_factory=list)


class AccountMoneyView(MoneyView):
    emails: bool | None


class EmailChoice(BaseModel):
    enabled: bool


class EmailStop(BaseModel):
    token: str = Field(min_length=16, max_length=600)
