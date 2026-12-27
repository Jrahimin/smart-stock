"""What My Money emails say, and when. Two kinds only: this month's dates, and a maturity."""

from dataclasses import dataclass
from datetime import date
from html import escape

from app.modules.wealth.money.money_schemas import HoldingView, MoneyView, ScheduleItem

# If the job misses a day, the monthly list may still go out until this day of the month.
LAST_DAY_FOR_MONTH = 3
DAYS_BEFORE = 7
MONTHS = {
    "bn": "জানুয়ারি ফেব্রুয়ারি মার্চ এপ্রিল মে জুন জুলাই আগস্ট সেপ্টেম্বর অক্টোবর নভেম্বর ডিসেম্বর".split(),
    "en": "January February March April May June July August September October November December".split(),
}
TYPES = {"sanchayapatra": ("সঞ্চয়পত্র", "Sanchayapatra"), "loan": ("লোন", "Loan")}
KINDS = {
    "dps": ("কিস্তি", "instalment"),
    "loan": ("EMI", "EMI"),
    "receive": ("লাভ", "profit"),
    "mature": ("ম্যাচিওরিটি", "matures"),
}


@dataclass(frozen=True)
class Message:
    key: str
    subject: str
    lines: list[str]


def _digits(text: str, locale: str) -> str:
    return text.translate(str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")) if locale == "bn" else text


def _taka(value: float, locale: str) -> str:
    whole = str(round(value))
    head, tail = whole[:-3], whole[-3:]
    while head:
        head, tail = head[:-2], f"{head[-2:]},{tail}"
    return "৳" + _digits(tail, locale)


def _day(on: date, locale: str) -> str:
    return _digits(f"{on.day} {MONTHS[locale][on.month - 1]}", locale)


def _title(paper: HoldingView, locale: str) -> str:
    return paper.name or TYPES.get(paper.type, (paper.type.upper(),) * 2)[locale == "en"]


def _line(paper: HoldingView, item: ScheduleItem, locale: str) -> str:
    kind = KINDS[paper.type if item.kind == "pay" else item.kind][locale == "en"]
    return f"{_day(item.on, locale)}: {_title(paper, locale)}, {kind}, {_taka(item.amount, locale)}"


def messages_for(view: MoneyView, locale: str) -> list[Message]:
    today, bn = view.today, locale == "bn"
    found: list[Message] = []
    open_dates = [
        (paper, item)
        for paper in view.holdings
        for item in paper.schedule
        if item.status in ("ahead", "due")
    ]
    month = sorted(
        ((p, i) for p, i in open_dates if (i.on.year, i.on.month) == (today.year, today.month)),
        key=lambda pair: pair[1].on,
    )
    if month and today.day <= LAST_DAY_FOR_MONTH:
        name = MONTHS[locale][today.month - 1]
        found.append(
            Message(
                key=f"month:{today:%Y-%m}",
                subject=f"{name} মাসের তারিখগুলো" if bn else f"Your dates in {name}",
                lines=[_line(paper, item, locale) for paper, item in month],
            )
        )
    for paper, item in open_dates:
        left = (item.on - today).days
        if item.kind != "mature" or not -DAYS_BEFORE <= left <= DAYS_BEFORE:
            continue
        title, day = _title(paper, locale), _day(item.on, locale)
        if left > 0:
            subject = f"{title}: {day} মেয়াদ শেষ" if bn else f"{title} matures on {day}"
            text = (
                f"প্রায় {_taka(item.amount, locale)} আসার কথা। টাকাটা দিয়ে কী করবেন, এখনই ভেবে রাখতে পারেন।"
                if bn
                else f"About {_taka(item.amount, locale)} should come in. You have a few days to think about what to do with it."
            )
        else:
            subject = f"{title}: মেয়াদ শেষ হলো" if bn else f"{title} has matured"
            text = (
                "টাকাটা পেলে My Money-তে জানিয়ে দিন। না জানানো পর্যন্ত হিসাবে ধরা হবে না।"
                if bn
                else "When the money reaches you, tell My Money. It is not counted until you do."
            )
        when = "soon" if left > 0 else "today"
        found.append(Message(f"{when}:{paper.id}:{item.on:%Y%m%d}", subject, [text]))
    return found


def compose(message: Message, *, name: str, url: str, stop_url: str, locale: str) -> tuple[str, str]:
    """Plain text and HTML of the same message."""
    bn = locale == "bn"
    hello = f"{name}," if name else ""
    action = "My Money খুলুন" if bn else "Open My Money"
    note = (
        "তারিখ আর অঙ্ক আপনার দেওয়া তথ্য থেকে। ব্যাংকের হিসাবে একটু কমবেশি হতে পারে।"
        if bn
        else "Dates and amounts come from what you entered. The bank's figures can differ a little."
    )
    stop = "এই মেইল আর চাই না" if bn else "Stop these emails"
    text = "\n".join([hello, "", *message.lines, "", f"{action}: {url}", "", note, f"{stop}: {stop_url}"])
    rows = "".join(
        f'<p style="margin:0;padding:10px 0;border-bottom:1px solid #d8e4df">{escape(line)}</p>'
        for line in message.lines
    )
    html = (
        '<div style="font:16px/1.6 sans-serif;color:#10251f;max-width:520px;margin:auto;padding:20px">'
        f'<h1 style="font-size:22px;color:#08775a;margin:0 0 6px">{escape(message.subject)}</h1>'
        f"<p>{escape(hello)}</p>{rows}"
        f'<p style="padding:18px 0"><a href="{escape(url)}" style="background:#0a6b52;color:#fff;'
        f'padding:12px 20px;border-radius:12px;text-decoration:none">{action}</a></p>'
        f'<p style="font-size:14px;color:#556862">{note}<br>'
        f'<a href="{escape(stop_url)}" style="color:#556862">{stop}</a></p></div>'
    )
    return text, html
