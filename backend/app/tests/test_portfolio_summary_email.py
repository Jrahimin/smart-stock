from datetime import date
from decimal import Decimal

from app.core.enums import ExchangeCode, MarketDataState, PortfolioAttentionCode, PortfolioAttentionSeverity
from app.modules.mail.portfolio_summary_email import build_portfolio_summary_email
from app.modules.portfolios.portfolios_schemas import (
    PortfolioAttentionRead,
    PortfolioPulseRead,
    PortfolioWorkspaceMetaRead,
    PortfolioWorkspaceRead,
)


def _sample_workspace() -> PortfolioWorkspaceRead:
    return PortfolioWorkspaceRead(
        meta=PortfolioWorkspaceMetaRead(
            exchange=ExchangeCode.DSE,
            data_state=MarketDataState.FINALIZED,
            published_market_date=date(2026, 12, 8),
            holding_count=2,
        ),
        pulse=PortfolioPulseRead(
            known_current_value=Decimal("2450.00"),
            portfolio_cash_bdt=Decimal("550.25"),
            total_value_bdt=Decimal("3000.25"),
            known_unrealized_gain_amount=Decimal("120.50"),
            known_unrealized_gain_percent=Decimal("5.15"),
            estimated_daily_change_amount=Decimal("35.00"),
            estimated_daily_change_percent=Decimal("1.43"),
            holding_count=2,
        ),
        attention=[
            PortfolioAttentionRead(
                code=PortfolioAttentionCode.INCOMPLETE_HOLDING,
                severity=PortfolioAttentionSeverity.LOW,
                stock_ids=[],
                symbols=["TRUSTBANK", "RENATA"],
                count=2,
            )
        ],
    )


def test_build_portfolio_summary_email_includes_pulse_and_attention_in_english() -> None:
    subject, body, body_html = build_portfolio_summary_email(
        display_name="Rahim",
        workspace=_sample_workspace(),
        portfolio_url="http://localhost:3000/portfolio",
        locale="en",
    )

    assert subject == "Your portfolio at a glance · 8 Dec 2026"
    assert "Total portfolio value: ৳3,000.25" in body
    assert "Portfolio cash: ৳550.25" in body
    assert "৳3,000.25" in body_html and "৳550.25" in body_html
    assert "Today’s share movement: +৳35 (+1.43%)" in body
    assert "Since purchase: +৳120.50 (+5.15%)" in body
    assert "Shares only" not in body and "Shares only" not in body_html
    assert "Incomplete holding information" in body
    assert "TRUSTBANK" in body
    assert "View portfolio" in body_html
    assert 'lang="en"' in body_html


def test_build_portfolio_summary_email_localizes_bangla_copy() -> None:
    subject, body, body_html = build_portfolio_summary_email(
        display_name="Rahim",
        workspace=_sample_workspace(),
        portfolio_url="http://localhost:3000/portfolio",
        locale="bn",
    )

    assert subject == "এক নজরে আপনার পোর্টফোলিও · ৮ ডিসেম্বর ২০২৬"
    assert "হোল্ডিংয়ের কিছু তথ্য বাকি" in body
    assert "পোর্টফোলিও দেখুন" in body_html
    assert "ক্যাশ ব্যালেন্স সহ বর্তমান পোর্টফোলিও: ৳3,000.25" in body
    assert "ক্যাশ ব্যালেন্স সহ বর্তমান পোর্টফোলিও" in body_html
    assert "পোর্টফোলিও ক্যাশ: ৳550.25" in body
    assert "পোর্টফোলিও ক্যাশ" in body_html
    assert 'lang="bn"' in body_html


def test_email_labels_partial_total():
    workspace = _sample_workspace()
    workspace.pulse.current_value_is_complete = False
    for locale, text in [
        ("en", "Some share values are unavailable"),
        ("bn", "কিছু শেয়ারের মূল্য পাওয়া যায়নি"),
    ]:
        _, body, html = build_portfolio_summary_email(
            display_name="Fixture", workspace=workspace,
            portfolio_url="https://example.test/portfolio", locale=locale,
        )
        assert text in body and text in html


def test_holder_review_projection_is_included_without_changing_legacy_attention_codes():
    workspace = _sample_workspace()
    holder = workspace.attention[0].model_copy(update={"code": PortfolioAttentionCode.HOLDER_REVIEW})
    workspace.attention = []
    workspace.holder_review_attention = holder
    for locale, label in [("en", "Review holder guidance"), ("bn", "হোল্ডিং নিয়ে নতুন পর্যালোচনা আছে")]:
        _, body, html = build_portfolio_summary_email(display_name="Fixture", workspace=workspace,
            portfolio_url="https://example.test/portfolio", locale=locale)
        assert label in body and label in html
    assert workspace.attention == []


def test_email_shows_only_the_highest_priority_note():
    workspace = _sample_workspace()
    workspace.attention.append(workspace.attention[0].model_copy(update={
        "code": PortfolioAttentionCode.SUPPORT_BREAK,
        "severity": PortfolioAttentionSeverity.HIGH,
        "symbols": ["CITYBANK"],
        "count": 1,
    }))
    _, body, html = build_portfolio_summary_email(
        display_name="Fixture", workspace=workspace, portfolio_url="https://example.test/portfolio", locale="en",
    )
    assert "CITYBANK · Support break" in body
    assert "CITYBANK" in html and "Support break" in html
    assert "TRUSTBANK" not in body and "TRUSTBANK" not in html


def test_cash_only_email_omits_empty_sections():
    workspace = _sample_workspace()
    workspace.pulse = PortfolioPulseRead(portfolio_cash_bdt=Decimal("550.25"), total_value_bdt=Decimal("550.25"))
    workspace.attention = []
    _, body, html = build_portfolio_summary_email(
        display_name="Fixture", workspace=workspace, portfolio_url="https://example.test/portfolio", locale="en",
    )
    assert "Total portfolio value: ৳550.25" in body
    assert "Since purchase" not in body and "Since purchase" not in html
    assert "#fbf7ee" not in html
