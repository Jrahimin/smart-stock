"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { WEALTH_COMPARISON_DEFAULTS } from "@/features/wealth/catalog/wealth-catalog";
import { carryTo } from "@/features/wealth/components/savings/savings-carry";
import {
  fillSentence,
  MoneyInput,
  percentText,
  RateInput,
  useNumberField,
  AmountSlider,
  MarkedSlider,
} from "@/features/wealth/components/savings/savings-inputs";
import {
  AnswerCard,
  BigAnswer,
  fitText,
  MoreSection,
  SavingsPage,
  SettingsLine,
  TipRow,
  TipText,
} from "@/features/wealth/components/savings/savings-page";
import { MiniRamp, MiniSteps } from "@/features/wealth/components/savings/savings-scenes";
import styles from "@/features/wealth/components/savings/savings.module.css";
import { yearStops } from "@/features/wealth/lib/savings-input";
import { formatLocalNumber, formatTaka } from "@/features/wealth/lib/wealth-formatters";
import { buildDpsVsFdrStory } from "@/features/wealth/view-models/savings-view-model";
import { getWealthSavingsLanguage } from "@/features/wealth/wealth-savings-language";
import type { AppLocale } from "@/lib/locale/app-locale";

const DEFAULTS = WEALTH_COMPARISON_DEFAULTS["dps-vs-fdr"];
const MAX_YEARS = 20;
const TABLE_YEARS = [3, 5, 10];

export function DpsVsFdrWorkspace({ locale }: { locale: AppLocale }) {
  const language = getWealthSavingsLanguage(locale);
  const copy = language.compare;
  const monthlyField = useNumberField(DEFAULTS.left.monthly_payment, { min: 1 });
  const dpsRateField = useNumberField(DEFAULTS.left.annual_rate, { max: 30 });
  const fdrRateField = useNumberField(DEFAULTS.right.annual_rate, { max: 30 });
  const taxField = useNumberField("10", { max: 100 });
  const principalField = useNumberField(DEFAULTS.right.principal, { min: 1 });
  const [ownPrincipal, setOwnPrincipal] = useState(false);
  const [years, setYears] = useState(Number(DEFAULTS.left.years));
  const [settingsOpen, setSettingsOpen] = useState(false);

  const storyFor = (period: number) => buildDpsVsFdrStory({
    monthly: monthlyField.value,
    dpsRate: dpsRateField.value,
    fdrRate: fdrRateField.value,
    fdrPrincipal: ownPrincipal ? principalField.value : null,
    taxRate: taxField.value,
    years: period,
  });
  const story = storyFor(years);
  const highest = Math.max(story.dps, story.fdr);
  const money = (value: number) => formatTaka(value, locale);
  const after = copy.after(language.years(years));
  const error = monthlyField.invalid || (ownPrincipal && principalField.invalid)
    ? language.common.amountError
    : dpsRateField.invalid || fdrRateField.invalid || taxField.invalid ? language.common.rateError : null;
  const amountsDiffer = ownPrincipal && !story.sameTotal;

  return (
    <SavingsPage locale={locale}>
      <AnswerCard
        error={error}
        picture={(
          <>
          <div className={styles.choices}>
            <Link aria-label={copy.openFdr} className={styles.choice} href="/wealth/tools/fdr" onClick={() => carryTo("fdr", { amount: story.principal, years })}>
              <span>FDR<ArrowRight aria-hidden="true" size={18} /></span>
              <small>{copy.fdrCaption}</small>
              <strong><span style={fitText(money(story.fdr), 11.4)}>{money(story.fdr)}</span></strong>
              <MiniRamp highest={highest} label={copy.fdrPicture} valueAt={story.fdrAt} years={years} />
              <div><span>{language.common.today}</span><span>{after}</span></div>
            </Link>
            <Link aria-label={copy.openDps} className={styles.choice} href="/wealth/tools/dps" onClick={() => carryTo("dps", { amount: monthlyField.value, years })}>
              <span>DPS<ArrowRight aria-hidden="true" size={18} /></span>
              <small>{copy.dpsCaption}</small>
              <strong><span style={fitText(money(story.dps), 11.4)}>{money(story.dps)}</span></strong>
              <MiniSteps highest={highest} label={copy.dpsPicture} valueAt={story.dpsAt} years={years} />
              <div><span>{language.common.today}</span><span>{after}</span></div>
            </Link>
          </div>
          <MarkedSlider
            label={copy.slider}
            marks={yearStops(1, MAX_YEARS).map((value) => ({ label: formatLocalNumber(value, locale), value }))}
            max={MAX_YEARS}
            min={1}
            now={copy.sliderNow(language.years(years))}
            onChange={setYears}
            value={years}
            valueText={language.years(years)}
          />
          </>
        )}
        settings={(
          <SettingsLine locale={locale} onToggle={setSettingsOpen} open={settingsOpen} summary={copy.settings(percentText(fdrRateField.value, locale), percentText(dpsRateField.value, locale))}>
            <RateInput hint={language.common.exampleRate} invalid={fdrRateField.invalid} label={copy.fdrRate} locale={locale} onChange={fdrRateField.set} value={fdrRateField.raw} />
            <RateInput hint={language.common.exampleRate} invalid={dpsRateField.invalid} label={copy.dpsRate} locale={locale} onChange={dpsRateField.set} value={dpsRateField.raw} />
            <RateInput invalid={taxField.invalid} label={language.common.taxLabel} locale={locale} onChange={taxField.set} value={taxField.raw} />
            <div className={styles.settingField}>
              <span>
                {copy.fdrAmount}
                {ownPrincipal ? <button className={styles.textLink} onClick={() => setOwnPrincipal(false)} type="button">{copy.fdrFollow}</button> : null}
              </span>
              <MoneyInput
                invalid={ownPrincipal && principalField.invalid}
                label={copy.fdrAmount}
                locale={locale}
                onChange={(raw) => { principalField.set(raw); setOwnPrincipal(true); }}
                value={ownPrincipal ? principalField.raw : String(story.principal)}
              />
            </div>
          </SettingsLine>
        )}
        stale={error !== null}
      >
        <h1>{copy.title}</h1>
        <p className={styles.sentence}>
          {fillSentence(copy.sentence, {
            amount: <MoneyInput holds={30_000} invalid={monthlyField.invalid} label={copy.amountLabel} locale={locale} onChange={monthlyField.set} value={monthlyField.raw} />,
            total: <b className={styles.keep}>{copy.total(money(story.deposited))}</b>,
            years: <b className={styles.keep}>{language.years(years)}</b>,
          })}
        </p>
        <AmountSlider field={monthlyField} label={copy.amountLabel} locale={locale} range="monthly" short={language.shortTaka} />
        <BigAnswer label={copy.answer[story.leader]} locale={locale} value={story.leader === "tie" ? story.fdr : story.gap} />
        <p className={styles.under}>{amountsDiffer ? copy.reason.different : copy.reason[story.leader]}</p>
      </AnswerCard>

      <TipRow
        action={{ href: "/wealth/tools/fdr", label: copy.tipAction, onClick: () => carryTo("fdr", { amount: story.matchingPrincipal, years }) }}
        next={{ href: "/tools/invest", label: copy.next }}
        tip={<TipText parts={copy.tip(money(story.matchingPrincipal), language.years(years))} />}
      />

      <MoreSection>
        <section>
          <h2>{copy.tableTitle}</h2>
          <table className={`${styles.table} ${styles.sameWeight}`}>
            <thead><tr><th scope="col">{copy.yearsLabel}</th><th scope="col">FDR</th><th scope="col">DPS</th></tr></thead>
            <tbody>
              {TABLE_YEARS.map((year) => {
                const row = storyFor(year);
                return <tr data-current={year === years} key={year}><th scope="row">{language.years(year)}</th><td>{money(row.fdr)}</td><td>{money(row.dps)}</td></tr>;
              })}
            </tbody>
          </table>
        </section>
        <section className={styles.save}>
          <h2>{language.common.saveTitle}</h2>
          <div className={styles.linkList}><Link className={styles.quietButton} href="/wealth/snapshot">{copy.snapshot}</Link></div>
        </section>
      </MoreSection>
    </SavingsPage>
  );
}
