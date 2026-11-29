from dataclasses import dataclass
from datetime import date
import re
from typing import Literal
from uuid import UUID

from app.models import MarketEvent


EventKind = Literal[
    "BOARD_MEETING", "TRUSTEE_MEETING", "AGM", "EGM", "RECORD_DATE",
    "EARNINGS_RELEASE", "EX_DIVIDEND", "DIVIDEND_PAYMENT", "CORPORATE_ACTION",
]


@dataclass(frozen=True)
class ScheduledEvent:
    stock_id: UUID
    kind: EventKind
    day: date
    announced_on: date
    source_url: str | None
    title: str | None = None
    announcement: str | None = None
    notice_id: str | None = None
    notice_basis: Literal["PUBLICATION", "RECORDED_DATE"] | None = None


_MONTHS = {month: index for index, month in enumerate(
    ("jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"), 1
)}
_MONTH = (
    r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?"
    r"|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)"
)
_DAY = r"\d{1,2}(?:st|nd|rd|th)?"
_DATE = (
    rf"(?P<date>\d{{4}}-\d{{2}}-\d{{2}}|\d{{1,2}}[./-]\d{{1,2}}[./-]\d{{4}}"
    rf"|{_MONTH}\.?\s+{_DAY}(?:,\s*|\s+)\d{{4}}"
    rf"|{_DAY}[\s-]+{_MONTH}\.?[\s,-]+\d{{4}})\b"
)
_WEEKDAY = r"(?:(?:sun|mon|tues|wednes|thurs|fri|satur)day[,]?\s+)?"
_FIXED = r"(?:will be held|is scheduled to be held|has been rescheduled|has been fixed)\s+(?:on|for|to)\s+"
_MEETING_NAMES = {
    "BOARD_MEETING": r"(?:meeting of the board of directors(?: of the company)?|board meeting)",
    "TRUSTEE_MEETING": r"(?:meeting of the trustee committee(?: of the fund)?|trustee(?: committee)? meeting)",
    "AGM": r"(?:annual general meeting(?:\s*\(agm\))?|agm)",
    "EGM": r"(?:extraordinary general meeting(?:\s*\(egm\))?|egm)",
}


def _date_after(pattern: str, message: str) -> date | None:
    match = re.search(pattern + _WEEKDAY + _DATE, message, flags=re.IGNORECASE)
    if not match:
        return None
    raw = match["date"].lower()
    try:
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", raw):
            return date.fromisoformat(raw)
        parts = re.findall(r"[a-z]+|\d+", re.sub(r"(?<=\d)(st|nd|rd|th)\b", "", raw))
        first, second, year = parts
        if first[:3] in _MONTHS:
            return date(int(year), _MONTHS[first[:3]], int(second))
        month = _MONTHS[second[:3]] if second[:3] in _MONTHS else int(second)
        return date(int(year), month, int(first))
    except (ValueError, OverflowError):
        return None


def project_market_notice(notice: MarketEvent) -> list[ScheduledEvent]:
    """Extract explicitly scheduled dates. MarketEvent.event_date is a bulletin date."""
    raw = (notice.metadata_json or {}).get("scheduled_date")
    earnings_date = _date_after(r"^", raw) if notice.event_type.value == "EARNINGS_RELEASE" and isinstance(raw, str) else None
    return [
        ScheduledEvent(notice.stock_id, kind, day, notice.event_date, notice.source_url, notice.title, notice.summary)
        for kind, day in project_scheduled_dates(notice.title, notice.summary, earnings_date).items()
    ]


def project_scheduled_dates(title: str, summary: str | None, explicit_date: date | None) -> dict[EventKind, date]:
    heading = title.casefold()
    message = " ".join((summary or "").split())
    if re.search(r"\b(?:cancellation|cancelled|canceled|postponement|postponed|adjournment|adjourned)\b", heading):
        return {}

    dates: dict[EventKind, date] = {}
    for kind, name in _MEETING_NAMES.items():
        explicit = _date_after(
            rf"\b(?:{name}\s+(?:as per regulation[^.;]{{1,85}}?\s+)?{_FIXED}|(?:date(?:\s*(?:and|&)\s*time)?\s+of\s+(?:the\s+)?"
            rf"(?:\d+(?:st|nd|rd|th)\s+)?{name})(?:\s*\(unchanged\))?\s*(?::|\bto)\s*)",
            message,
        )
        if explicit is None and kind in {"AGM", "EGM"} and re.search(rf"\b{name}\b", heading):
            explicit = _date_after(r"\bdate\s*(?:and|&)\s*time\s*:\s*", message)
        if explicit is not None:
            dates[kind] = explicit

    record_date = _date_after(
        r"\brecord date\s*(?::|i\.e\.\s*,?|(?:has been |is )?fixed\s+(?:on|for)|will be(?: on)?|on)\s*",
        message,
    )
    if record_date is not None:
        dates["RECORD_DATE"] = record_date

    earnings = _date_after(
        r"\bwill (?:organize|hold|publish|release) (?:an? |its )?(?:earnings|financial results)"
        r"(?: disclosure program| release| call)?\b[^.;]{0,300}?\bon\s+",
        message,
    )
    if earnings or explicit_date:
        dates["EARNINGS_RELEASE"] = earnings or explicit_date
    return dates


def superseded_market_dates(notice: MarketEvent, scheduled: list[ScheduledEvent]) -> list[tuple[EventKind, date]]:
    return superseded_dates(notice.title, notice.summary, {event.kind: event.day for event in scheduled})


def superseded_dates(title: str, summary: str | None, scheduled: dict[EventKind, date]) -> list[tuple[EventKind, date]]:
    heading = title.casefold()
    message = " ".join((summary or "").split())
    replacement = _date_after(r"\b(?:instead of|previously scheduled (?:on|for))\s+(?:earlier declared\s+)?", message)
    if replacement is not None and len(scheduled) == 1:
        return [(next(iter(scheduled)), replacement)]
    if not re.search(r"\b(?:cancellation|cancelled|canceled|postponement|postponed|adjournment|adjourned)\b", heading):
        return []
    cancelled = _date_after(r"\b(?:scheduled to be held|scheduled|fixed)\s+(?:on|for)\s+", message)
    if cancelled is None:
        return []
    return [(kind, cancelled) for kind, name in _MEETING_NAMES.items() if re.search(rf"\b{name}\b", heading)]
