import asyncio
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from types import SimpleNamespace
from uuid import UUID, uuid4

import pytest

from app.modules.wealth.formulas.financial_formulas import (
    calculate_emi,
    calculate_future_value_annuity,
    calculate_loan_rate,
)
from app.jobs.money_email_scheduler import deliver_money_emails
from app.modules.wealth.money.money_email_token import create_stop_token, read_stop_token
from app.modules.wealth.money.money_emails import compose, messages_for
from app.modules.wealth.money.money_engine import (
    CertificateTerms,
    Market,
    build_papers,
    holding_view,
    totals,
)
from app.modules.wealth.money.money_journey import build_journey
from app.modules.wealth.money.money_schemas import Event, Holding, MoneyChange, MoneyFacts
from app.modules.wealth.money.money_service import MoneyConflict, MoneyService
from app.modules.wealth.sanchayapatra.starter import STARTER_PACK

ADDED = date(2026, 12, 26)
CHECKED = datetime(2026, 12, 26, 6, tzinfo=UTC)
DPS, FDR, SP, LOAN, CASH, GOLD = (UUID(int=n) for n in range(1, 7))


def paper(id: UUID, type: str, **facts) -> Holding:
    return Holding(id=id, type=type, **{"added_on": ADDED, **facts})


def household() -> list[Holding]:
    """The worked example of the plan."""
    return [
        paper(DPS, "dps", amount=5000, start_on=date(2024, 1, 1), months=60, annual_rate=9),
        paper(FDR, "fdr", amount=300000, start_on=date(2026, 2, 22), months=12, annual_rate=9),
        paper(SP, "sanchayapatra", amount=200000, start_on=date(2025, 7, 10), certificate_type="three-month-profit"),
        paper(LOAN, "loan", balance=210000, amount=9885, months=24, start_on=date(2027, 1, 5)),
        paper(CASH, "cash", amount=85000, checked_at=CHECKED),
        paper(GOLD, "gold", gold_ana=16),
    ]


MARKET = Market(
    gold_per_bhori={"22k": Decimal("202079")},
    certificates={SP: CertificateTerms(Decimal("11.82"), Decimal(10), 3, 36)},
)


def said(id: UUID, key: str, on: date, amount=0, status="ok", at: datetime | None = None) -> Event:
    return Event(
        holding_id=id, key=key, status=status, happened_on=on, amount=amount,
        recorded_at=at or datetime(on.year, on.month, on.day, 12, tzinfo=UTC),
    )


def look(today: date, *events: Event, holdings: list[Holding] | None = None):
    papers = build_papers(MoneyFacts(holdings=holdings or household(), events=list(events)), MARKET, today)
    return SimpleNamespace(
        papers=papers,
        totals=totals(papers),
        view={p.holding.id: holding_view(p, today) for p in papers},
        journey=build_journey(papers, today),
    )


def schedule(seen, id: UUID, key: str):
    return next(item for item in seen.view[id].schedule if item.key == key)


def test_the_worked_example():
    seen = look(ADDED)
    assert seen.totals.have == 967079 == sum(seen.totals.parts.values())
    assert seen.totals.owe == 210000
    dps = seen.view[DPS]
    assert dps.value == 180000
    assert round(dps.expected_own + dps.expected_profit) == 369409
    assert dps.ends_on == date(2029, 1, 1)
    assert seen.view[FDR].expected_profit == 24300
    assert seen.view[SP].payout == 5319
    assert seen.view[LOAN].ends_on == date(2028, 12, 5)
    assert seen.view[LOAN].rate == pytest.approx(12, abs=0.02)


def test_nothing_counts_until_the_owner_says_so():
    later = look(date(2027, 4, 8))
    assert later.totals.have == 967079 and later.totals.owe == 210000
    assert {i.status for p in later.papers for i in p.items if ADDED < i.on <= date(2027, 4, 8)} == {"due"}


def test_an_instalment_moves_cash_into_the_dps_and_taking_it_back_restores_both():
    today = date(2027, 1, 12)
    seen = look(today, said(DPS, "pay:37", date(2027, 1, 1), 5000))
    assert seen.view[DPS].value == 185000 and seen.view[CASH].value == 80000
    assert seen.totals.have == look(today).totals.have
    assert schedule(seen, DPS, "pay:37").cash == -5000


def test_cash_checked_after_the_day_already_includes_it():
    holdings = household()
    holdings[4] = paper(CASH, "cash", amount=70000, checked_at=datetime(2027, 1, 12, 6, tzinfo=UTC))
    old = look(date(2027, 1, 12), said(DPS, "pay:37", date(2027, 1, 1), 5000), holdings=holdings)
    assert old.view[CASH].value == 70000
    same_day = date(2027, 1, 12)
    before = said(LOAN, "pay:1", same_day, 9885, at=datetime(2027, 1, 12, 5, tzinfo=UTC))
    after = said(LOAN, "pay:1", same_day, 9885, at=datetime(2027, 1, 12, 7, tzinfo=UTC))
    assert look(same_day, before, holdings=holdings).view[CASH].value == 70000
    assert look(same_day, after, holdings=holdings).view[CASH].value == 60115


def test_unsure_older_dates_wait_and_never_touch_cash():
    holdings = household()
    holdings[0] = holdings[0].model_copy(update={"past_unchecked": True})
    seen = look(ADDED, holdings=holdings)
    assert seen.view[DPS].value == 0 and seen.totals.waiting == 180000
    seen = look(ADDED, said(DPS, "pay:36", date(2026, 12, 27), 5000), holdings=holdings)
    assert seen.view[DPS].value == 5000 and seen.view[CASH].value == 85000


@pytest.mark.parametrize("kept", [0, 137000, 300000, 324300])
def test_any_part_can_go_back_in_at_maturity(kept):
    day = date(2027, 2, 25)
    new = uuid4()
    holdings = household()
    if kept:
        holdings.append(
            paper(new, "fdr", amount=kept, start_on=day, months=12, annual_rate=9, added_on=day, renewed_from_id=FDR)
        )
    events = [said(FDR, "mature", day, 324300)] + ([said(new, "open", day, kept)] if kept else [])
    seen = look(day, *events, holdings=holdings)
    assert seen.totals.have == 967079 + 24300
    assert seen.view[CASH].value == 85000 + 324300 - kept
    assert seen.view[FDR].profit == 24300 and seen.view[FDR].closed_on == day
    assert not kept or seen.view[new].schedule[-1].on == date(2028, 2, 25)


def test_a_bank_may_pay_less_than_was_put_in():
    seen = look(date(2027, 3, 1), said(FDR, "closed", date(2027, 3, 1), 290000))
    assert seen.view[FDR].profit == -10000


def test_a_missed_emi_adds_one_and_extra_money_shortens_the_loan():
    today, first = date(2027, 1, 12), date(2027, 1, 5)
    paid = look(today, said(LOAN, "pay:1", first, 9885))
    missed = look(today, said(LOAN, "pay:1", first, status="no"))
    assert paid.view[LOAN].value == pytest.approx(202215, abs=5)
    assert missed.view[LOAN].value > 210000 and missed.view[LOAN].ends_on > paid.view[LOAN].ends_on
    extra = look(today, said(LOAN, "pay:1", first, 9885), said(LOAN, "extra:a", today, 50000))
    assert extra.view[LOAN].value == paid.view[LOAN].value - 50000
    assert extra.view[LOAN].ends_on < paid.view[LOAN].ends_on
    assert extra.view[CASH].value == paid.view[CASH].value - 50000
    fixed = look(today, said(LOAN, "pay:1", first, 9885), said(LOAN, "adjust:a", today, 201000))
    assert fixed.view[LOAN].value == 201000 and fixed.view[CASH].value == paid.view[CASH].value


def test_a_missed_instalment_earns_nothing():
    today = date(2027, 1, 12)
    full, missed = look(today).view[DPS], look(today, said(DPS, "pay:37", today, status="no")).view[DPS]
    assert missed.expected_own == full.expected_own - 5000
    assert missed.expected_profit < full.expected_profit


def test_missing_facts_are_shown_not_guessed():
    seen = look(
        ADDED,
        holdings=[
            paper(DPS, "dps", amount=2000),
            paper(FDR, "fdr", amount=100000, start_on=date(2026, 5, 1), months=12),
            paper(LOAN, "loan", balance=40000),
            paper(GOLD, "gold", gold_ana=8, gold_purity="18k"),
        ],
    )
    assert [seen.view[i].missing for i in (DPS, FDR, LOAN, GOLD)] == ["start", "rate", None, "price"]
    assert seen.view[FDR].expected_profit is None and seen.view[GOLD].value is None
    assert seen.totals.have == 100000 and seen.totals.owe == 40000


def test_a_loan_asks_for_one_missing_fact_at_a_time():
    facts = {"balance": 210000}
    asked = []
    for more in ({}, {"amount": 9885}, {"start_on": date(2027, 1, 5)}, {"months": 24}):
        facts |= more
        asked.append(look(ADDED, holdings=[paper(LOAN, "loan", **facts)]).view[LOAN].missing)
    assert asked == [None, "start", "months", None]


def test_an_fdr_can_pay_once_a_year():
    fdr = paper(FDR, "fdr", amount=300000, start_on=date(2026, 2, 22), months=36, annual_rate=9, payout_months=12)
    dates = [i.on for i in look(ADDED, holdings=[fdr]).view[FDR].schedule if i.kind == "receive"]
    assert dates[:2] == [date(2027, 2, 22), date(2028, 2, 22)]


def test_an_fdr_past_its_end_says_when_the_bank_last_renewed_it():
    def renewal(today, *events, **facts):
        fdr = paper(FDR, "fdr", **{"amount": 100000, "start_on": date(2024, 3, 10), "months": 3, "annual_rate": 9, **facts})
        return look(today, *events, holdings=[fdr]).view[FDR].renewal_on

    assert renewal(ADDED) == date(2026, 12, 10)
    assert renewal(date(2024, 6, 9)) is None and renewal(date(2024, 6, 10)) == date(2024, 6, 10)
    assert renewal(ADDED, months=36) is None
    assert renewal(ADDED, said(FDR, "mature", ADDED, 101960)) is None
    assert renewal(date(2026, 2, 28), start_on=date(2025, 8, 31)) == date(2026, 2, 28)


def test_a_dps_can_use_the_final_amount_on_the_paper():
    facts = {"amount": 5000, "start_on": date(2024, 1, 1), "months": 60}
    gross = calculate_future_value_annuity(5000, 9, 5)
    by_rate = look(ADDED, holdings=[paper(DPS, "dps", annual_rate=9, **facts)]).view[DPS]
    by_total = look(ADDED, holdings=[paper(DPS, "dps", promised_total=gross, **facts)]).view[DPS]
    assert by_total.expected_profit == pytest.approx(by_rate.expected_profit, abs=0.05)
    assert by_total.rate == 9 and by_total.missing is None and by_total.annual_rate is None
    low = look(ADDED, holdings=[paper(DPS, "dps", promised_total=300000, **facts)]).view[DPS]
    assert low.missing == "rate" and low.expected_profit is None


def test_an_fdr_can_use_the_final_amount_on_the_paper():
    facts = {"amount": 300000, "start_on": date(2026, 2, 22), "months": 12}

    def end(**more):
        return look(ADDED, holdings=[paper(FDR, "fdr", **facts, **more)]).view[FDR]

    assert end(annual_rate=9).expected_total == 327000
    assert end(promised_total=327000).expected_profit == pytest.approx(24300, abs=0.05)
    # The printed amount counts, and the typed rate is still shown as typed.
    both = end(promised_total=326500, annual_rate=9)
    assert both.expected_total == pytest.approx(326500, abs=0.05) and both.rate == 9
    assert end(promised_total=290000).missing == "rate"
    # With profit paid along the way only the own money comes at the end.
    assert end(promised_total=327000, annual_rate=9, payout_months=3).expected_total is None


def test_details_are_kept_and_change_no_figure(service):
    facts = {"institution": " City Bank ", "account_no": "4311204417736", "note": "Nominee", "auto_renew": True}
    gold = paper(GOLD, "gold", gold_ana=16, cost=150000, noted_on=date(2020, 5, 1))
    me, fdr = uuid4(), household()[1].model_copy(update=Holding(**{**household()[1].model_dump(), **facts}).model_dump())
    saved = asyncio.run(service.apply(me, MoneyChange(holdings=[fdr, gold])))
    seen = {h.id: h for h in saved.holdings}
    assert (seen[FDR].institution, seen[FDR].account_no, seen[FDR].auto_renew) == ("City Bank", "4311204417736", True)
    assert seen[GOLD].cost == 150000 and seen[GOLD].noted_on == date(2020, 5, 1)
    assert seen[FDR].expected_profit == 24300 and saved.journey.since == date(2026, 2, 22)


def test_a_start_on_the_31st_works_in_february():
    fdr = paper(FDR, "fdr", amount=100000, start_on=date(2026, 1, 31), months=1, annual_rate=9)
    assert look(ADDED, holdings=[fdr]).view[FDR].ends_on == date(2026, 2, 28)


@pytest.mark.parametrize("months", [1, 7, 11, 37, 59, 60, 119, 180])
def test_the_dps_matches_the_calculator_for_every_term(months):
    dps = paper(DPS, "dps", amount=5000, start_on=date(2027, 1, 1), months=months, annual_rate=9)
    seen = look(ADDED, holdings=[dps]).view[DPS]
    exact = sum(Decimal(5000) * (1 + Decimal(9) / 1200) ** k for k in range(months))
    assert calculate_future_value_annuity(5000, 9, Decimal(months) / 12) == pytest.approx(exact, abs=Decimal("0.02"))
    assert seen.expected_profit == pytest.approx(float((exact - 5000 * months) * Decimal("0.9")), abs=0.03)


def test_the_loan_rate_undoes_the_emi():
    assert calculate_loan_rate(500000, calculate_emi(500000, 13, 36), 36) == pytest.approx(Decimal(13), abs=Decimal("0.001"))
    assert calculate_loan_rate(12000, 1000, 12) == 0


def test_journey_keeps_finished_papers():
    day = date(2027, 2, 22)
    seen = look(date(2027, 3, 1), said(FDR, "mature", day, 324300), said(DPS, "pay:37", date(2027, 1, 1), 5000))
    story = seen.journey
    assert story.since == date(2024, 1, 1) and story.profit == 24300 + 5 * 5319
    assert any(d.kind == "finished" and d.value == 24300 for d in story.days)
    assert story.next.kind == "lakh" and story.next.value == 200000 and story.next.payments_left == 3
    book = story.years[0]
    assert (book.year, book.saved, book.matured_profit, book.stamps) == (2027, 5000, 24300, 2)


def test_older_dates_are_not_counted_as_confirmed():
    dps = paper(DPS, "dps", amount=5000, start_on=date(2026, 1, 1), months=60)
    fresh = look(ADDED, holdings=[dps])
    book = fresh.journey.years[0]
    assert schedule(fresh, DPS, "pay:3").assumed and fresh.view[DPS].value == 60000
    assert (book.stamps, book.saved_count, book.saved_count_before, book.saved_before) == (0, 0, 12, 60000)

    told = look(ADDED, said(DPS, "pay:3", date(2026, 3, 1), 5000), holdings=[dps])
    book = told.journey.years[0]
    assert not schedule(told, DPS, "pay:3").assumed and told.view[DPS].value == 60000
    assert (book.stamps, book.saved_months, book.saved_count_before, book.saved_before) == (1, [3], 11, 55000)
    assert 3 not in book.saved_months_before


# Saving


class Store:
    """Stands in for the database, one owner at a time."""

    def __init__(self):
        self.rows, self.saved, self.owner = {}, {}, {}
        self.choice = SimpleNamespace(emails=False, places=[])

    async def lock_settings(self, user_id):
        return self.choice

    settings = lock_settings

    async def holdings(self, user_id, for_update=False):
        return [r for r in self.rows.values() if r.user_id == user_id]

    async def events(self, user_id):
        return [SimpleNamespace(**e) for e in self.saved.values()]

    async def taken_by_others(self, ids, user_id):
        return any(i in self.rows and self.rows[i].user_id != user_id for i in ids)

    async def save_events(self, rows):
        self.saved.update({(r["holding_id"], r["key"]): r for r in rows})

    async def delete_event(self, holding_id, key):
        self.saved.pop((holding_id, key), None)

    async def delete_holdings(self, user_id, ids=None):
        for i in ids or []:
            self.rows.pop(i, None)

    def add(self, row):
        self.rows[row.id] = row

    async def flush(self): ...

    async def commit(self): ...


@pytest.fixture
def service():
    store = Store()

    async def covering(_):
        return None

    async def saved_rate(*_):
        return SimpleNamespace(price=None, usable=None, at=None)

    async def list_items(**_):
        return [
            SimpleNamespace(stock=SimpleNamespace(id=n), entry=SimpleNamespace(is_holding=held, quantity=Decimal(10)))
            for n, held in ((1, True), (2, False))
        ]

    async def prices(stock_ids, **_):
        return {n: SimpleNamespace(close_price=Decimal("25.50")) for n in stock_ids}

    async def cash(**_):
        return Decimal(1000)

    made = MoneyService(
        store,
        store,
        SimpleNamespace(covering=covering),
        SimpleNamespace(saved_rate=saved_rate),
        SimpleNamespace(list_items=list_items, list_latest_positive_prices=prices, get_cash=cash),
    )
    made.store = store
    return made


def test_sending_the_same_paper_twice_keeps_one_and_old_copies_cannot_overwrite(service):
    me, dps = uuid4(), household()[0]
    asyncio.run(service.apply(me, MoneyChange(holdings=[dps])))
    view = asyncio.run(service.apply(me, MoneyChange(holdings=[dps.model_copy(update={"amount": Decimal(1)})])))
    assert len(view.holdings) == 1 and view.holdings[0].amount == 5000 and view.holdings[0].version == 1
    newer = dps.model_copy(update={"version": 1, "name": "A"})
    assert asyncio.run(service.apply(me, MoneyChange(holdings=[newer]))).holdings[0].version == 2
    with pytest.raises(MoneyConflict):
        asyncio.run(service.apply(me, MoneyChange(holdings=[newer])))


def test_someone_elses_paper_is_not_found(service):
    asyncio.run(service.apply(uuid4(), MoneyChange(holdings=[household()[0]])))
    answer = {"holding_id": DPS, "key": "pay:1", "status": "no", "happened_on": ADDED, "recorded_at": CHECKED}
    for change in (MoneyChange(holdings=[household()[0]]), MoneyChange(events=[answer])):
        with pytest.raises(Exception, match="not found"):
            asyncio.run(service.apply(uuid4(), change))


def test_an_answer_can_be_given_twice_and_taken_back(service):
    me = uuid4()
    asyncio.run(service.apply(me, MoneyChange(holdings=household())))
    today = datetime.now(UTC).date()
    answer = {
        "holding_id": DPS, "key": "pay:36", "status": "ok", "happened_on": today,
        "amount": 5000, "recorded_at": datetime.now(UTC) + timedelta(days=9),
    }
    for _ in range(2):
        view = asyncio.run(service.apply(me, MoneyChange(events=[answer])))
    assert len(view.events) == 1 and view.events[0].recorded_at <= datetime.now(UTC)
    undo = {"holding_id": DPS, "key": "pay:36"}
    assert asyncio.run(service.apply(me, MoneyChange(events=[undo]))).events == []


def test_official_certificate_terms_come_from_the_published_rates(service):
    terms = asyncio.run(service._certificates([household()[2]], ADDED))
    assert terms[SP].rate is None and (terms[SP].payout_months, terms[SP].months) == (3, 36)
    assert STARTER_PACK.certificate("five-year-bangladesh").payout_months is None


def test_a_linked_portfolio_counts_shares_and_its_cash_once(service):
    linked = paper(uuid4(), "stock", from_portfolio=True)
    assert asyncio.run(service.apply(uuid4(), MoneyChange(holdings=[linked]))).totals.have == 1255


def test_a_fast_clock_cannot_hide_later_answers(service):
    me, ahead = uuid4(), datetime.now(UTC) + timedelta(hours=3)
    asyncio.run(service.apply(me, MoneyChange(holdings=[paper(CASH, "cash", amount=9, checked_at=ahead)])))
    assert service.store.rows[CASH].checked_at <= datetime.now(UTC)


# Emails


def seen_on(service, day: date):
    now = datetime(day.year, day.month, day.day, 5, tzinfo=UTC)
    return asyncio.run(service.view(MoneyFacts(holdings=household()), now=now))


def test_emails_follow_the_calendar(service):
    keys = lambda day: [m.key.split(":")[0] for m in messages_for(seen_on(service, day), "bn")]  # noqa: E731
    assert keys(date(2027, 2, 1)) == ["month"] and keys(date(2027, 2, 10)) == []
    assert keys(date(2027, 2, 15)) == ["soon"] and keys(date(2027, 2, 22)) == ["today"]
    month = messages_for(seen_on(service, date(2027, 2, 1)), "bn")[0]
    assert month.lines[0] == "১ ফেব্রুয়ারি: DPS, কিস্তি, ৳৫,০০০" and len(month.lines) == 3
    text, html = compose(month, name="<b>", url="u", stop_url="s", locale="bn")
    assert "&lt;b&gt;" in html and "s" in text


@pytest.mark.parametrize("sending, shown", [(False, None), (True, False)])
def test_reminders_are_offered_only_when_the_server_sends_them(service, monkeypatch, sending, shown):
    settings = SimpleNamespace(money_email_scheduler_enabled=sending)
    monkeypatch.setattr("app.modules.wealth.money.money_service.get_settings", lambda: settings)
    assert asyncio.run(service.account(uuid4())).emails is shown


def test_the_stop_link_only_stops_emails():
    me = uuid4()
    assert read_stop_token(create_stop_token(me)) == me
    assert read_stop_token(create_stop_token(me) + "x") is None and read_stop_token("not-a-token-at-all") is None


def test_an_email_goes_out_once_and_is_tried_again_after_a_failure(service, monkeypatch):
    log, sent, down = set(), [], [True]
    view = seen_on(service, date(2027, 2, 15))
    reader = SimpleNamespace(id=uuid4(), email="reader@example.test", display_name="R", preferred_locale="en")

    async def readers():
        return [reader]

    async def claim(user_id, key):
        return not ((user_id, key) in log or log.add((user_id, key)))

    async def release(user_id, key):
        log.discard((user_id, key))

    async def account(_):
        return view

    async def send_email(**mail):
        if down[0]:
            raise OSError("mail server is down")
        sent.append(mail)

    async def rollback(): ...

    for name, stand_in in (("email_readers", readers), ("claim_email", claim), ("release_email", release)):
        setattr(service.store, name, stand_in)
    service.store.rollback = rollback
    monkeypatch.setattr(service, "account", account)
    run = lambda: asyncio.run(  # noqa: E731
        deliver_money_emails(
            service=service,
            mail=SimpleNamespace(send_email=send_email),
            session=service.store,
            settings=SimpleNamespace(frontend_base_url="http://localhost:3000"),
        )
    )
    assert run() == 0
    down[0] = False
    assert run() == 1 and run() == 0
    assert "#stop=" in sent[0]["body"]
