"use client";

import {
  AlertTriangle, ArrowRight, CalendarDays, ChevronDown, CircleAlert, Eye, Info, Mail, Megaphone,
  ShieldAlert, TrendingDown,
} from "lucide-react";
import { useId, useState, type CSSProperties } from "react";

import { MarketDataFreshnessBar } from "@/components/layout/market-data-freshness-bar";
import { InfoPanel } from "@/components/ui/info-panel";
import { DashboardLocaleSwitcher } from "@/features/market-dashboard/components/dashboard-locale-switcher";
import { formatNoticeDate } from "@/features/news-timeline/news-timeline-language";
import { portfolioEventId } from "@/features/portfolio/components/portfolio-events";
import { PortfolioCashEditor } from "@/features/portfolio/components/portfolio-cash";
import { usePortfolioEmailPreference } from "@/features/portfolio/hooks/use-portfolio-email-preference";
import { portfolioCashLanguage, portfolioLanguage } from "@/features/portfolio/portfolio-language";
import {
  financialTone, formatPortfolioMoney, formatSignedPercent, visiblePortfolioAttention,
} from "@/features/portfolio/view-models/portfolio-view-model";
import type { BackendPortfolioWorkspaceDto, PortfolioAttentionCode } from "@/lib/api/backend-api-types";
import type { PortfolioUpcomingEventDto } from "@/lib/api/portfolio-api";
import { shortTradeDate } from "@/lib/formatters/trader-formatters";
import type { AppLocale } from "@/lib/locale/app-locale";

import "./portfolio-hero.css";

const attentionIcons: Record<PortfolioAttentionCode, typeof AlertTriangle> = {
  HOLDER_REVIEW: Eye,
  SUPPORT_BREAK: ShieldAlert,
  SELL_OR_REDUCE: TrendingDown,
  PRICE_QUALITY: CircleAlert,
  ELEVATED_RISK: ShieldAlert,
  INCOMPLETE_HOLDING: CircleAlert,
  HIGH_CONCENTRATION: AlertTriangle,
  WATCH_RESISTANCE: Eye,
  UNUSUAL_VOLUME: TrendingDown,
  IMPORTANT_EVENT: Megaphone,
};

const attentionPriority = { HIGH: 0, MEDIUM: 1, LOW: 2, INFO: 3 };

type PortfolioHeroProps = {
  data: BackendPortfolioWorkspaceDto;
  locale: AppLocale;
  completedCount: number;
  selectedCode: string | null;
  nearestEvent?: PortfolioUpcomingEventDto;
  onUpcomingSelect: (id: string) => void;
  onAttentionSelect: (code: PortfolioAttentionCode | null, ids: string[]) => void;
  onCompleteHoldings: () => void;
};

function PortfolioHeroChange({ label, amount, percent, coverage, total, complete, unavailable, locale, sessionDate, stale }: {
  label: string;
  amount: string;
  percent: string | null;
  coverage: number;
  total: number;
  complete: boolean;
  unavailable: string;
  locale: AppLocale;
  sessionDate?: string | null;
  stale?: boolean;
}) {
  const t = portfolioLanguage[locale];
  const value = coverage > 0 ? amount : null;
  const tone = financialTone(value);
  const formatted = formatPortfolioMoney(value, locale)
    .replace(/^-/, "−")
    .replace(/\.\d$/, (fraction) => `${fraction}0`);
  const signed = tone === "positive" ? `+${formatted}` : formatted;

  return (
    <div className="portfolio-hero-metric">
      <dt>{label} <small className="portfolio-shares-only">{portfolioCashLanguage[locale].sharesOnly}</small></dt>
      <dd className={`portfolio-hero-amount is-${tone}`} data-long={signed.length > 13}
        style={{ "--portfolio-hero-amount-length": signed.length } as CSSProperties}>{signed}</dd>
      {value !== null && percent !== null && (
        <dd className={`portfolio-hero-percent is-${financialTone(percent)}`}>({formatSignedPercent(percent).replace(/^-/, "−")})</dd>
      )}
      {!complete && (
        <dd className="portfolio-hero-coverage">
          {value === null ? unavailable : (
            <>
              <span className="portfolio-partial-flag">{t.partialAccount}</span>
              {" · "}{t.hero.metricCoverage(coverage, total)}
            </>
          )}
        </dd>
      )}
      {sessionDate && <dd className="portfolio-hero-coverage portfolio-hero-session-date" data-stale={stale || undefined}>
        {t.hero.lastSession} · <time dateTime={sessionDate}>{formatNoticeDate(sessionDate, locale, true)}</time>
      </dd>}
    </div>
  );
}

function PortfolioHeroEmail({ locale }: { locale: AppLocale }) {
  const t = portfolioLanguage[locale];
  const { enabled, ready, saving, toggle } = usePortfolioEmailPreference(locale);
  const state = enabled ? t.emailSummaryEnabled : t.emailSummaryDisabled;

  return (
    <div className="portfolio-hero-email" data-enabled={enabled} aria-busy={!ready || saving}>
      <label className="portfolio-hero-email-label">
        <span className="portfolio-hero-email-icon"><Mail size={17} aria-hidden="true" /></span>
        <span className="portfolio-hero-email-copy">
          <strong>{t.emailSummary}</strong>
          <span>{ready ? state : t.hero.preferenceLoading}</span>
        </span>
        <input
          aria-label={t.emailSummary}
          aria-disabled={saving}
          checked={enabled}
          disabled={!ready}
          onChange={(event) => {
            if (!saving) toggle(event.target.checked);
          }}
          role="switch"
          type="checkbox"
        />
        <span className="portfolio-hero-email-track" aria-hidden="true" />
      </label>
      <InfoPanel
        label={t.hero.deliveryDetails}
        title={t.emailSummary}
        locale={locale}
        triggerClassName="portfolio-hero-info"
        triggerContent={<Info size={15} aria-hidden="true" />}
      >
        <p>{t.emailSummaryDetail}</p>
        <p>{t.emailSummaryNote}</p>
      </InfoPanel>
    </div>
  );
}

export function PortfolioHero({
  data, locale, completedCount, selectedCode, nearestEvent, onUpcomingSelect, onAttentionSelect, onCompleteHoldings,
}: PortfolioHeroProps) {
  const t = portfolioLanguage[locale];
  const { pulse, meta } = data;
  const [expanded, setExpanded] = useState(false);
  const moreId = useId();
  const needsSetup = completedCount < pulse.holding_count;
  const gainCoverage = data.holdings.filter((holding) => holding.unrealized_gain_amount != null).length;
  const sessionCoverage = data.holdings.filter((holding) => holding.estimated_daily_change_amount != null).length;
  const cashCopy = portfolioCashLanguage[locale];
  const cash = pulse.portfolio_cash_bdt ?? "0";
  const hasKnownValue = pulse.holding_count === 0 || pulse.valued_holding_count > 0 || Number(cash) > 0;
  const currentValue = formatPortfolioMoney(hasKnownValue ? pulse.total_value_bdt ?? pulse.known_current_value : null, locale);
  const attention = visiblePortfolioAttention(data).filter(item => !nearestEvent || item.code !== "IMPORTANT_EVENT");
  if (data.holder_review_attention && !attention.some(item => item.code === "HOLDER_REVIEW")) {
    attention.push(data.holder_review_attention);
  }
  attention.sort((a, b) => attentionPriority[a.severity] - attentionPriority[b.severity]);
  const visible = attention.slice(0, nearestEvent ? 1 : 2);
  const remaining = attention.slice(visible.length);

  function renderAlert(item: BackendPortfolioWorkspaceDto["attention"][number]) {
    const selected = selectedCode === item.code;
    const Icon = attentionIcons[item.code];
    const reason = t.attentionLabels[item.code];
    return (
      <button
        aria-label={[item.symbols.join(", "), reason].filter(Boolean).join(" · ")}
        aria-pressed={selected}
        className={`portfolio-hero-alert severity-${item.severity.toLowerCase()}`}
        data-code={item.code}
        key={item.code}
        onClick={() => onAttentionSelect(selected ? null : item.code, item.stock_ids)}
        type="button"
      >
        <Icon className="portfolio-hero-alert-icon" size={16} aria-hidden="true" />
        <span>
          {item.symbols[0] && <><strong>{item.symbols[0]}{item.count > 1 ? ` +${item.count - 1}` : ""}</strong> · </>}
          {reason}
        </span>
        <ArrowRight size={14} aria-hidden="true" />
      </button>
    );
  }

  return (
    <header className="portfolio-hero" aria-labelledby="portfolio-hero-title" lang={locale}>
      <div className="portfolio-hero-grid">
        <div className="portfolio-hero-heading">
          <h1 id="portfolio-hero-title">{t.title}</h1>
          <InfoPanel
            label={t.valueCoverage}
            locale={locale}
            triggerClassName="portfolio-hero-info"
            triggerContent={<Info size={16} aria-hidden="true" />}
          >
            <p>{t.valueMethod}</p>
            <p>{t.knownInvestment}{": "}{formatPortfolioMoney(completedCount > 0 ? pulse.known_invested_amount : null, locale)}</p>
            {pulse.holding_count > 0 ? (
              <>
                <p>{t.coverage(pulse.valued_holding_count, pulse.holding_count)}</p>
                <p>{t.setupProgress(completedCount, pulse.holding_count)}</p>
              </>
            ) : <p>{t.hero.noHoldings}</p>}
            {!pulse.invested_amount_is_complete && <p>{t.partialInvestment}</p>}
            <p>{t.partialPL}</p>
            {!pulse.daily_change_is_complete && <p>{t.partialDaily}</p>}
          </InfoPanel>
        </div>
        <div className="portfolio-hero-tools">
          <MarketDataFreshnessBar exchange={meta.exchange} locale={locale} refreshFeedback={t.hero.refresh} />
          <DashboardLocaleSwitcher ariaLabel={t.hero.language} locale={locale} variant="compact" />
        </div>
        <dl className="portfolio-hero-metrics">
          <div className="portfolio-hero-metric is-primary">
            <dt>{cashCopy.total}</dt>
            <dd className="portfolio-hero-amount" data-long={currentValue.length > 13}
              style={{ "--portfolio-hero-amount-length": currentValue.length } as CSSProperties}>
              {currentValue}
            </dd>
            <PortfolioCashEditor balance={cash} locale={locale} />
            {pulse.holding_count === 0 ? (
              <dd className="portfolio-hero-coverage">{t.hero.noHoldings}</dd>
            ) : (
              <dd className="portfolio-hero-coverage">
                <span className={pulse.current_value_is_complete ? "sr-only" : undefined}>
                  {pulse.valued_holding_count < pulse.holding_count || pulse.current_value_is_complete
                    ? t.coverage(pulse.valued_holding_count, pulse.holding_count)
                    : t.hero.valuePartial}
                </span>
                {needsSetup && <button type="button" onClick={onCompleteHoldings}>{t.completeHoldings}</button>}
              </dd>
            )}
          </div>
          <PortfolioHeroChange label={t.hero.sinceCost} amount={pulse.known_unrealized_gain_amount}
            percent={pulse.known_unrealized_gain_percent} complete={pulse.unrealized_gain_is_complete}
            coverage={gainCoverage} total={pulse.holding_count} unavailable={t.hero.costUnavailable} locale={locale} />
          <PortfolioHeroChange label={t.hero.sessionChange} amount={pulse.estimated_daily_change_amount}
            percent={pulse.estimated_daily_change_percent} complete={pulse.daily_change_is_complete}
            coverage={sessionCoverage} total={pulse.holding_count} unavailable={t.hero.sessionUnavailable} locale={locale}
            sessionDate={meta.published_market_date} stale={meta.data_state === "STALE"} />
        </dl>
        <div className="portfolio-hero-art" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/portfolio-statements.webp" alt="" width={620} height={520} />
        </div>
        <PortfolioHeroEmail locale={locale} />
        <div className="portfolio-hero-strip">
          <span className="portfolio-hero-signal">
            {meta.decision_session_date ? (
              <>{t.hero.signal} · <time dateTime={meta.decision_session_date} title={formatNoticeDate(meta.decision_session_date, locale, true)}>{shortTradeDate(meta.decision_session_date, locale)}</time></>
            ) : t.hero.signalUnavailable}
          </span>
          {attention.length > 0 || nearestEvent ? (
            <section className="portfolio-attention portfolio-hero-attention" aria-label={t.attention}>
              <div className="portfolio-attention-list">
                {visible.map(renderAlert)}
                {nearestEvent && (
                  <a className="portfolio-hero-alert" data-code="IMPORTANT_EVENT" href={`#${portfolioEventId(nearestEvent)}`}
                    aria-label={`${t.events.next} · ${nearestEvent.symbol} · ${t.events.kinds[nearestEvent.kind]} · ${formatNoticeDate(nearestEvent.date, locale)}`}
                    onClick={event => {
                      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                      event.preventDefault();
                      onUpcomingSelect(portfolioEventId(nearestEvent));
                    }}>
                    <CalendarDays className="portfolio-hero-alert-icon" size={16} aria-hidden="true" />
                    <span><strong>{nearestEvent.symbol}</strong> · {t.events.kinds[nearestEvent.kind]}</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </a>
                )}
              </div>
              {remaining.length > 0 && (
                <button
                  aria-controls={moreId}
                  aria-expanded={expanded}
                  className="portfolio-attention-more"
                  onClick={() => setExpanded((value) => !value)}
                  type="button"
                >
                  {expanded ? t.showLess : `${t.hero.moreAlerts} (${remaining.length.toLocaleString(locale === "bn" ? "bn-BD" : "en-GB")})`}
                  <ChevronDown size={13} aria-hidden="true" />
                </button>
              )}
            </section>
          ) : meta.decision_session_date && data.attention.length === 0 && pulse.holding_count > 0 ? (
            <span className="portfolio-hero-no-alerts">{t.hero.noAlerts}</span>
          ) : null}
        </div>
        {remaining.length > 0 && (
          <div className="portfolio-hero-additional" id={moreId} hidden={!expanded}>{expanded && remaining.map(renderAlert)}</div>
        )}
      </div>
    </header>
  );
}
