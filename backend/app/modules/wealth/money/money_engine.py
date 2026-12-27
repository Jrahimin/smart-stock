"""The only place where the dates and values of My Money are worked out.

Everything follows from two kinds of fact: papers and answers. Nothing worked out here is stored,
so taking an answer back restores every figure exactly. Money ahead never counts as today's.
"""

from collections import defaultdict
from dataclasses import dataclass, field
from datetime import UTC, date, datetime
from decimal import Decimal
from uuid import UUID
from zoneinfo import ZoneInfo

from app.modules.wealth.formulas.financial_formulas import (
    calculate_future_value_annuity,
    calculate_loan_rate,
    calculate_lump_sum_growth,
    calculate_lump_sum_rate,
    calculate_saving_rate,
)
from app.modules.wealth.money.money_schemas import (
    Event,
    Holding,
    HoldingView,
    MoneyFacts,
    ScheduleItem,
    Status,
    Totals,
)
from app.modules.wealth.wealth_calculation_service import add_months, apply_source_tax_to_profit

DHAKA = ZoneInfo("Asia/Dhaka")
CENT = Decimal("0.01")
ANA_PER_BHORI = 16
PUT_AWAY = ("dps", "fdr", "sanchayapatra")
# A last loan payment may differ from the EMI by this much, because lenders round.
LOAN_ROUNDING = Decimal("60")


@dataclass(frozen=True)
class CertificateTerms:
    rate: Decimal | None
    tax: Decimal
    payout_months: int
    months: int


@dataclass(frozen=True)
class Market:
    """Outside prices needed today."""

    gold_per_bhori: dict[str, Decimal] = field(default_factory=dict)
    certificates: dict[UUID, CertificateTerms] = field(default_factory=dict)
    portfolio_value: Decimal | None = None


@dataclass
class Item:
    key: str
    kind: str
    on: date
    amount: Decimal
    status: Status
    assumed: bool = False
    happened_on: date | None = None
    ask_again_on: date | None = None
    own: Decimal = Decimal(0)
    cash: Decimal = Decimal(0)
    last: bool = False
    after: Decimal | None = None

    @property
    def day(self) -> date:
        return self.happened_on or self.on


@dataclass
class Paper:
    """A holding with everything that follows from it."""

    holding: Holding
    events: dict[str, Event]
    rate: Decimal | None
    tax: Decimal
    gap: int
    months: int | None
    items: list[Item] = field(default_factory=list)
    value: Decimal | None = Decimal(0)
    closed: Event | None = None
    ends_on: date | None = None
    # Own money and profit at the end, before tax.
    gross: Decimal | None = None

    @property
    def is_loan(self) -> bool:
        return self.holding.type == "loan"

    @property
    def payout(self) -> Decimal | None:
        h = self.holding
        if h.type not in ("fdr", "sanchayapatra") or not self.gap or not self.rate or not h.amount:
            return None
        gross = (h.amount * self.rate * self.gap / 1200).quantize(CENT)
        return apply_source_tax_to_profit(gross, self.tax)[0]

    def done(self, kind: str) -> list[Item]:
        return [item for item in self.items if item.kind == kind and item.status == "ok"]

    @property
    def own(self) -> Decimal:
        if self.holding.type == "dps":
            return sum((item.amount for item in self.done("pay")), Decimal(0))
        return self.holding.amount or Decimal(0)

    @property
    def closing_profit(self) -> Decimal:
        return self.closed.amount - self.own if self.closed else Decimal(0)

    @property
    def profit(self) -> Decimal:
        """Everything received beyond the owner's own money."""
        return sum((item.amount for item in self.done("receive")), self.closing_profit)


def dhaka_day(moment: datetime) -> date:
    return moment.astimezone(DHAKA).date()


def _paper(holding: Holding, events: dict[str, Event], market: Market) -> Paper:
    rate, tax, months = holding.annual_rate, holding.tax_rate, holding.months
    gap = {"dps": 1, "loan": 1, "fdr": holding.payout_months}.get(holding.type, 0)
    if terms := market.certificates.get(holding.id):
        rate, tax, gap, months = holding.annual_rate or terms.rate, terms.tax, terms.payout_months, terms.months
    if holding.type == "loan" and rate is None and holding.amount and months:
        rate = calculate_loan_rate(holding.balance or 0, holding.amount, months)
    if holding.promised_total and holding.amount and months:
        if holding.type == "dps":
            rate = calculate_saving_rate(holding.amount, holding.promised_total, months)
        elif holding.type == "fdr" and not gap:
            rate = calculate_lump_sum_rate(holding.amount, holding.promised_total, months)
    return Paper(holding, events, rate, tax, gap, months)


def _status(paper: Paper, key: str, on: date, today: date) -> Status:
    event = paper.events.get(key)
    if event and event.status != "later":
        return event.status
    if on > today:
        return "ahead"
    # Dates older than the paper's entry here were answered as a whole when it was added.
    if on < paper.holding.added_on and not paper.is_loan and key != "mature":
        return "unchecked" if paper.holding.past_unchecked else "ok"
    return "due"


def _item(paper: Paper, key: str, kind: str, on: date, amount: Decimal, today: date) -> Item:
    event, status = paper.events.get(key), _status(paper, key, on, today)
    answered = event is not None and event.status == "ok"
    return Item(
        key=key,
        kind=kind,
        on=on,
        amount=(event.amount if answered else amount).quantize(CENT),
        status=status,
        assumed=status == "ok" and not answered,
        happened_on=event.happened_on if answered else on if status == "ok" else None,
        ask_again_on=event.happened_on if event and event.status == "later" else None,
    )


def _dps(paper: Paper, today: date) -> None:
    h = paper.holding
    if h.start_on is None:
        return
    # Without a term, show the year ahead.
    count = paper.months
    if count is None:
        count = max(12, (today.year - h.start_on.year) * 12 + today.month - h.start_on.month + 12)
    saved = Decimal(0)
    for k in range(1, count + 1):
        item = _item(paper, f"pay:{k}", "pay", add_months(h.start_on, k - 1), h.amount, today)
        saved += item.amount if item.status in ("ok", "ahead") else 0
        item.after = saved
        paper.items.append(item)


def _dps_end(paper: Paper) -> tuple[Decimal, Decimal]:
    """Own money and profit after tax when every open instalment is paid. Missed ones earn nothing."""
    h, count = paper.holding, paper.months
    own, gross = Decimal(0), calculate_future_value_annuity(
        h.amount, paper.rate or 0, Decimal(count) / 12
    )
    for k, item in enumerate(paper.items, start=1):
        paid = Decimal(0) if item.status == "no" else item.amount
        own += paid
        if paid != h.amount:
            gross += calculate_lump_sum_growth(
                paid - h.amount, paper.rate or 0, Decimal(count - k) / 12, compounding_periods_per_year=12
            )
    paper.gross = gross
    return own, apply_source_tax_to_profit(gross - own, paper.tax)[0]


def _lump(paper: Paper, today: date) -> tuple[Decimal, Decimal]:
    """Regular payouts, then own money and the profit that comes with it at the end."""
    h, months = paper.holding, paper.months
    if paper.gap:
        for k in range(1, months // paper.gap + 1):
            on = add_months(h.start_on, paper.gap * k)
            paper.items.append(_item(paper, f"receive:{k}", "receive", on, paper.payout or Decimal(0), today))
        return h.amount, Decimal(0)
    if not paper.rate:
        return h.amount, Decimal(0)
    if h.type == "sanchayapatra":
        gross = (h.amount * paper.rate / 100 * months / 12).quantize(CENT)
    else:
        gross = calculate_lump_sum_growth(h.amount, paper.rate, Decimal(months) / 12) - h.amount
    paper.gross = h.amount + gross
    return h.amount, apply_source_tax_to_profit(gross, paper.tax)[0]


def _loan(paper: Paper, today: date) -> None:
    """A loan runs until it is paid: a missed EMI adds one, extra money removes some."""
    h = paper.holding
    left_now = left_plan = h.balance or Decimal(0)
    changes = sorted(
        (e for k, e in paper.events.items() if k.startswith(("extra:", "adjust:"))),
        key=lambda e: e.happened_on,
    )

    def apply_changes(until: date) -> None:
        nonlocal left_now, left_plan
        while changes and changes[0].happened_on <= until:
            change = changes.pop(0)
            # An adjustment stores what is really left; extra money lowers it.
            for_now = change.amount if change.key.startswith("adjust:") else left_now - change.amount
            left_plan += for_now - left_now
            left_now = for_now

    known = paper.rate is not None and bool(h.amount)
    if h.amount and h.start_on:
        month_rate = (paper.rate or Decimal(0)) / 1200
        # Without a rate the end is unknown, so show one year of payments.
        for k in range(1, 481 if known else 13):
            on = add_months(h.start_on, k - 1)
            apply_changes(on)
            if known and left_plan < LOAN_ROUNDING:
                break
            due = left_plan * (1 + month_rate)
            if known and due - h.amount >= left_plan:
                break  # The EMI does not even cover the interest.
            item = _item(paper, f"pay:{k}", "pay", on, min(due, h.amount) if known else h.amount, today)
            if known:
                left_plan = due - (0 if item.status == "no" else item.amount)
                if item.status in ("ok", "no"):
                    left_now = left_now * (1 + month_rate) - (item.amount if item.status == "ok" else 0)
                if left_plan < LOAN_ROUNDING:
                    left_plan = Decimal(0)
                    item.last = True
                    paper.ends_on = on
                item.after = left_plan.quantize(CENT)
            paper.items.append(item)
    apply_changes(date.max)
    paper.value = max(left_now, Decimal(0)).quantize(CENT)
    if paper.value < LOAN_ROUNDING and h.balance:
        paper.value = Decimal(0)


def _schedule(paper: Paper, today: date) -> None:
    h = paper.holding
    if h.type == "loan":
        return _loan(paper, today)
    if h.type not in PUT_AWAY:
        return
    if h.type == "dps":
        _dps(paper, today)
    if h.start_on and paper.months:
        own, profit = _dps_end(paper) if h.type == "dps" else _lump(paper, today)
        paper.ends_on = add_months(h.start_on, paper.months)
        item = _item(paper, "mature", "mature", paper.ends_on, own + profit, today)
        item.own = own
        paper.items.append(item)
    paper.closed = next(
        (e for k in ("mature", "closed") if (e := paper.events.get(k)) and e.status == "ok"), None
    )
    if paper.closed:
        paper.items = [item for item in paper.items if item.kind != "mature" and item.on <= paper.closed.happened_on]
    paper.value = Decimal(0) if paper.closed else paper.own


def _cash_effect(kind: str, amount: Decimal) -> Decimal:
    return amount if kind in ("receive", "mature", "closed") else -amount


def _move_cash(papers: list[Paper], cash: Paper) -> None:
    """Cash is the last checked figure, plus what was answered about later days."""
    checked = cash.holding.checked_at or datetime.min.replace(tzinfo=UTC)
    checked_on = dhaka_day(checked) if cash.holding.checked_at else date.min

    def counts(event: Event) -> bool:
        return event.happened_on > checked_on or (
            event.happened_on == checked_on and event.recorded_at > checked
        )

    moved = Decimal(0)
    for paper in papers:
        items = {item.key: item for item in paper.items}
        for key, event in paper.events.items():
            if event.status != "ok" or key.startswith("adjust:") or not counts(event):
                continue
            item = items.get(key)
            # Dates from before the paper was added here were part of the cash already.
            if item and item.on < paper.holding.added_on:
                continue
            effect = _cash_effect(item.kind if item else key.split(":")[0], event.amount)
            moved += effect
            if item:
                item.cash = effect
    cash.value = (cash.holding.amount or Decimal(0)) + moved


def build_papers(facts: MoneyFacts, market: Market, today: date) -> list[Paper]:
    answers: dict[UUID, dict[str, Event]] = defaultdict(dict)
    for event in facts.events:
        answers[event.holding_id][event.key] = event
    papers = [_paper(holding, answers[holding.id], market) for holding in facts.holdings]
    for paper in papers:
        h = paper.holding
        _schedule(paper, today)
        if h.type == "gold":
            price = market.gold_per_bhori.get(h.gold_purity)
            paper.value = (price * h.gold_ana / ANA_PER_BHORI).quantize(CENT) if price else None
        elif h.type == "stock" and h.from_portfolio:
            paper.value = market.portfolio_value or Decimal(0)
        elif h.type in ("stock", "property", "other"):
            paper.value = h.amount
    for paper in papers:
        if paper.holding.type == "cash":
            _move_cash(papers, paper)
    return papers


def _renewal(paper: Paper, today: date) -> date | None:
    """When the current term began, if the bank kept renewing an FDR after its first end."""
    if paper.holding.type != "fdr" or paper.closed or not paper.ends_on or paper.ends_on > today:
        return None
    start, terms = paper.holding.start_on, 1
    while add_months(start, paper.months * (terms + 1)) <= today:
        terms += 1
    return add_months(start, paper.months * terms)


def _missing(paper: Paper) -> str | None:
    h = paper.holding
    if paper.closed:
        return None
    if h.type == "gold":
        return "price" if paper.value is None else None
    if h.type == "loan":
        if not h.amount:
            return None  # A loan without a fixed EMI has no dates.
        return "start" if not h.start_on else "months" if paper.rate is None else None
    if h.type not in PUT_AWAY:
        return None
    return "start" if not h.start_on else "months" if not paper.months else "rate" if not paper.rate else None


def _number(value: Decimal | None) -> float | None:
    return None if value is None else float(value)


def holding_view(paper: Paper, today: date) -> HoldingView:
    end = next((item for item in paper.items if item.kind == "mature"), None)
    # A rate the owner typed is shown as typed, even when the final amount on the paper is what counts.
    rate = paper.holding.annual_rate if paper.rate else None
    rate = rate if rate is not None else paper.rate
    return HoldingView(
        **paper.holding.model_dump(),
        value=_number(max(paper.value, Decimal(0)) if paper.value is not None else None),
        rate=_number(rate.quantize(CENT) if rate is not None else None),
        gap_months=paper.gap,
        ends_on=paper.ends_on,
        renewal_on=_renewal(paper, today),
        payout=_number(paper.payout),
        expected_own=_number(end.own) if end else None,
        expected_profit=_number(end.amount - end.own) if end and paper.rate else None,
        expected_total=_number(paper.gross) if end and paper.rate else None,
        missing=_missing(paper),
        schedule=[
            ScheduleItem(
                key=item.key,
                kind=item.kind,
                on=item.on,
                amount=float(item.amount),
                own=float(item.own),
                status=item.status,
                assumed=item.assumed,
                happened_on=item.happened_on,
                ask_again_on=item.ask_again_on,
                cash=float(item.cash),
                last=item.last,
                after=_number(item.after),
            )
            for item in paper.items
        ],
        closed_on=paper.closed.happened_on if paper.closed else None,
        profit=_number(paper.profit) if paper.closed else None,
    )


def totals(papers: list[Paper]) -> Totals:
    parts: dict[str, Decimal] = {}
    owe = waiting = Decimal(0)
    short = False
    for paper in papers:
        if paper.closed:
            continue
        kind, value = paper.holding.type, paper.value or Decimal(0)
        if kind == "loan":
            owe += value
            continue
        if kind == "cash" and value < 0:
            short, value = True, Decimal(0)
        part = "put_away" if kind in PUT_AWAY else kind
        parts[part] = parts.get(part, Decimal(0)) + value
        if kind == "dps":
            waiting += sum((item.amount for item in paper.items if item.status == "unchecked"), Decimal(0))
    return Totals(
        have=float(sum(parts.values(), Decimal(0))),
        owe=float(owe),
        parts={key: float(value) for key, value in parts.items()},
        waiting=float(waiting),
        cash_short=short,
    )
