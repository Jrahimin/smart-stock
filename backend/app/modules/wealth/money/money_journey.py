"""Looking back: worked out from dates already done, confirmed or older than the entry, of papers still open and papers finished."""

from datetime import date
from decimal import Decimal

from app.modules.wealth.money.money_engine import PUT_AWAY, Item, Paper
from app.modules.wealth.money.money_schemas import (
    Journey,
    Milestone,
    NextMilestone,
    YearBook,
)

LAKH = Decimal(100_000)


def _dps_marks(paper: Paper) -> list[tuple[str, Item, Decimal]]:
    """Every full lakh of own money, and the half-way instalment."""
    marks, saved, lakhs = [], Decimal(0), 1
    for k, item in enumerate((i for i in paper.items if i.kind == "pay"), start=1):
        if item.status != "no":
            saved += item.amount
        while saved >= lakhs * LAKH:
            marks.append(("lakh", item, lakhs * LAKH))
            lakhs += 1
        if paper.months and paper.months >= 4 and k == paper.months // 2:
            marks.append(("half", item, saved))
    return marks


def _days(paper: Paper) -> list[Milestone]:
    h, found = paper.holding, []

    def add(on: date, kind: str, value: Decimal = Decimal(0)) -> None:
        found.append(Milestone(on=on, kind=kind, holding_id=h.id, value=float(value)))

    if h.type == "dps":
        if first := next(iter(paper.done("pay")), None):
            add(first.day, "first")
        for kind, item, value in _dps_marks(paper):
            if item.status == "ok":
                add(item.day, kind, value)
    elif h.type in PUT_AWAY and h.start_on:
        add(h.start_on, "renewed" if h.renewed_from_id else "opened")
    elif paper.is_loan:
        paid = paper.done("pay")
        if h.months and h.months >= 4 and len(paid) >= (h.months + 1) // 2:
            add(paid[(h.months + 1) // 2 - 1].day, "half_loan")
        for key, event in paper.events.items():
            if key.startswith("extra:"):
                add(event.happened_on, "extra", event.amount)
    if paper.closed:
        add(paper.closed.happened_on, "finished", paper.profit)
    return found


def _next(papers: list[Paper]) -> NextMilestone | None:
    options = []
    for paper in papers:
        if paper.holding.type != "dps" or paper.closed:
            continue
        ahead = [i for i in paper.items if i.kind == "pay" and i.status not in ("ok", "no")]
        for kind, item, value in _dps_marks(paper):
            if item.status == "ahead" and value:
                options.append(
                    NextMilestone(
                        on=item.on,
                        kind=kind,
                        holding_id=paper.holding.id,
                        value=float(value),
                        payments_left=sum(1 for i in ahead if i.on <= item.on),
                    )
                )
    return min(options, key=lambda option: option.on, default=None)


def _total(items: list[Item]) -> float:
    return float(sum((item.amount for item in items), Decimal(0)))


def _year(papers: list[Paper], year: int) -> YearBook:
    book = YearBook(
        year=year, saved=0, saved_before=0, payouts=0, payouts_before=0,
        saved_count=0, saved_count_before=0, saved_months=[], saved_months_before=[],
        payout_count=0, payout_count_before=0,
        matured_profit=0, finished=[], emi=0, emi_count=0, loan_start=None, loan_end=None, stamps=0,
    )
    months: set[int] = set()
    months_before: set[int] = set()
    for paper in papers:
        paid = [i for i in paper.done("pay") if i.day.year == year]
        amount = _total(paid)
        if paper.is_loan:
            book.emi += amount
            book.emi_count += len(paid)
            if paid and paid[-1].after is not None:
                owed = paid[0].after + paid[0].amount
                book.loan_start = (book.loan_start or 0) + float(owed)
                book.loan_end = (book.loan_end or 0) + float(paid[-1].after)
        else:
            book.saved += amount
            before = [i for i in paid if i.assumed]
            book.saved_before += _total(before)
            book.saved_count += len(paid) - len(before)
            book.saved_count_before += len(before)
            months.update(i.day.month for i in paid if not i.assumed)
            months_before.update(i.day.month for i in before)
        received = [i for i in paper.done("receive") if i.day.year == year]
        before = [i for i in received if i.assumed]
        book.payouts += _total(received)
        book.payouts_before += _total(before)
        book.payout_count += len(received) - len(before)
        book.payout_count_before += len(before)
        if paper.closed and paper.closed.happened_on.year == year:
            book.finished.append(paper.holding.id)
            book.matured_profit += float(paper.closing_profit)
    book.saved_months = sorted(months)
    book.saved_months_before = sorted(months_before - months)
    book.stamps = book.saved_count + book.payout_count + book.emi_count + len(book.finished)
    return book


def build_journey(papers: list[Paper], today: date) -> Journey | None:
    dated = [p for p in papers if p.holding.start_on and p.holding.start_on <= today]
    if not dated:
        return None
    since = min(p.holding.start_on for p in dated)
    return Journey(
        since=since,
        profit=float(sum((p.profit for p in papers if not p.is_loan), Decimal(0))),
        next=_next(papers),
        days=sorted((day for p in papers for day in _days(p) if day.on <= today), key=lambda d: d.on, reverse=True),
        years=[
            book
            for y in range(today.year, since.year - 1, -1)
            if (book := _year(papers, y)).stamps or book.saved_count_before or book.payout_count_before
        ],
    )
