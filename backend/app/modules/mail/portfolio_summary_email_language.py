from __future__ import annotations

from datetime import date
from typing import Literal, TypedDict

from app.core.enums import PortfolioAttentionCode

AppLocale = Literal["en", "bn"]
DEFAULT_LOCALE: AppLocale = "bn"
SUPPORTED_LOCALES: frozenset[AppLocale] = frozenset({"en", "bn"})


class PortfolioSummaryEmailLanguage(TypedDict):
    html_lang: str
    subject: str
    known_current_value: str
    portfolio_cash: str
    partial_value: str
    known_unrealized_pl: str
    estimated_daily_movement: str
    open_portfolio: str


MONTHS = {
    "en": ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"),
    "bn": (
        "জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন",
        "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর",
    ),
}
BANGLA_DIGITS = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")


ATTENTION_LABELS: dict[AppLocale, dict[PortfolioAttentionCode, str]] = {
    "en": {
        PortfolioAttentionCode.HOLDER_REVIEW: "Review holder guidance",
        PortfolioAttentionCode.SUPPORT_BREAK: "Support break",
        PortfolioAttentionCode.SELL_OR_REDUCE: "SELL or REDUCE signal",
        PortfolioAttentionCode.PRICE_QUALITY: "Stale, suspended, or uncertain price",
        PortfolioAttentionCode.ELEVATED_RISK: "Elevated risk",
        PortfolioAttentionCode.INCOMPLETE_HOLDING: "Incomplete holding information",
        PortfolioAttentionCode.HIGH_CONCENTRATION: "High position concentration",
        PortfolioAttentionCode.WATCH_RESISTANCE: "Approaching resistance",
        PortfolioAttentionCode.UNUSUAL_VOLUME: "Unusual price and volume",
        PortfolioAttentionCode.IMPORTANT_EVENT: "Important company event",
    },
    "bn": {
        PortfolioAttentionCode.HOLDER_REVIEW: "হোল্ডিং নিয়ে নতুন পর্যালোচনা আছে",
        PortfolioAttentionCode.SUPPORT_BREAK: "দাম সাপোর্টের নিচে নেমেছে",
        PortfolioAttentionCode.SELL_OR_REDUCE: "বিক্রি বা কমানোর সিগন্যাল",
        PortfolioAttentionCode.PRICE_QUALITY: "দামের তথ্য একবার দেখে নিন",
        PortfolioAttentionCode.ELEVATED_RISK: "ঝুঁকি বেশি",
        PortfolioAttentionCode.INCOMPLETE_HOLDING: "হোল্ডিংয়ের কিছু তথ্য বাকি",
        PortfolioAttentionCode.HIGH_CONCENTRATION: "পোর্টফোলিওতে এই শেয়ারের ওজন বেশি",
        PortfolioAttentionCode.WATCH_RESISTANCE: "রেজিস্ট্যান্সের কাছাকাছি",
        PortfolioAttentionCode.UNUSUAL_VOLUME: "দাম ও লেনদেনে অস্বাভাবিক পরিবর্তন",
        PortfolioAttentionCode.IMPORTANT_EVENT: "কোম্পানির গুরুত্বপূর্ণ খবর",
    },
}

EMAIL_LANGUAGE: dict[AppLocale, PortfolioSummaryEmailLanguage] = {
    "en": {
        "html_lang": "en",
        "subject": "Your portfolio at a glance",
        "known_current_value": "Total portfolio value",
        "portfolio_cash": "Portfolio cash",
        "partial_value": "Some share values are unavailable. This total includes only available values.",
        "known_unrealized_pl": "Since purchase",
        "estimated_daily_movement": "Today’s share movement",
        "open_portfolio": "View portfolio",
    },
    "bn": {
        "html_lang": "bn",
        "subject": "এক নজরে আপনার পোর্টফোলিও",
        "known_current_value": "ক্যাশ ব্যালেন্স সহ বর্তমান পোর্টফোলিও",
        "portfolio_cash": "পোর্টফোলিও ক্যাশ",
        "partial_value": "কিছু শেয়ারের মূল্য পাওয়া যায়নি। মোটে শুধু পাওয়া মূল্যগুলো যোগ হয়েছে।",
        "known_unrealized_pl": "কেনা দামের তুলনায়",
        "estimated_daily_movement": "আজ শেয়ারের ওঠানামা",
        "open_portfolio": "পোর্টফোলিও দেখুন",
    },
}

def parse_app_locale(value: str | None) -> AppLocale:
    if value in SUPPORTED_LOCALES:
        return value  # type: ignore[return-value]
    return DEFAULT_LOCALE


def get_portfolio_summary_email_language(locale: str | None) -> PortfolioSummaryEmailLanguage:
    return EMAIL_LANGUAGE[parse_app_locale(locale)]


def attention_label(locale: str | None, code: PortfolioAttentionCode) -> str:
    labels = ATTENTION_LABELS[parse_app_locale(locale)]
    return labels.get(code, code.value.replace("_", " ").title())


def session_date_label(session_date: date, locale: str | None) -> str:
    language = parse_app_locale(locale)
    month = MONTHS[language][session_date.month - 1]
    label = f"{session_date.day} {month} {session_date.year}"
    return label.translate(BANGLA_DIGITS) if language == "bn" else label
