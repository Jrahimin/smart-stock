from __future__ import annotations

from decimal import Decimal
from html import escape
from urllib.parse import urljoin

from app.core.enums import PortfolioAttentionSeverity
from app.modules.mail.portfolio_summary_email_language import (
    attention_label,
    get_portfolio_summary_email_language,
    session_date_label,
)
from app.modules.portfolios.portfolios_schemas import PortfolioWorkspaceRead


ATTENTION_PRIORITY = {severity: rank for rank, severity in enumerate(PortfolioAttentionSeverity)}


def _money(value: Decimal, *, fixed: bool = False) -> str:
    amount = f"{abs(value):,.2f}"
    if not fixed:
        amount = amount.removesuffix(".00")
    return f"{'-' if value < 0 else ''}৳{amount}"


def _movement(amount: Decimal, percent: Decimal | None) -> tuple[str, str, str]:
    if percent is None:
        return "—", "", "#526079"
    color = "#aa302c" if amount < 0 else "#414d66"
    if amount > 0:
        color = "#087857"
    sign = "+" if amount > 0 else ""
    return f"{sign}{_money(amount)}", f"({percent:+.2f}%)" if percent else "(0.00%)", color


def build_portfolio_summary_email(
    *,
    display_name: str,
    workspace: PortfolioWorkspaceRead,
    portfolio_url: str,
    locale: str | None = None,
) -> tuple[str, str, str]:
    copy = get_portfolio_summary_email_language(locale)
    trade_date = workspace.meta.published_market_date
    date_label = session_date_label(trade_date, locale) if trade_date else ""
    subject = f"{copy['subject']} · {date_label}" if date_label else copy["subject"]
    pulse = workspace.pulse
    total = _money(pulse.total_value_bdt)
    cash = _money(pulse.portfolio_cash_bdt, fixed=True)
    metrics = (
        (copy["estimated_daily_movement"], _movement(pulse.estimated_daily_change_amount, pulse.estimated_daily_change_percent)),
        (copy["known_unrealized_pl"], _movement(pulse.known_unrealized_gain_amount, pulse.known_unrealized_gain_percent)),
    )

    attention_items = list(workspace.attention)
    if workspace.holder_review_attention:
        attention_items.append(workspace.holder_review_attention)
    attention = min(attention_items, key=lambda item: ATTENTION_PRIORITY[item.severity], default=None)
    attention_title = attention_label(locale, attention.code) if attention else ""
    attention_symbol = attention.symbols[0] if attention and attention.symbols else ""
    if attention and attention_symbol and attention.count > 1:
        attention_symbol = f"{attention_symbol} +{attention.count - 1}"

    plain_lines = [f"StockWealth BD · {display_name}"]
    if date_label:
        plain_lines.append(date_label)
    plain_lines.extend(["", f"{copy['known_current_value']}: {total}", f"{copy['portfolio_cash']}: {cash}"])
    if not pulse.current_value_is_complete:
        plain_lines.append(copy["partial_value"])
    if pulse.holding_count:
        plain_lines.append("")
        plain_lines.extend(f"{label}: {amount} {percent}".rstrip() for label, (amount, percent, _) in metrics)
    if attention_title:
        plain_lines.extend(["", f"{attention_symbol} · {attention_title}" if attention_symbol else attention_title])
    plain_lines.extend(["", f"{copy['open_portfolio']}: {portfolio_url}"])

    partial_html = (
        f'<p style="margin:8px 0 0;color:#765927;font-size:12px;line-height:1.5;">'
        f'{escape(copy["partial_value"])}</p>'
        if not pulse.current_value_is_complete else ""
    )
    metrics_html = ""
    if pulse.holding_count:
        cells = []
        for index, (label, (amount, percent, color)) in enumerate(metrics):
            divider = "padding-left:14px;border-left:1px solid #dde2ed;" if index else "padding-right:10px;"
            cells.append(f"""
                <td width="50%" valign="top" style="{divider}overflow-wrap:anywhere;">
                  <div style="font-size:13px;color:#414d66;">{escape(label)}</div>
                  <strong style="font-size:16px;color:{color};">{amount}</strong>
                  <span style="font-size:12px;font-weight:bold;white-space:nowrap;color:{color};">{percent}</span>
                </td>""")
        metrics_html = f"""
            <tr><td style="padding-top:15px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="table-layout:fixed;">
                <tr>{"".join(cells)}</tr>
              </table>
            </td></tr>"""

    attention_html = ""
    if attention_title:
        symbol = f'<strong style="color:#242c42;">{escape(attention_symbol)}</strong> ' if attention_symbol else ""
        attention_html = f"""
            <tr><td style="padding-top:16px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr><td bgcolor="#fbf7ee" style="padding:8px 11px;border-left:3px solid #d6a658;border-radius:5px;font-size:14px;color:#475570;">
                  {symbol}{escape(attention_title)}
                </td></tr>
              </table>
            </td></tr>"""

    icon_url = escape(urljoin(portfolio_url, "/stock-favicon-32.png"))
    body_html = f"""<!DOCTYPE html>
<html lang="{escape(copy['html_lang'])}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{escape(subject)}</title>
  <style>
    @media screen and (max-width:445px) {{
      .email-outer {{ padding:12px !important; }}
      .email-inner {{ padding:16px !important; }}
      .email-balance {{ padding:13px !important; }}
    }}
  </style>
</head>
<body style="margin:0;padding:0;background:#edf0f7;color:#171d2c;font-family:'Nirmala UI','Segoe UI',Arial,sans-serif;line-height:1.5;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#edf0f7">
    <tr><td class="email-outer" align="center" style="padding:28px 16px;">
      <!--[if mso]><table role="presentation" width="570" align="center" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#ffffff" style="max-width:570px;border:1px solid #d9deec;border-radius:18px;box-shadow:0 12px 32px #222c4c12;">
        <tr><td class="email-inner" style="padding:22px 24px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
            <tr>
              <td style="font:700 14px/1.5 'Segoe UI',Arial,sans-serif;color:#4b3cce;">
                <img src="{icon_url}" alt="" width="23" height="23" style="vertical-align:middle;margin-right:6px;">StockWealth BD
              </td>
              <td align="right" style="font-size:13px;color:#526079;">{escape(date_label)}</td>
            </tr>
            <tr><td colspan="2" style="padding-top:16px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr><td class="email-balance" bgcolor="#f1efff" style="padding:16px 18px;border:1px solid #dcd6ff;border-radius:12px;background-image:linear-gradient(122deg,#f6f5ff,#ebe7fc);">
                  <h1 style="margin:0;font-size:16px;line-height:1.45;font-weight:700;color:#42377e;">{escape(copy['known_current_value'])}</h1>
                  <div style="margin-top:3px;font-size:38px;font-weight:700;line-height:1.25;overflow-wrap:anywhere;">{total}</div>
                  <div style="margin-top:6px;font-size:14px;color:#535671;">{escape(copy['portfolio_cash'])} &nbsp;<strong style="color:#171d2c;">{cash}</strong></div>
                  {partial_html}
                </td></tr>
              </table>
            </td></tr>
            <tr><td colspan="2">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                {metrics_html}
                {attention_html}
                <tr><td style="padding-top:17px;">
                  <table role="presentation" cellspacing="0" cellpadding="0">
                    <tr><td bgcolor="#4d3cdd" style="border-radius:8px;mso-padding-alt:8px 14px;">
                      <a href="{escape(portfolio_url)}" style="display:inline-block;padding:8px 14px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;">{escape(copy['open_portfolio'])} →</a>
                    </td></tr>
                  </table>
                </td></tr>
              </table>
            </td></tr>
          </table>
        </td></tr>
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td></tr>
  </table>
</body>
</html>"""

    return subject, "\n".join(plain_lines), body_html
