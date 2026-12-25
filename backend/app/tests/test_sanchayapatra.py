from datetime import date
from decimal import Decimal
from types import SimpleNamespace
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.modules.wealth.sanchayapatra.calculator import calculate
from app.modules.wealth.sanchayapatra.rate_pack import (
    RatePack,
    is_official_url,
    publish_blockers,
    publish_warnings,
)
from app.modules.wealth.sanchayapatra.service import rate_state, read_pack
from app.modules.wealth.sanchayapatra.starter import STARTER_PACK
from app.modules.wealth.wealth_service import WealthService

TODAY = date(2026, 12, 24)


def _pack(**changes) -> RatePack:
    return RatePack.model_validate({**STARTER_PACK.model_dump(), **changes})


def _run(key: str, principal: int, pack: RatePack = STARTER_PACK, **options):
    return calculate(
        pack, pack.certificate(key), Decimal(principal), purchase_date=TODAY,
        **{name: Decimal(value) if name.startswith("held") else value for name, value in options.items()},
    )


def test_family_pays_monthly_after_tax_and_returns_only_the_principal() -> None:
    result = _run("family-savings", 500_000)
    assert (result.gross_payout, result.payout) == (Decimal("4970.83"), Decimal("4473.75"))
    assert result.net_profit == Decimal("268425.00")
    # Profit already paid out must not be counted again at the end.
    assert result.returned == Decimal("500000")
    assert result.maturity_date == date(2031, 12, 24)
    assert result.annual_rate == Decimal("11.93")
    assert result.is_minimum is False


def test_other_certificates_follow_their_own_payment_plan() -> None:
    quarterly = _run("three-month-profit", 500_000)
    assert quarterly.payout == Decimal("13297.50")
    assert quarterly.net_profit == Decimal("159570.00")
    assert len(quarterly.by_year) == 3

    at_end = _run("five-year-bangladesh", 500_000)
    assert at_end.payout is None
    assert at_end.returned == Decimal("766175.00")
    assert at_end.by_year[-1].received == 0


def test_pensioner_tax_starts_only_above_the_tax_free_total() -> None:
    assert _run("pensioner-savings", 500_000).payout == Decimal("4991.67")
    assert _run("pensioner-savings", 500_001).tax_rate == Decimal("10")
    assert _run("pensioner-savings", 200_000, held_total=400_000, held_same=400_000).tax_rate == Decimal("10")


def test_early_cash_in_takes_overpaid_profit_from_the_principal() -> None:
    third = _run("family-savings", 500_000).by_year[2]
    assert third.received == Decimal("161055.00")
    assert third.returned == Decimal("483050.00")
    assert third.profit == Decimal("144105.00")
    last = _run("family-savings", 500_000).by_year[-1]
    assert (last.received, last.returned) == (Decimal("268425.00"), Decimal("500000.00"))


@pytest.mark.parametrize(
    ("method", "payout", "is_minimum"),
    [("whole", "8850.00", False), ("excess", "8923.12", False), ("unconfirmed", "8850.00", True)],
)
def test_amounts_above_the_first_step(method: str, payout: str, is_minimum: bool) -> None:
    result = _run("family-savings", 1_000_000, _pack(slab_method=method))
    assert (result.payout, result.is_minimum) == (Decimal(payout), is_minimum)


def test_earlier_certificates_decide_the_amount_step() -> None:
    assert _run("family-savings", 750_000).annual_rate == Decimal("11.93")
    # Everything already bought counts, whichever certificate it is.
    crossing = _run("family-savings", 100_000, held_total=700_000)
    assert crossing.annual_rate == Decimal("11.80")
    assert crossing.is_minimum
    # Wholly above the step there is only one reading.
    above = _run("family-savings", 100_000, held_total=750_000)
    assert above.annual_rate == Decimal("11.80")
    assert not above.is_minimum


@pytest.mark.parametrize(
    ("key", "amount", "options", "code", "allowed"),
    [
        ("family-savings", 5_000_000, {}, "above_limit", 4_500_000),
        ("family-savings", 5_000, {}, "below_minimum", 10_000),
        ("family-savings", 100_000, {"joint": True}, "joint_not_allowed", None),
        ("family-savings", 2_000_000, {"held_total": 4_000_000}, "above_combined_limit", 1_000_000),
        ("family-savings", 2_000_000, {"held_total": 4_996_000}, "above_combined_limit", None),
        ("pensioner-savings", 5_000_000, {"held_total": 4_000_000}, None, None),
        ("three-month-profit", 4_000_000, {}, "above_limit", 3_000_000),
        ("three-month-profit", 6_000_000, {"joint": True}, None, None),
    ],
)
def test_purchase_limits(key, amount, options, code, allowed) -> None:
    problem = _run(key, amount, **options).limit_problem
    assert (problem and problem.code) == code
    if problem:
        assert problem.allowed == (None if allowed is None else Decimal(allowed))


@pytest.mark.parametrize(
    ("amount", "options", "counted"),
    [
        (6_000_000, {}, 4_500_000),
        (2_000_000, {"held_total": 4_000_000}, 1_000_000),
        # No room left: there is nothing smaller to answer for, so the warning alone speaks.
        (2_000_000, {"held_total": 4_996_000}, 2_000_000),
    ],
)
def test_above_a_limit_the_answer_is_for_the_limit(amount, options, counted) -> None:
    result = _run("family-savings", amount, **options)
    assert result.principal == Decimal(counted)
    assert result.limit_problem is not None
    assert result.payout == _run("family-savings", counted, **options).payout


def test_starter_is_ready_to_publish_but_needs_the_slab_warning_read() -> None:
    assert publish_blockers(STARTER_PACK, today=TODAY) == []
    assert [issue.code for issue in publish_warnings(STARTER_PACK, None)] == ["SLAB_METHOD"]


def _codes(change) -> set[str]:
    values = STARTER_PACK.model_dump()
    change(values)
    return {issue.code for issue in publish_blockers(RatePack.model_validate(values), today=TODAY)}


@pytest.mark.parametrize(
    ("change", "code"),
    [
        (lambda v: v["certificates"][0]["rates"][0].__setitem__(4, None), "RATE_MISSING"),
        (lambda v: v["certificates"][0]["rates"][0].__setitem__(4, 119), "RATE_RANGE"),
        (lambda v: v["certificates"][0]["rates"][0].__setitem__(4, 9), "RATE_ORDER"),
        (lambda v: v["certificates"][0]["rates"][1].__setitem__(4, 12), "SLAB_ORDER"),
        (lambda v: v["certificates"][0].update(buyers_bn=""), "TEXT_MISSING"),
        (lambda v: v["certificates"][2].update(joint_limit=100_000), "JOINT_LIMIT"),
        (lambda v: v["certificates"][0].update(single_limit=1_000), "LIMIT_BELOW_MINIMUM"),
        (lambda v: v["source"].update(url="https://example.com/rates.pdf"), "SOURCE_LINK"),
        (lambda v: v["source"].update(notice_number=" "), "NOTICE_MISSING"),
        (lambda v: v["source"].update(checked_on=None), "CHECK_MISSING"),
        (lambda v: v["source"].update(checked_on=date(2026, 11, 1)), "CHECK_OLD"),
        (lambda v: v["source"].update(checked_on=date(2027, 1, 1)), "CHECK_DATE"),
        (lambda v: [c.update(enabled=False) for c in v["certificates"]], "NOTHING_ENABLED"),
    ],
)
def test_publishing_is_blocked_until_the_rates_are_complete(change, code) -> None:
    assert code in _codes(change)


def test_large_rate_moves_need_a_second_look() -> None:
    values = STARTER_PACK.model_dump()
    values["certificates"][0]["rates"][0][4] = Decimal("13.50")
    codes = [issue.code for issue in publish_warnings(RatePack.model_validate(values), STARTER_PACK)]
    assert codes == ["SLAB_METHOD", "RATE_MOVE"]


def test_rule_shape_is_enforced_and_refitted() -> None:
    with pytest.raises(ValidationError):
        _pack(effective_to="2025-01-01")
    with pytest.raises(ValidationError):
        _pack(certificates=STARTER_PACK.model_dump()["certificates"][:3])
    three_steps = _pack(slab_limits=["500000", "750000"])
    assert [len(row) for row in three_steps.certificates[0].rates] == [5, 5, 5]
    assert three_steps.certificates[0].rates[2] == [None] * 5


@pytest.mark.parametrize(
    ("url", "official"),
    [
        ("https://nationalsavings.gov.bd/notice", True),
        (STARTER_PACK.source.url, True),
        ("http://nationalsavings.gov.bd/notice", False),
        ("https://nationalsavings.gov.bd.example.com/x", False),
        ("https://user@nationalsavings.gov.bd/x", False),
        ("https://objectstorage.ap-dcc-gazipur-1.oraclecloud15.com/other/x.pdf", False),
        ("", False),
    ],
)
def test_source_must_be_official(url: str, official: bool) -> None:
    assert is_official_url(url) is official


@pytest.mark.parametrize(
    ("day", "state"),
    [
        (date(2026, 12, 31), "current"),
        (date(2027, 1, 1), "expired"),
        (date(2027, 3, 1), "expired"),
        (date(2027, 3, 2), "outdated"),
    ],
)
def test_rates_age_visibly(day: date, state: str) -> None:
    assert rate_state(STARTER_PACK, day) == state
    assert rate_state(None, day) == "missing"


def test_altered_rows_are_never_used() -> None:
    row = SimpleNamespace(
        id=uuid4(),
        payload=STARTER_PACK.model_dump(mode="json"),
        content_hash=STARTER_PACK.content_hash(),
        effective_from=STARTER_PACK.effective_from,
        effective_to=STARTER_PACK.effective_to,
    )
    assert read_pack(row) == STARTER_PACK
    row.payload["certificates"][0]["rates"][0][4] = "19"
    assert read_pack(row) is None


def test_saved_purchases_use_only_their_own_rate() -> None:
    def income(**metadata):
        asset = SimpleNamespace(
            category=SimpleNamespace(value="SANCHAYAPATRA"),
            value=Decimal("500000"),
            metadata_json=metadata,
        )
        return WealthService._estimate_passive_income(None, SimpleNamespace(assets=[asset]))

    assert income() is None
    assert income(interest_rate="11.52", source_tax_rate="10") == Decimal("4320.00")
    assert income(interest_rate="11.93", source_tax_preset="10") == Decimal("4473.75")
    assert income(interest_rate="11.98", source_tax_preset="custom", source_tax_rate="0") == Decimal("4991.67")
    assert income(interest_rate="11.83", profit_distribution="maturity") is None
