"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState, type CSSProperties } from "react";

import { dateLabel } from "@/features/global-markets/market-data";
import { WealthOverviewGuide } from "@/features/guide/components/wealth-overview-guide";
import { carryTo } from "@/features/wealth/components/savings/savings-carry";
import { MarkedSlider, percentText } from "@/features/wealth/components/savings/savings-inputs";
import { fitText, HeroImage, SavingsPage, useCountUp } from "@/features/wealth/components/savings/savings-page";
import savings from "@/features/wealth/components/savings/savings.module.css";
import { useLandingPrices, useSavedMoney } from "@/features/wealth/hooks/use-wealth-landing";
import { Thing } from "@/features/wealth/money/money-art";
import { formatRate, formatTaka, localizeDigits } from "@/features/wealth/lib/wealth-formatters";
import { buildLandingDelay, LANDING_DELAY, LANDING_EXAMPLE, LANDING_GOLD_BACK } from "@/features/wealth/view-models/wealth-landing-view-model";
import { getWealthLandingCopy, type WealthLandingCopy } from "@/features/wealth/wealth-landing-language";
import { DEFAULT_LOCALE, type AppLocale } from "@/lib/locale/app-locale";

import styles from "./wealth-landing.module.css";

type SectionProps = { copy: WealthLandingCopy; locale: AppLocale };

/** Tool names stay in English in both languages, like the menus. */
const TOOLS = [
  { art: "dps", href: "/wealth/tools/dps", id: "dps", name: "DPS" },
  { art: "fdr", href: "/wealth/tools/fdr", id: "fdr", name: "FDR" },
  { art: "sanchayapatra", href: "/wealth/tools/sanchayapatra", id: "sanchayapatra", name: "Sanchayapatra" },
  { art: "invest", href: "/tools/invest", id: "invest", name: "Invest" },
  { art: "loan", href: "/wealth/tools/emi", id: "emi", name: "Loan / EMI" },
  { art: "zakat-box", href: "/wealth/tools/zakat", id: "zakat", name: "Zakat" },
] as const;

const MORE_TOOLS = [
  { href: "/wealth/tools/retirement", label: "Retirement" },
  { href: "/wealth/tools/cagr", label: "CAGR" },
  { href: "/wealth/compare/dps-vs-fdr", label: "DPS vs FDR" },
];

export function WealthWorkspaceView({ locale = DEFAULT_LOCALE }: { locale?: AppLocale }) {
  const copy = getWealthLandingCopy(locale);
  return (
    <SavingsPage locale={locale}>
      <WealthOverviewGuide locale={locale} />
      <div className={styles.stack}>
        <DelayHero copy={copy} locale={locale} />

        <div className={styles.features}>
          <MoneyCard copy={copy} locale={locale} />
          <MarketsCard copy={copy} locale={locale} />
          <TaxCard copy={copy} />
        </div>

        <h2 className={styles.heading}>{copy.tools.title}</h2>
        <nav aria-label={copy.tools.title} className={styles.tools} data-guide="wealth-questions">
          {TOOLS.map((tool) => (
            <Link href={tool.href} key={tool.id}>
              <HeroImage art={tool.art} className={styles.toolArt} />
              <span><b>{tool.name}</b><small>{copy.tools[tool.id]}</small></span>
            </Link>
          ))}
        </nav>
        <nav aria-label={copy.more} className={styles.more}>
          {MORE_TOOLS.map((tool) => <Link href={tool.href} key={tool.href}>{tool.label}</Link>)}
        </nav>
      </div>
    </SavingsPage>
  );
}

/** An invitation for new visitors, their own saved money for returning ones. Never an example amount. */
function MoneyCard({ copy, locale }: SectionProps) {
  const saved = useSavedMoney();
  const text = copy.myMoney;
  return (
    <Link className={`${styles.feature} ${styles.money}`} data-guide="wealth-snapshot" href="/wealth/snapshot">
      <span className={styles.words}>
        <small>My Money</small>
        {saved ? <><b>{text.have}</b><strong className={styles.have}>{formatTaka(saved.have, locale)}</strong></> : <b>{text.title}</b>}
        <span className={styles.start}>{saved ? text.open : text.start}<ArrowRight aria-hidden="true" size={16} /></span>
      </span>
      <span className={`${styles.stage} ${styles.shelf}`}><i aria-hidden="true" /><Thing type="fdr" /><Thing type="cash" /><Thing type="gold" /></span>
    </Link>
  );
}

function MarketsCard({ copy, locale }: SectionProps) {
  const { dollar, gold, isPending } = useLandingPrices();
  const text = copy.markets;
  const day = (value: string | null) => (value ? dateLabel(locale, value) : null);
  const goldDay = day(gold?.asOf ?? null);
  const dollarDay = day(dollar?.asOf ?? null);
  return (
    <Link
      className={styles.feature}
      href="/wealth/global-markets#investment-time-machine"
      onClick={() => carryTo("gold", LANDING_GOLD_BACK)}
    >
      <span className={styles.words}>
        <small>Global Markets</small>
        <b>{text.title}</b>
        <span className={styles.prices}>
          {gold && (!gold.old || goldDay) ? (
            <span>{goldDay ? text.goldOn(goldDay) : text.gold} <strong>{formatTaka(gold.price, locale)}</strong></span>
          ) : isPending ? null : <span>{text.goldMissing}</span>}
          {dollar && (!dollar.old || dollarDay) ? (
            <span className={styles.dollar}>{dollarDay ? text.dollarOn(dollarDay) : text.dollar} <strong>{formatRate(dollar.price, locale)}</strong></span>
          ) : null}
        </span>
        <em>{text.cta}<ArrowRight aria-hidden="true" size={16} /></em>
      </span>
      <span className={styles.stage}><HeroImage art="gold-globe" className={styles.featureArt} /></span>
    </Link>
  );
}

function TaxCard({ copy }: { copy: WealthLandingCopy }) {
  const text = copy.tax;
  return (
    <Link className={styles.feature} href="/wealth/tools/tax-planner">
      <span className={styles.words}>
        <small>Tax Planner</small>
        <b>{text.title}</b>
        <span className={styles.line}>{text.line}</span>
        <em>{text.cta}<ArrowRight aria-hidden="true" size={16} /></em>
      </span>
      <span className={styles.stage}><HeroImage art="tax-cut" className={styles.featureArt} /></span>
    </Link>
  );
}

function DelayHero({ copy, locale }: SectionProps) {
  const [delay, setDelay] = useState(LANDING_DELAY.first);
  const text = copy.hero;
  const story = buildLandingDelay(delay);
  const less = formatTaka(story.gap, locale);
  const shown = useCountUp(story.gap);
  const yearsText = (count: number) => text.years(count, localizeDigits(count, locale));
  const [titleStart, titleEnd] = text.title(yearsText(delay));
  return (
    <section className={styles.hero}>
      <div className={styles.say}>
        <h1><span>{titleStart}</span> <span>{titleEnd}</span></h1>
        <p className={styles.less}>
          <strong style={fitText(less, 9.6)}>
            <span aria-hidden="true">{formatTaka(shown, locale)}</span>
            <span className={savings.srOnly}>{less}</span>
          </strong>{" "}
          <span>{text.less}</span>
        </p>
      </div>
      <div className={styles.trees} style={{ "--late": story.laterHeight } as CSSProperties}>
        <figure>
          <div className={styles.stand}><HeroImage art="money-tree" className={styles.tree} /></div>
          <figcaption><span>{text.today}</span><b>{formatTaka(story.today, locale)}</b></figcaption>
        </figure>
        <figure className={styles.late}>
          <div className={styles.stand}><i aria-hidden="true" /><HeroImage art="money-tree" className={styles.tree} /></div>
          <figcaption><span>{text.later(yearsText(delay))}</span><b>{formatTaka(story.later, locale)}</b></figcaption>
        </figure>
      </div>
      <div className={styles.act}>
        <div data-guide="wealth-delay">
          <MarkedSlider
            label={text.slider}
            marks={LANDING_DELAY.stops.map((stop) => ({ label: localizeDigits(stop, locale), value: stop }))}
            max={LANDING_DELAY.max}
            min={LANDING_DELAY.min}
            now={<>{text.slider} <em>{yearsText(delay)}</em></>}
            onChange={setDelay}
            value={delay}
            valueText={text.sliderValue(yearsText(delay), less)}
          />
        </div>
        <Link
          className={styles.go}
          href="/wealth/tools/dps"
          onClick={() => carryTo("dps", { amount: LANDING_EXAMPLE.monthly, delay, years: LANDING_EXAMPLE.years })}
        >
          {text.cta}<ArrowRight aria-hidden="true" size={18} />
        </Link>
        <p className={styles.example}>
          {text.example(formatTaka(LANDING_EXAMPLE.monthly, locale), yearsText(LANDING_EXAMPLE.years), percentText(LANDING_EXAMPLE.annualRate, locale))}
        </p>
      </div>
    </section>
  );
}
