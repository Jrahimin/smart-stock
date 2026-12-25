from decimal import Decimal
from typing import Any

from app.core.exception_handlers import AppError
from app.core.enums import WealthInsightSeverity
from app.modules.wealth.formulas.financial_formulas import (
    calculate_future_value_annuity,
    calculate_inflation_adjusted_value,
    calculate_lump_sum_growth,
)
from app.modules.wealth.wealth_assumptions_service import get_country_defaults, resolve_assumption
from app.modules.wealth.wealth_calculation_service import (
    DEFAULT_DEPOSIT_SOURCE_TAX,
    apply_source_tax_to_profit,
)
from app.modules.wealth.wealth_schemas import (
    WealthAssumptionsInput,
    WealthComparisonEvaluateRequest,
    WealthComparisonEvaluateResponse,
    WealthComparisonOptionResult,
    WealthInsightCard,
)

SUPPORTED_COMPARISONS = {"dps-vs-fdr"}


def _decimal(value: Any, default: Decimal | int | float = 0) -> Decimal:
    return Decimal(str(value if value is not None else default))


def _rate_override(inputs: dict[str, Any], assumptions: WealthAssumptionsInput) -> Any:
    """Treat an entered 0% as a real rate; only a missing rate falls back."""
    rate = inputs.get("annual_rate")
    return assumptions.annual_rate if rate is None else rate


def _net_of_source_tax(gross_value: Decimal, deposited: Decimal) -> Decimal:
    """Deduct deposit source tax from profit only, exactly as the DPS and FDR tools do."""
    net_profit, _ = apply_source_tax_to_profit(max(gross_value - deposited, Decimal("0")), DEFAULT_DEPOSIT_SOURCE_TAX)
    return (deposited + net_profit).quantize(Decimal("0.01"))


class WealthComparisonService:
    def evaluate(self, comparison_slug: str, payload: WealthComparisonEvaluateRequest) -> WealthComparisonEvaluateResponse:
        normalized_slug = comparison_slug.lower().strip()
        if normalized_slug not in SUPPORTED_COMPARISONS:
            raise AppError(f"Unsupported comparison: {comparison_slug}")

        handler = getattr(self, f"_compare_{normalized_slug.replace('-', '_')}")
        return handler(payload)

    def _compare_dps_vs_fdr(self, payload: WealthComparisonEvaluateRequest) -> WealthComparisonEvaluateResponse:
        assumptions = payload.assumptions
        defaults = get_country_defaults(assumptions.country_code)
        monthly_payment = _decimal(payload.left_inputs.get("monthly_payment"), 10000)
        principal = _decimal(payload.right_inputs.get("principal"), monthly_payment * 12)
        years = _decimal(payload.left_inputs.get("years", payload.right_inputs.get("years")), 5)
        dps_rate = resolve_assumption(
            country_code=assumptions.country_code,
            key="dps_rate",
            override=_rate_override(payload.left_inputs, assumptions),
        )
        fdr_rate = resolve_assumption(
            country_code=assumptions.country_code,
            key="fdr_rate",
            override=_rate_override(payload.right_inputs, assumptions),
        )
        inflation_rate = resolve_assumption(country_code=assumptions.country_code, key="inflation_rate", override=assumptions.inflation_rate)

        dps_deposited = monthly_payment * int(years * 12)
        dps_value = _net_of_source_tax(calculate_future_value_annuity(monthly_payment, dps_rate, years), dps_deposited)
        fdr_value = _net_of_source_tax(calculate_lump_sum_growth(principal, fdr_rate, years), principal)
        difference = (dps_value - fdr_value).quantize(Decimal("0.01"))

        return self._build_response(
            slug="dps-vs-fdr",
            title="DPS vs FDR",
            summary="Monthly discipline versus lump-sum certainty is often the real trade-off here.",
            left=WealthComparisonOptionResult(
                key="dps",
                label=defaults.savings_label,
                final_value=dps_value,
                real_value=calculate_inflation_adjusted_value(dps_value, inflation_rate, years),
                liquidity_note="Usually more flexible month to month.",
                behavior_note="Needs consistent monthly saving.",
                risk_note="Return is relatively stable.",
            ),
            right=WealthComparisonOptionResult(
                key="fdr",
                label=defaults.deposit_label,
                final_value=fdr_value,
                real_value=calculate_inflation_adjusted_value(fdr_value, inflation_rate, years),
                liquidity_note="Often locked for the chosen term.",
                behavior_note="Works best when you already have a lump sum.",
                risk_note="Return is relatively predictable.",
            ),
            difference_value=difference,
            insights=[
                WealthInsightCard(
                    id="dps-fdr-behavior",
                    title="Behavior matters",
                    body="The better option may depend less on the rate and more on whether you save monthly or invest a lump sum.",
                    severity=WealthInsightSeverity.INFO,
                )
            ],
        )

    def _build_response(
        self,
        *,
        slug: str,
        title: str,
        summary: str,
        left: WealthComparisonOptionResult,
        right: WealthComparisonOptionResult,
        difference_value: Decimal,
        insights: list[WealthInsightCard],
    ) -> WealthComparisonEvaluateResponse:
        difference_percent = None
        if left.final_value > 0:
            difference_percent = ((difference_value / left.final_value) * Decimal("100")).quantize(Decimal("0.01"))

        return WealthComparisonEvaluateResponse(
            comparison_slug=slug,
            title=title,
            summary=summary,
            left=left,
            right=right,
            difference_value=difference_value,
            difference_percent=difference_percent,
            insights=insights,
            next_steps=[
                {"label": "Save this comparison", "href": "/wealth/snapshot"},
                {"label": "Explore another comparison", "href": "/wealth"},
            ],
        )
