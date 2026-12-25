"""The only place where savings certificate money is worked out."""

from calendar import monthrange
from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from typing import Literal

from pydantic import BaseModel

from .rate_pack import Certificate, RatePack

CENT = Decimal("0.01")
HUNDRED = Decimal("100")


class LimitProblem(BaseModel):
    code: Literal["below_minimum", "above_limit", "above_combined_limit", "joint_not_allowed"]
    # The most (or least) that can be bought now. None when no amount would help.
    allowed: Decimal | None


class HeldYears(BaseModel):
    years: int
    # Money received while holding, after tax. Zero when profit is paid only at the end.
    received: Decimal
    # What comes back when the certificate is cashed in after this many years.
    returned: Decimal
    profit: Decimal


class CertificateResult(BaseModel):
    certificate_type: str
    principal: Decimal
    payout_months: int | None
    tenure_years: int
    annual_rate: Decimal
    tax_rate: Decimal
    # After tax. None when all profit is paid at the end.
    payout: Decimal | None
    gross_payout: Decimal | None
    gross_profit: Decimal
    tax: Decimal
    net_profit: Decimal
    returned: Decimal
    # True while the official rule for larger amounts is unclear and the lower reading is shown.
    is_minimum: bool
    by_year: list[HeldYears]
    maturity_date: date
    limit_problem: LimitProblem | None = None


def _round(value: Decimal) -> Decimal:
    return value.quantize(CENT, rounding=ROUND_HALF_UP)


def add_years(day: date, years: int) -> date:
    year = day.year + years
    return date(year, day.month, min(day.day, monthrange(year, day.month)[1]))


def limit_problem(
    pack: RatePack,
    certificate: Certificate,
    principal: Decimal,
    *,
    joint: bool,
    held_total: Decimal,
    held_same: Decimal,
) -> LimitProblem | None:
    if joint and certificate.joint_limit is None:
        return LimitProblem(code="joint_not_allowed", allowed=None)
    limit = certificate.joint_limit if joint else certificate.single_limit
    room = max(limit - held_same, Decimal(0))
    code = "above_limit"
    if certificate.counts_toward_combined_limit:
        combined = pack.combined_limit_joint if joint else pack.combined_limit_single
        combined_room = max(combined - held_total, Decimal(0))
        if combined_room < room:
            room, code = combined_room, "above_combined_limit"
    if principal > room:
        return LimitProblem(code=code, allowed=room if room >= certificate.minimum_amount else None)
    if principal < certificate.minimum_amount:
        return LimitProblem(code="below_minimum", allowed=certificate.minimum_amount)
    return None


def _parts(pack: RatePack, principal: Decimal, held: Decimal) -> tuple[list[Decimal], bool]:
    """How much of this purchase earns each slab's rate, and whether that split is a cautious guess."""
    edges = [Decimal(0), *pack.slab_limits]
    total = held + principal
    slab = sum(1 for limit in pack.slab_limits if total > limit)
    whole = [principal if index == slab else Decimal(0) for index in range(len(edges))]
    excess = [
        max(
            min(total, edges[index + 1] if index + 1 < len(edges) else total)
            - max(held, edge),
            Decimal(0),
        )
        for index, edge in enumerate(edges)
    ]
    if pack.slab_method == "excess":
        return excess, False
    # Rates never rise with the amount, so counting everything at the last slab is the lower reading.
    return whole, pack.slab_method == "unconfirmed" and excess != whole


def calculate(
    pack: RatePack,
    certificate: Certificate,
    principal: Decimal,
    *,
    purchase_date: date,
    joint: bool = False,
    held_total: Decimal = Decimal(0),
    held_same: Decimal = Decimal(0),
) -> CertificateResult:
    problem = limit_problem(
        pack, certificate, principal, joint=joint, held_total=held_total, held_same=held_same
    )
    # Above a purchase limit, answer for what can actually be bought.
    if problem and problem.code in ("above_limit", "above_combined_limit") and problem.allowed:
        principal = problem.allowed
    parts, is_minimum = _parts(pack, principal, held_total)
    years = certificate.tenure_years

    def yearly_profit(year: int) -> Decimal:
        """Simple yearly profit when the certificate is kept for `year` whole years."""
        return sum(
            (part * certificate.rates[slab][year - 1] / HUNDRED for slab, part in enumerate(parts) if part),
            Decimal(0),
        )

    taxed = certificate.tax_free_total is None or held_same + principal > certificate.tax_free_total
    tax_rate = certificate.tax_rate if taxed else Decimal(0)
    keep = 1 - tax_rate / HUNDRED
    full = yearly_profit(years)

    payout = gross_payout = None
    if certificate.payout_months:
        gross_payout = _round(full * certificate.payout_months / 12)
        payout = _round(gross_payout * keep)
        per_year = 12 // certificate.payout_months
        gross_profit, net_profit = gross_payout * per_year * years, payout * per_year * years
        returned = principal
    else:
        gross_profit = _round(full * years)
        net_profit = _round(gross_profit * keep)
        returned = principal + net_profit

    by_year = []
    for held in range(1, years + 1):
        if certificate.payout_months:
            received = payout * (12 // certificate.payout_months) * held
            # Payments run at the full-term rate; what was overpaid comes out of the principal.
            back = principal - _round((full - yearly_profit(held)) * held)
        else:
            received = Decimal(0)
            back = principal + _round(_round(yearly_profit(held) * held) * keep)
        by_year.append(
            HeldYears(years=held, received=received, returned=back, profit=received + back - principal)
        )

    return CertificateResult(
        certificate_type=certificate.key,
        principal=principal,
        payout_months=certificate.payout_months,
        tenure_years=years,
        annual_rate=(full * HUNDRED / principal).quantize(CENT, rounding=ROUND_HALF_UP),
        tax_rate=tax_rate,
        payout=payout,
        gross_payout=gross_payout,
        gross_profit=gross_profit,
        tax=gross_profit - net_profit,
        net_profit=net_profit,
        returned=returned,
        is_minimum=is_minimum,
        by_year=by_year,
        maturity_date=add_years(purchase_date, years),
        limit_problem=problem,
    )
