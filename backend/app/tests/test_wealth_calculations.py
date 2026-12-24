from decimal import Decimal
from unittest.mock import MagicMock

from app.modules.wealth.formulas.financial_formulas import (
    calculate_cagr,
    calculate_emi,
    calculate_employment_income_exemption,
    calculate_future_value_annuity,
    calculate_inflation_adjusted_value,
    calculate_tax_rebate,
    calculate_lump_sum_growth,
    calculate_progressive_tax,
    calculate_zakat_amount,
)
from app.modules.wealth.bangladesh_tax_config import get_active_tax_config
from app.modules.wealth.tax_config.tax_config_models import ResolvedMinimumTaxRule
from app.modules.wealth.tax_config.tax_config_python_fallback import build_fallback_resolved_config
from app.modules.wealth.tax_planner_service import TaxPlannerService
from app.modules.wealth.wealth_calculation_service import WealthCalculationService
from app.modules.wealth.wealth_comparison_service import WealthComparisonService
from app.modules.wealth.wealth_schemas import (
    TaxPlannerCalculateRequest,
    TaxPlannerIncomeInput,
    TaxPlannerInvestmentInput,
    TaxPlannerProfileInput,
    WealthAssumptionsInput,
    WealthComparisonEvaluateRequest,
)


def _tax_planner_service() -> TaxPlannerService:
    return TaxPlannerService(resolver=MagicMock())


def _calculate_tax_planner(request: TaxPlannerCalculateRequest, *, config=None):
    service = _tax_planner_service()
    resolved_config = config or build_fallback_resolved_config()
    return service.calculate_with_config(request, resolved_config)


def test_lump_sum_growth() -> None:
    result = calculate_lump_sum_growth(100000, 10, 2)
    assert result == Decimal("121000.00")


def test_future_value_annuity() -> None:
    result = calculate_future_value_annuity(10000, 8, 5)
    assert result > Decimal("700000")


def test_emi() -> None:
    # The same figure is asserted for the page in frontend/features/wealth/planning-pages.test.tsx.
    result = calculate_emi(1000000, 12, 60)
    assert result.quantize(Decimal("1")) == Decimal("22244")


def test_cagr() -> None:
    result = calculate_cagr(100000, 146410, 4)
    assert result == Decimal("10.00")


def test_inflation_adjusted_value() -> None:
    result = calculate_inflation_adjusted_value(1000000, 8, 10)
    assert result < Decimal("1000000")


def test_zakat_below_nisab() -> None:
    result = calculate_zakat_amount(100000, nisab_threshold=650000)
    assert result == Decimal("0.00")


def test_employment_income_exemption_uses_one_third_up_to_cap() -> None:
    assert calculate_employment_income_exemption(1200000, 500000) == Decimal("400000.00")
    assert calculate_employment_income_exemption(1600000, 500000) == Decimal("500000.00")
    assert calculate_employment_income_exemption(0, 500000) == Decimal("0.00")


def test_progressive_tax_uses_configured_slabs() -> None:
    config = get_active_tax_config()
    tax, breakdown = calculate_progressive_tax(1300000, config.slabs)
    assert tax == Decimal("135000.00")
    assert breakdown[0]["tax"] == Decimal("0.00")
    assert breakdown[-1]["rate"] == Decimal("20")


def test_tax_rebate_uses_minimum_of_all_limits() -> None:
    result = calculate_tax_rebate(
        taxable_income=925000,
        total_investment=150000,
        gross_tax=135000,
        taxable_income_limit_pct=3,
        investment_rebate_pct=15,
        maximum_rebate_amount=1000000,
    )
    assert result.income_limited_rebate == Decimal("27750.00")
    assert result.cap_limited_rebate == Decimal("1000000.00")
    assert result.maximum_available_rebate == Decimal("27750.00")
    assert result.rebate == Decimal("22500.00")
    assert result.required_investment_for_full_rebate == Decimal("185000.00")
    assert result.additional_investment_needed == Decimal("35000.00")
    assert result.potential_additional_tax_saving == Decimal("5250.00")
    assert result.rebate_utilization_pct == Decimal("81.08")
    assert result.current_investment == Decimal("150000.00")


def test_tax_rebate_caps_at_gross_tax() -> None:
    result = calculate_tax_rebate(
        taxable_income=500000,
        total_investment=500000,
        gross_tax=10000,
        taxable_income_limit_pct=3,
        investment_rebate_pct=15,
        maximum_rebate_amount=1000000,
    )
    assert result.income_limited_rebate == Decimal("15000.00")
    assert result.maximum_available_rebate == Decimal("15000.00")
    assert result.rebate == Decimal("10000.00")
    assert result.rebate_utilization_pct == Decimal("66.67")


def test_tax_planner_quick_estimate_returns_raw_values() -> None:
    response = _calculate_tax_planner(
        TaxPlannerCalculateRequest(
            income=TaxPlannerIncomeInput(annual_salary=Decimal("1200000"), other_yearly_income=Decimal("100000")),
            investments=TaxPlannerInvestmentInput(tax_saving_investments=Decimal("150000")),
        )
    )

    assert response.mode == "QUICK"
    assert response.gross_salary == Decimal("1200000.00")
    assert response.employment_income_exemption == Decimal("400000.00")
    assert response.taxable_salary == Decimal("800000.00")
    assert response.other_taxable_income == Decimal("100000.00")
    assert response.total_income == Decimal("900000.00")
    assert response.tax_free_allowance == Decimal("375000")
    assert response.taxable_income == Decimal("525000.00")
    assert response.gross_tax == Decimal("63750.00")
    assert response.rebate == Decimal("15750.00")
    assert response.final_tax == Decimal("48000.00")
    assert response.current_investment == Decimal("150000.00")
    assert response.income_limited_rebate == Decimal("15750.00")
    assert response.cap_limited_rebate == Decimal("1000000.00")
    assert response.maximum_available_rebate == Decimal("15750.00")
    assert response.required_investment_for_full_rebate == Decimal("105000.00")
    assert response.additional_investment_needed == Decimal("0.00")
    assert response.potential_additional_tax_saving == Decimal("0.00")
    assert response.rebate_utilization_pct == Decimal("100.00")
    assert response.maximum_eligible_investment == Decimal("105000.00")
    assert response.remaining_eligible_investment == Decimal("0.00")


def test_tax_planner_below_threshold_has_zero_tax() -> None:
    response = _calculate_tax_planner(
        TaxPlannerCalculateRequest(
            income=TaxPlannerIncomeInput(annual_salary=Decimal("300000")),
        )
    )

    assert response.gross_tax == Decimal("0.00")
    assert response.final_tax == Decimal("0.00")


def test_tax_planner_special_threshold_override() -> None:
    response = _calculate_tax_planner(
        TaxPlannerCalculateRequest(
            profile=TaxPlannerProfileInput(gender="FEMALE"),
            income=TaxPlannerIncomeInput(annual_salary=Decimal("400000")),
        )
    )

    assert response.tax_free_allowance == Decimal("425000")
    assert response.final_tax == Decimal("0.00")


def test_tax_planner_allowance_uses_highest_applicable_threshold() -> None:
    woman_response = _calculate_tax_planner(
        TaxPlannerCalculateRequest(
            profile=TaxPlannerProfileInput(gender="FEMALE"),
            income=TaxPlannerIncomeInput(annual_salary=Decimal("400000")),
        )
    )
    assert woman_response.tax_free_allowance == Decimal("425000")

    woman_and_freedom_fighter_response = _calculate_tax_planner(
        TaxPlannerCalculateRequest(
            profile=TaxPlannerProfileInput(gender="FEMALE", freedom_fighter=True),
            income=TaxPlannerIncomeInput(annual_salary=Decimal("400000")),
        )
    )
    assert woman_and_freedom_fighter_response.tax_free_allowance == Decimal("525000")

    disability_and_freedom_fighter_response = _calculate_tax_planner(
        TaxPlannerCalculateRequest(
            profile=TaxPlannerProfileInput(person_with_disability=True, freedom_fighter=True),
            income=TaxPlannerIncomeInput(annual_salary=Decimal("400000")),
        )
    )
    assert disability_and_freedom_fighter_response.tax_free_allowance == Decimal("525000")

    senior_and_woman_response = _calculate_tax_planner(
        TaxPlannerCalculateRequest(
            profile=TaxPlannerProfileInput(gender="FEMALE", senior_citizen=True),
            income=TaxPlannerIncomeInput(annual_salary=Decimal("400000")),
        )
    )
    assert senior_and_woman_response.tax_free_allowance == Decimal("425000")


def test_tax_planner_generates_structured_insights() -> None:
    response = _calculate_tax_planner(
        TaxPlannerCalculateRequest(
            income=TaxPlannerIncomeInput(
                annual_salary=Decimal("1200000"),
                rental_income=Decimal("240000"),
            ),
            investments=TaxPlannerInvestmentInput(tax_saving_investments=Decimal("0")),
        )
    )
    insight_types = {insight.type for insight in response.insights}

    assert "NO_ELIGIBLE_INVESTMENTS" in insight_types
    assert "MULTIPLE_INCOME_SOURCES" in insight_types
    assert "MINIMUM_TAX_NOT_MODELED" in insight_types
    assert response.assumptions_used["minimum_tax_note"]


def test_tax_planner_simulation_does_not_require_saved_state() -> None:
    response = _calculate_tax_planner(
        TaxPlannerCalculateRequest(
            income=TaxPlannerIncomeInput(annual_salary=Decimal("1200000")),
            investments=TaxPlannerInvestmentInput(
                tax_saving_investments=Decimal("100000"),
                simulation_additional_investment=Decimal("50000"),
            ),
        )
    )

    assert response.current_investment == Decimal("150000.00")
    assert response.rebate == Decimal("12750.00")


def test_tax_planner_employment_income_exemption_reduces_taxable_salary() -> None:
    response = _calculate_tax_planner(
        TaxPlannerCalculateRequest(
            income=TaxPlannerIncomeInput(annual_salary=Decimal("1600000")),
        )
    )

    assert response.gross_salary == Decimal("1600000.00")
    assert response.employment_income_exemption == Decimal("500000.00")
    assert response.taxable_salary == Decimal("1100000.00")
    assert response.total_income == Decimal("1100000.00")
    assert response.taxable_income == Decimal("725000.00")
    assert response.gross_tax == Decimal("95000.00")
    assert response.final_tax == Decimal("95000.00")


def test_tax_planner_minimum_tax_floor_applies_when_configured() -> None:
    from dataclasses import replace

    config = replace(
        build_fallback_resolved_config(),
        minimum_tax_rules=(
            ResolvedMinimumTaxRule(
                rule_code="NATIONAL_DEFAULT",
                rule_type="NATIONAL_DEFAULT",
                location_code=None,
                minimum_amount=Decimal("5000"),
                is_active=True,
            ),
        ),
    )
    response = _calculate_tax_planner(
        TaxPlannerCalculateRequest(
            income=TaxPlannerIncomeInput(annual_salary=Decimal("600000")),
        ),
        config=config,
    )

    assert response.gross_tax == Decimal("2500.00")
    assert response.minimum_tax_applied == Decimal("5000.00")
    assert response.final_tax == Decimal("5000.00")
    assert response.minimum_tax_rule_code == "NATIONAL_DEFAULT"


def test_tax_planner_disabled_investment_category_excluded() -> None:
    from dataclasses import replace

    config = build_fallback_resolved_config()
    categories = tuple(
        replace(category, is_enabled=category.category_key != "life_insurance")
        for category in config.investment_categories
    )
    config = replace(config, investment_categories=categories)
    response = _calculate_tax_planner(
        TaxPlannerCalculateRequest(
            mode="DETAILED",
            income=TaxPlannerIncomeInput(annual_salary=Decimal("1200000")),
            investments=TaxPlannerInvestmentInput(
                life_insurance=Decimal("100000"),
                provident_fund=Decimal("50000"),
            ),
        ),
        config=config,
    )

    assert response.current_investment == Decimal("50000.00")

def test_fdr_tool_calculation() -> None:
    service = WealthCalculationService()
    response = service.calculate(
        "fdr",
        {"principal": 500000, "years": 3},
        WealthAssumptionsInput(),
    )
    assert response.tool_slug == "fdr"
    assert response.headline_value > Decimal("500000")
    assert response.next_steps


def test_retirement_tool_keeps_its_goal_projection() -> None:
    response = WealthCalculationService().calculate(
        "retirement",
        {
            "target_amount": 5000000,
            "current_amount": 500000,
            "monthly_contribution": 15000,
            "annual_rate": 12,
            "tenure_value": 15,
            "tenure_unit": "years",
        },
        WealthAssumptionsInput(),
    )

    assert response.tool_slug == "retirement"
    assert response.headline_label == "Retirement fund"
    assert response.next_steps[0]["href"] == "/wealth/tools/retirement"


def test_savings_goal_tool_is_not_available() -> None:
    import pytest

    from app.core.exception_handlers import AppError

    with pytest.raises(AppError, match="Unsupported wealth tool"):
        WealthCalculationService().calculate("savings-goal", {}, WealthAssumptionsInput())


def test_investment_evaluation_reconciles_profit_roi_and_break_even() -> None:
    service = WealthCalculationService()
    response = service.calculate(
        "investment-evaluation",
        {
            "initial_investment": 500000,
            "additional_costs": 50000,
            "monthly_income": 40000,
            "monthly_expenses": 15000,
            "investment_months": 24,
            "exit_value": 100000,
            "ownership_percentage": 50,
            "tax_rate": 10,
            "fees_rate": 5,
            "income_growth_rate": 0,
        },
        WealthAssumptionsInput(),
    )

    assert response.tool_slug == "investment-evaluation"
    assert response.assumptions_used["total_capital"] == "550000.00"
    assert response.assumptions_used["monthly_net_income"] == "10625.00"
    assert response.assumptions_used["total_income"] == "255000.00"
    assert response.assumptions_used["net_profit"] == "-195000.00"
    assert response.assumptions_used["roi_percent"] == "-35.45"
    assert response.assumptions_used["break_even_months"] == "52"


def test_investment_evaluation_matches_the_page() -> None:
    """The same figures are asserted in frontend/features/wealth/investment-planner.test.ts."""
    inputs = {
        "initial_investment": 500000,
        "additional_costs": 50000,
        "monthly_income": 40000,
        "monthly_expenses": 15000,
        "investment_months": 60,
    }
    service = WealthCalculationService()
    values = service.calculate("investment-evaluation", inputs, WealthAssumptionsInput()).assumptions_used
    assert values["net_profit"] == "950000.00"
    assert values["roi_percent"] == "172.73"
    assert values["break_even_months"] == "22"
    assert values["annualized_return_percent"] == "22.22"

    rising = {**inputs, "income_growth_rate": 5, "expense_growth_rate": 10, "tax_rate": 10}
    values = service.calculate("investment-evaluation", rising, WealthAssumptionsInput()).assumptions_used
    assert values["total_income"] == "1398046.50"


def test_investment_evaluation_handles_zero_income_and_no_break_even() -> None:
    response = WealthCalculationService().calculate(
        "investment-evaluation",
        {
            "initial_investment": 100000,
            "monthly_income": 0,
            "monthly_expenses": 0,
            "investment_months": 12,
        },
        WealthAssumptionsInput(),
    )

    assert response.assumptions_used["monthly_net_income"] == "0.00"
    assert response.assumptions_used["break_even_months"] is None
    assert response.assumptions_used["annualized_return_percent"] is None


def test_investment_evaluation_handles_expenses_above_income_and_negative_profit() -> None:
    response = WealthCalculationService().calculate(
        "investment-evaluation",
        {
            "initial_investment": 100000,
            "monthly_income": 5000,
            "monthly_expenses": 8000,
            "investment_months": 12,
        },
        WealthAssumptionsInput(),
    )

    assert response.assumptions_used["monthly_net_income"] == "-3000.00"
    assert response.assumptions_used["break_even_months"] is None
    assert Decimal(str(response.assumptions_used["net_profit"])) < 0


def test_investment_evaluation_uses_ownership_and_missing_resale_as_zero() -> None:
    response = WealthCalculationService().calculate(
        "investment-evaluation",
        {
            "initial_investment": 100000,
            "monthly_income": 20000,
            "monthly_expenses": 0,
            "investment_months": 12,
            "ownership_percentage": 50,
        },
        WealthAssumptionsInput(),
    )

    assert response.assumptions_used["ownership_percentage"] == "50"
    assert response.assumptions_used["exit_value"] == "0"
    assert response.assumptions_used["monthly_net_income"] == "10000.00"
    assert response.assumptions_used["total_income"] == "120000.00"


def test_investment_evaluation_only_returns_annualized_return_when_valid() -> None:
    valid_response = WealthCalculationService().calculate(
        "investment-evaluation",
        {
            "initial_investment": 100000,
            "monthly_income": 10000,
            "monthly_expenses": 0,
            "investment_months": 12,
        },
        WealthAssumptionsInput(),
    )
    invalid_response = WealthCalculationService().calculate(
        "investment-evaluation",
        {
            "initial_investment": 100000,
            "monthly_income": 0,
            "monthly_expenses": 0,
            "investment_months": 12,
        },
        WealthAssumptionsInput(),
    )

    assert valid_response.assumptions_used["annualized_return_percent"] == "20.00"
    assert invalid_response.assumptions_used["annualized_return_percent"] is None


def test_fdr_monthly_income_uses_principal_not_maturity_value() -> None:
    service = WealthCalculationService()
    response = service.calculate(
        "fdr",
        {"principal": 500000, "years": 3},
        WealthAssumptionsInput(annual_rate=Decimal("9")),
    )

    monthly_income = next(metric["value"] for metric in response.metrics if metric["label"] == "Monthly income equivalent")
    assert monthly_income == Decimal("3375.00")


def test_fdr_tenure_supports_months_and_quarters() -> None:
    service = WealthCalculationService()
    monthly_response = service.calculate(
        "fdr",
        {"principal": 500000, "tenure_value": 6, "tenure_unit": "months"},
        WealthAssumptionsInput(annual_rate=Decimal("9")),
    )
    quarterly_response = service.calculate(
        "fdr",
        {"principal": 500000, "tenure_value": 4, "tenure_unit": "quarters"},
        WealthAssumptionsInput(annual_rate=Decimal("9")),
    )

    assert "6 month(s)" in monthly_response.summary
    assert "4 quarter(s)" in quarterly_response.summary
    assert monthly_response.timeline[-1].label == "In 6 month(s)"
    assert quarterly_response.timeline[-1].label == "In 4 quarter(s)"


def test_fdr_monthly_profit_distribution_changes_headline() -> None:
    service = WealthCalculationService()
    response = service.calculate(
        "fdr",
        {"principal": 500000, "years": 3, "profit_distribution_type": "monthly"},
        WealthAssumptionsInput(annual_rate=Decimal("9")),
    )

    monthly_profit = next(metric["value"] for metric in response.metrics if metric["label"] == "Monthly profit")
    maturity_value = next(metric["value"] for metric in response.metrics if metric["label"] == "Maturity value")
    assert response.headline_label == "Monthly profit"
    assert response.headline_value == Decimal("3375.00")
    assert monthly_profit == Decimal("3375.00")
    assert maturity_value == Decimal("500000")


def test_fdr_source_tax_preset_changes_net_interest() -> None:
    service = WealthCalculationService()
    taxed_response = service.calculate(
        "fdr",
        {"principal": 500000, "years": 3, "source_tax_preset": "15"},
        WealthAssumptionsInput(annual_rate=Decimal("9")),
    )
    net_interest = next(metric["value"] for metric in taxed_response.metrics if metric["label"] == "Net interest earned")
    source_tax = next(metric["value"] for metric in taxed_response.metrics if metric["label"] == "Source tax deduction")
    assert taxed_response.assumptions_used["source_tax_rate"] == "15"
    assert source_tax > Decimal("0")
    assert net_interest == taxed_response.headline_value - Decimal("500000")


def test_dps_applies_source_tax_to_returns_only() -> None:
    service = WealthCalculationService()
    response = service.calculate(
        "dps",
        {"monthly_payment": 10000, "years": 5, "source_tax_preset": "10"},
        WealthAssumptionsInput(annual_rate=Decimal("8")),
    )
    contributed = next(metric["value"] for metric in response.metrics if metric["label"] == "Total contributed")
    source_tax = next(metric["value"] for metric in response.metrics if metric["label"] == "Source tax deduction")
    assert response.headline_value > contributed
    assert source_tax > Decimal("0")
    assert "source tax" in response.summary.lower()


def test_emi_projection_details_add_timeline_and_remaining_balance() -> None:
    service = WealthCalculationService()
    response = service.calculate(
        "emi",
        {
            "principal": 1000000,
            "annual_rate": 12,
            "tenure_months": 60,
            "loan_start_date": "2026-01-01",
            "amount_repaid": 200000,
        },
        WealthAssumptionsInput(),
    )

    assert response.timeline
    assert response.timeline[0].label.startswith("Loan starts (")
    assert response.timeline[-1].label.startswith("Loan paid off (")
    assert any(metric["label"] == "Payoff date" for metric in response.metrics)
    assert any(metric["label"] == "Remaining to pay" for metric in response.metrics)


def test_emi_without_projection_details_has_no_timeline() -> None:
    service = WealthCalculationService()
    response = service.calculate(
        "emi",
        {"principal": 1000000, "annual_rate": 12, "tenure_months": 60},
        WealthAssumptionsInput(),
    )

    assert response.timeline == []


def test_loan_prepayment_comparison_uses_gain_not_full_principal_value() -> None:
    service = WealthComparisonService()
    response = service.evaluate(
        "loan-prepayment-vs-investing",
        WealthComparisonEvaluateRequest(
            left_inputs={"extra_amount": 100000, "loan_rate": 12, "years": 5},
            right_inputs={"extra_amount": 100000, "years": 5},
            assumptions=WealthAssumptionsInput(annual_rate=Decimal("12")),
        ),
    )

    assert response.left.final_value == Decimal("76234.17")
    assert response.right.final_value == Decimal("76234.17")
    assert response.difference_value == Decimal("0.00")


def test_validate_slabs_requires_exactly_one_allowance_band() -> None:
    import pytest

    from app.core.exception_handlers import AppError
    from app.modules.wealth.tax_config.tax_config_validation import SlabInput, validate_slabs

    with pytest.raises(AppError, match="Exactly one allowance slab"):
        validate_slabs([SlabInput(1, False), SlabInput(2, False)])

    with pytest.raises(AppError, match="Exactly one allowance slab"):
        validate_slabs([SlabInput(1, True), SlabInput(2, True)])

    with pytest.raises(AppError, match="Duplicate slab sort_order"):
        validate_slabs([SlabInput(1, True), SlabInput(1, False)])

    validate_slabs([SlabInput(1, True), SlabInput(2, False)])


def _compare(slug: str, left: dict, right: dict):
    return WealthComparisonService().evaluate(
        slug,
        WealthComparisonEvaluateRequest(left_inputs=left, right_inputs=right, assumptions=WealthAssumptionsInput(country_code="BD")),
    )


# The savings-page figures below are asserted against the browser maths in frontend/features/wealth/savings-pages.test.ts.
def test_dps_check_figures_match_the_savings_page() -> None:
    service = WealthCalculationService()
    for monthly, years, expected in ((10000, 10, 1963605), (10000, 7, 1172554), (10000, 5, 756934)):
        result = service.calculate("dps", {"monthly_payment": monthly, "tenure_value": years}, WealthAssumptionsInput(country_code="BD"))
        assert round(result.headline_value) == expected


def test_invest_example_cases_accept_a_negative_yearly_rate() -> None:
    service = WealthCalculationService()
    for rate, expected in ((-3, 592974), (6, 1001336), (12, 1480232)):
        result = service.calculate(
            "compound-growth",
            {"principal": 100000, "monthly_contribution": 5000, "annual_rate": rate, "tenure_value": 10},
            WealthAssumptionsInput(country_code="BD"),
        )
        assert round(result.headline_value) == expected


def test_dps_vs_fdr_comparison_deducts_the_same_tax_as_the_tools() -> None:
    result = _compare("dps-vs-fdr", {"monthly_payment": 10000, "years": 5}, {"principal": 600000, "years": 5})
    assert round(result.left.final_value) == 756934
    assert round(result.right.final_value) == 890857


def test_fdr_vs_stocks_taxes_only_the_fdr_profit() -> None:
    result = _compare("fdr-vs-stocks", {"principal": 500000, "years": 5}, {"principal": 500000, "years": 5})
    assert round(result.left.final_value) == 742381
    assert round(result.right.final_value) == 881171


def test_comparison_keeps_an_entered_zero_rate() -> None:
    result = _compare("dps-vs-fdr", {"monthly_payment": 10000, "annual_rate": 0, "years": 5}, {"principal": 600000, "annual_rate": 0, "years": 5})
    assert result.left.final_value == result.right.final_value == Decimal("600000.00")
