"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { useAuth } from "@/features/auth/context/auth-context";
import { WEALTH_DEFAULT_RATES, WEALTH_TOOL_CONFIG } from "@/features/wealth/catalog/wealth-catalog";
import { clearCarried, peekCarried } from "@/features/wealth/components/savings/savings-carry";
import {
  fillSentence,
  MoneyInput,
  percentText,
  PeriodSelect,
  RateInput,
  Segmented,
  useNumberField,
  AmountSlider,
  MarkedSlider,
} from "@/features/wealth/components/savings/savings-inputs";
import {
  AnswerCard,
  BigAnswer,
  MoreSection,
  SaveBlock,
  SavingsPage,
  SettingsLine,
  TipRow,
  TipText,
} from "@/features/wealth/components/savings/savings-page";
import { HeroFigure, HeroPicture, SplitBar } from "@/features/wealth/components/savings/savings-heroes";
import heroStyles from "@/features/wealth/components/savings/savings-heroes.module.css";
import styles from "@/features/wealth/components/savings/savings.module.css";
import {
  appendLocalScenarioTitle,
  readLocalMoneySnapshot,
  saveLocalMoneySnapshotDraft,
} from "@/features/wealth/lib/local-money-snapshot";
import { savedTax, yearStops } from "@/features/wealth/lib/savings-input";
import { formatLocalNumber, formatTaka } from "@/features/wealth/lib/wealth-formatters";
import { buildFdrStory, PAYOUT_MONTHS, type PayoutType } from "@/features/wealth/view-models/savings-view-model";
import { getWealthSavingsLanguage } from "@/features/wealth/wealth-savings-language";
import { calculateWealthTool, saveWealthScenario } from "@/lib/api/wealth-api";
import type { AppLocale } from "@/lib/locale/app-locale";

/** Terms the year slider cannot reach; they live with the other assumptions. */
const SHORT_TERMS = [1, 3, 6, 9, 18];
const MAX_YEARS = 20;
const PERIODIC = ["monthly", "quarterly", "yearly"] as const;

export function FdrToolWorkspace({ locale }: { locale: AppLocale }) {
  const language = getWealthSavingsLanguage(locale);
  const copy = language.fdr;
  const { isAuthenticated } = useAuth();
  const principalField = useNumberField(String(peekCarried("fdr")?.amount ?? 500_000), { min: 1 });
  const rateField = useNumberField(WEALTH_DEFAULT_RATES.fdr, { max: 30 });
  const taxField = useNumberField("10", { max: 100 });
  const inflationField = useNumberField(WEALTH_DEFAULT_RATES.inflation, { max: 30 });
  const [months, setMonths] = useState(() => (peekCarried("fdr")?.years ?? 3) * 12);
  const [periodic, setPeriodic] = useState<(typeof PERIODIC)[number]>("monthly");
  const [takesPeriodic, setTakesPeriodic] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [account, setAccount] = useState("");
  const rateRef = useRef<HTMLInputElement>(null);
  useEffect(() => clearCarried("fdr"), []);

  // A yearly payout means nothing on a three-month deposit, so fall back to one that fits.
  const available = PERIODIC.filter((option) => PAYOUT_MONTHS[option] <= months);
  const frequency = available.includes(periodic) ? periodic : available[available.length - 1];
  const payout: PayoutType = takesPeriodic ? frequency : "maturity";
  const story = buildFdrStory({
    principal: principalField.value,
    annualRate: rateField.value,
    inflationRate: inflationField.value,
    months,
    payout,
    taxRate: taxField.value,
  });

  const money = (value: number) => formatTaka(value, locale);
  const periodText = (value: number) => (value % 12 === 0 ? language.years(value / 12) : language.months(value));
  const inflationText = percentText(inflationField.value, locale);
  const error = principalField.invalid
    ? language.common.amountError
    : rateField.invalid || taxField.invalid || inflationField.invalid ? language.common.rateError : null;

  function openRates() {
    setSettingsOpen(true);
    requestAnimationFrame(() => {
      rateRef.current?.focus({ preventScroll: true });
      rateRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  const requestInputs = {
    principal: principalField.value,
    annual_rate: rateField.value,
    tenure_value: months % 12 === 0 ? months / 12 : months,
    tenure_unit: months % 12 === 0 ? "years" : "months",
    profit_distribution_type: payout,
    ...savedTax(taxField.value),
  };

  async function saveScenario() {
    if (isAuthenticated) {
      const result = await calculateWealthTool("fdr", requestInputs, { country_code: "BD", inflation_rate: inflationField.value });
      await saveWealthScenario({
        scenario_type: "TOOL",
        slug: "fdr",
        title: WEALTH_TOOL_CONFIG.fdr.title,
        input_json: requestInputs,
        output_json: result,
      });
    }
    appendLocalScenarioTitle(WEALTH_TOOL_CONFIG.fdr.title);
  }

  function addToSnapshot() {
    const current = readLocalMoneySnapshot();
    saveLocalMoneySnapshotDraft({
      monthly_savings: current.monthly_savings,
      assets: [
        ...current.assets,
        {
          category: "DEPOSIT",
          label: "FDR deposit",
          value: principalField.value,
          metadata: {
            interest_rate: String(rateField.value),
            tenure_years: story.years,
            profit_distribution: payout,
            projected_maturity: story.returned,
            ...savedTax(taxField.value),
            ...(account.trim() ? { account_identifier: account.trim() } : {}),
          },
        },
      ],
      liabilities: current.liabilities,
    });
    appendLocalScenarioTitle("FDR — lock money");
  }

  const tip = takesPeriodic
    ? copy.tipPeriodic(inflationText, money(-story.realGain))
    : story.realGain >= 0 ? copy.tipGain(inflationText, money(story.realGain)) : copy.tipLoss(inflationText, money(-story.realGain));

  return (
    <SavingsPage locale={locale}>
      <AnswerCard
        art="fdr"
        error={error}
        picture={(
          <HeroPicture>
            <div className={heroStyles.sum}>
              <HeroFigure label={copy.principal} tone="green" value={money(principalField.value)} />
              <span aria-hidden="true" className={heroStyles.plus}>+</span>
              <HeroFigure label={copy.profit} tone="gold" value={money(story.profit)} />
            </div>
            <SplitBar
              first={{ label: copy.principal, value: principalField.value }}
              of={story.total}
              second={{ label: copy.profit, value: story.profit }}
            />
            <MarkedSlider
              exact={months % 12 === 0}
              label={copy.slider}
              marks={yearStops(1, MAX_YEARS).map((value) => ({ label: formatLocalNumber(value, locale), value }))}
              max={MAX_YEARS}
              min={1}
              now={copy.sliderNow(periodText(months))}
              onChange={(value) => setMonths(value * 12)}
              value={Math.max(Math.floor(months / 12), 1)}
              valueText={periodText(months)}
            />
          </HeroPicture>
        )}
        settings={(
          <SettingsLine locale={locale} onToggle={setSettingsOpen} open={settingsOpen} summary={copy.settings(percentText(rateField.value, locale))}>
            <RateInput hint={language.common.exampleRate} inputRef={rateRef} invalid={rateField.invalid} label={language.common.rateLabel} locale={locale} onChange={rateField.set} value={rateField.raw} />
            <RateInput invalid={taxField.invalid} label={language.common.taxLabel} locale={locale} onChange={taxField.set} value={taxField.raw} />
            <RateInput invalid={inflationField.invalid} label={language.common.inflationLabel} locale={locale} onChange={inflationField.set} value={inflationField.raw} />
            <div className={styles.settingField}>
              <span>{copy.shortTerm}</span>
              <PeriodSelect
                label={copy.shortTerm}
                onChange={(value) => setMonths(value || 12)}
                options={[{ label: copy.wholeYears, value: 0 }, ...SHORT_TERMS.map((value) => ({ label: periodText(value), value }))]}
                value={SHORT_TERMS.includes(months) ? months : 0}
              />
            </div>
          </SettingsLine>
        )}
        stale={error !== null}
      >
        <h1>{copy.title}</h1>
        <p className={styles.sentence}>
          {fillSentence(copy.sentence, {
            amount: <MoneyInput invalid={principalField.invalid} label={copy.amountLabel} locale={locale} onChange={principalField.set} value={principalField.raw} />,
            years: <b className={styles.keep}>{periodText(months)}</b>,
          })}
        </p>
        <AmountSlider field={principalField} label={copy.amountLabel} locale={locale} range="deposit" short={language.shortTaka} />
        <Segmented
          label={copy.payoutLabel}
          onChange={(value) => setTakesPeriodic(value === "periodic")}
          options={[{ label: copy.payouts.maturity, value: "maturity" }, { label: copy.payouts[frequency], value: "periodic" }]}
          value={takesPeriodic ? "periodic" : "maturity"}
        />
        <BigAnswer label={copy.answer[payout]} locale={locale} value={story.headline} />
        {takesPeriodic ? <p className={styles.under}>{copy.periodicBefore}<b>{money(story.profit)}</b>{copy.periodicAfter(money(principalField.value))}</p> : null}
        {takesPeriodic && available.length > 1 ? (
          <Segmented
            label={copy.frequencyLabel}
            onChange={setPeriodic}
            options={available.map((value) => ({ label: copy.frequencies[value], value }))}
            small
            value={frequency}
          />
        ) : null}
      </AnswerCard>

      <TipRow action={{ label: copy.tipAction, onClick: openRates }} next={{ href: "/wealth/tools/dps", label: copy.next }} tip={<TipText parts={tip} />} />

      <MoreSection>
        <section>
          <h2>{copy.breakdownTitle}</h2>
          <table className={styles.table}>
            <tbody>
              {story.grossProfit !== null && story.tax !== null ? (
                <>
                  <tr><th scope="row">{copy.grossProfit}</th><td>{money(story.grossProfit)}</td></tr>
                  <tr><th scope="row">{copy.tax}</th><td>{money(-story.tax)}</td></tr>
                </>
              ) : null}
              <tr><th scope="row">{copy.netProfit}</th><td>{money(story.profit)}</td></tr>
            </tbody>
          </table>
        </section>
        <section>
          <h2>{copy.earlyTitle}</h2>
          <p>{copy.earlyBody}</p>
          <h2 style={{ marginTop: 18 }}>{copy.otherPaths}</h2>
          <div className={styles.linkList}>
            <Link className={styles.quietButton} href="/wealth/tools/sanchayapatra">{copy.sanchayapatra}</Link>
            <Link className={styles.quietButton} href="/wealth/compare/dps-vs-fdr">DPS vs FDR</Link>
          </div>
        </section>
        <SaveBlock account={{ onChange: setAccount, value: account }} locale={locale} onSave={addToSnapshot} onSaveScenario={saveScenario} />
      </MoreSection>
    </SavingsPage>
  );
}
