"use client";

import { useEffect, useMemo, useState } from "react";

import { useAuth } from "@/features/auth/context/auth-context";
import { WEALTH_DEFAULT_RATES } from "@/features/wealth/catalog/wealth-catalog";
import { clearCarried, peekCarried } from "@/features/wealth/components/savings/savings-carry";
import {
  fillSentence,
  MoneyInput,
  percentText,
  RateInput,
  Segmented,
  useNumberField,
  AmountSlider,
  MarkedSlider,
  YearsInput,
} from "@/features/wealth/components/savings/savings-inputs";
import {
  AnswerCard,
  BigAnswer,
  MoreSection,
  SaveBlock,
  SavingsPage,
  SettingsLine,
  SplitFigures,
  TipRow,
  TipText,
} from "@/features/wealth/components/savings/savings-page";
import { BarRow, GapBar, HeroHead, HeroPicture } from "@/features/wealth/components/savings/savings-heroes";
import styles from "@/features/wealth/components/savings/savings.module.css";
import { requiredMonthlyForTarget, todaysPrice } from "@/features/wealth/lib/net-savings-math";
import {
  appendLocalScenarioTitle,
  readLocalMoneySnapshot,
  saveLocalMoneySnapshotDraft,
} from "@/features/wealth/lib/local-money-snapshot";
import { savedTax, yearStops } from "@/features/wealth/lib/savings-input";
import { formatLocalNumber, formatTaka } from "@/features/wealth/lib/wealth-formatters";
import { buildDpsDelayStory, buildDpsTotals, monthsToReach } from "@/features/wealth/view-models/savings-view-model";
import { getWealthSavingsLanguage } from "@/features/wealth/wealth-savings-language";
import { formatWealthCurrency } from "@/features/wealth/view-models/wealth-view-model";
import { saveWealthScenario } from "@/lib/api/wealth-api";
import type { AppLocale } from "@/lib/locale/app-locale";

const MAX_YEARS = 20;
const TABLE_YEARS = [3, 5, 10, 15, 20];
const MILESTONES = [1_000_000, 5_000_000, 10_000_000, 20_000_000];
const DEFAULT_DELAY = 3;

type Mode = "build" | "goal";

export function DpsSimulatorWorkspace({ locale }: { locale: AppLocale }) {
  const language = getWealthSavingsLanguage(locale);
  const copy = language.dps;
  const { isAuthenticated } = useAuth();
  const [mode, setMode] = useState<Mode>("build");
  const monthlyField = useNumberField(String(peekCarried("dps")?.amount ?? 10_000), { min: 1 });
  const targetField = useNumberField("10000000", { min: 1 });
  const rateField = useNumberField(WEALTH_DEFAULT_RATES.dps, { max: 30 });
  const taxField = useNumberField("10", { max: 100 });
  const inflationField = useNumberField(WEALTH_DEFAULT_RATES.inflation, { max: 30 });
  const [years, setYears] = useState(() => peekCarried("dps")?.years ?? 10);
  const [delayYears, setDelayYears] = useState(() => peekCarried("dps")?.delay ?? DEFAULT_DELAY);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [account, setAccount] = useState("");
  useEffect(() => clearCarried("dps"), []);

  const isGoal = mode === "goal";
  const annualRate = rateField.value;
  const taxRate = taxField.value;
  const monthly = isGoal
    ? requiredMonthlyForTarget(targetField.value, annualRate, years, taxRate) ?? 0
    : monthlyField.value;
  const story = useMemo(
    () => buildDpsDelayStory({ monthly, annualRate, years, taxRate, delayYears }),
    [annualRate, delayYears, monthly, taxRate, years],
  );
  const totals = useMemo(() => buildDpsTotals({ monthly, annualRate, years, taxRate }), [annualRate, monthly, taxRate, years]);

  const money = (value: number) => formatTaka(value, locale);
  const yearText = language.years;
  const amountInvalid = isGoal ? targetField.invalid : monthlyField.invalid;
  const settingsInvalid = rateField.invalid || taxField.invalid || inflationField.invalid;
  const error = amountInvalid ? language.common.amountError : settingsInvalid ? language.common.rateError : null;
  const count = (value: number) => formatLocalNumber(value, locale);

  function openAsTarget() {
    targetField.set(String(story.today));
    setYears(years - story.delay);
    setMode("goal");
  }

  async function saveScenario() {
    if (isAuthenticated) {
      await saveWealthScenario({
        scenario_type: "TOOL",
        slug: "dps",
        title: "DPS wealth simulator",
        input_json: {
          mode,
          monthly_payment: monthly,
          target_amount: targetField.value,
          annual_rate: annualRate,
          years,
          inflation_rate: inflationField.value,
          ...savedTax(taxRate),
        },
        output_json: buildSavedOutput(),
      });
    }
    appendLocalScenarioTitle("DPS wealth simulator");
  }

  function buildSavedOutput() {
    const monthlyText = formatWealthCurrency(monthly);
    const totalText = formatWealthCurrency(totals.total);
    return {
      headline_value: totals.total,
      headline_label: isGoal ? "Required monthly discipline" : "Projected DPS future value",
      summary: isGoal
        ? `To aim for ${totalText} in ${years} years, you may need about ${monthlyText} per month.`
        : `Saving ${monthlyText} every month could become ${totalText} in ${years} years, from ${formatWealthCurrency(totals.deposited)} of your own deposits.`,
      metrics: [
        { label: "Monthly saving", value: Math.round(monthly) },
        { label: "Total deposited", value: totals.deposited },
        { label: "Growth from returns", value: totals.growth },
        { label: "Today's purchasing power", value: Math.round(todaysPrice(totals.total, inflationField.value, years)) },
      ],
      assumptions_used: {
        annual_rate: annualRate,
        inflation_rate: inflationField.value,
        years,
        start_delay_years: story.delay,
      },
    };
  }

  function addToSnapshot() {
    const current = readLocalMoneySnapshot();
    saveLocalMoneySnapshotDraft({
      monthly_savings: Math.round(monthly),
      assets: [
        ...current.assets,
        {
          category: "DEPOSIT",
          label: "DPS",
          value: totals.total,
          metadata: {
            deposit_type: "dps",
            interest_rate: String(annualRate),
            projected_maturity: totals.total,
            ...savedTax(taxRate),
            ...(account.trim() ? { account_identifier: account.trim() } : {}),
          },
        },
      ],
      liabilities: current.liabilities,
    });
    appendLocalScenarioTitle("DPS monthly habit");
  }

  // The story caps the delay at the years, so a half-typed "1" of "15" does not lose the chosen delay.
  const yearSelect = (
    <YearsInput
      label={copy.yearsLabel}
      locale={locale}
      max={MAX_YEARS}
      onChange={setYears}
      unit={yearText(years).replace(count(years), "").trim()}
      value={years}
    />
  );
  const delayText = yearText(story.delay);
  const never = story.delay === years;
  const waitLead = story.delay === 0 ? copy.startToday : never ? copy.neverStart : copy.startLater(delayText);
  const waitValue = story.delay === 0
    ? (isGoal ? copy.noExtra : copy.noLoss)
    : !isGoal ? copy.less(money(story.gap)) : story.catchUp ? copy.moreMonthly(money(story.catchUp.more)) : copy.noTime;
  // From a target both starts end on the same amount, so the bars compare the monthly payment instead.
  const lateValue = isGoal ? story.catchUpMonthly : story.later;
  const nowValue = isGoal ? monthly : story.today;
  const scale = isGoal ? story.catchUpMonthly ?? monthly : story.today;
  const amount = (value: number) => (isGoal ? copy.perMonth(money(value)) : money(value));

  return (
    <SavingsPage locale={locale}>
      <AnswerCard
        art="dps"
        error={error}
        picture={(
          <HeroPicture>
            <HeroHead>
              <p>{story.delay > 0 && !never ? copy.lateLead(delayText) : waitLead}</p>
              <strong>{waitValue}</strong>
              {!isGoal && story.delay > 0 ? <p>{copy.gapParts(money(story.notDeposited), money(story.lostGrowth))}</p> : null}
            </HeroHead>
            <BarRow label={copy.startToday} value={amount(nowValue)}>
              <GapBar of={scale} value={nowValue} />
            </BarRow>
            <BarRow
              label={story.delay ? waitLead : copy.ifLate}
              value={story.delay > 0 && lateValue !== null ? amount(lateValue) : null}
            >
              <GapBar hatched={story.delay > 0} of={scale} value={story.delay ? lateValue ?? 0 : 0} />
            </BarRow>
            <MarkedSlider
              label={copy.slider}
              marks={yearStops(0, years).map((value) => ({ label: value ? formatLocalNumber(value, locale) : language.common.today, value }))}
              max={years}
              min={0}
              now={story.delay ? copy.sliderNow(delayText) : copy.startToday}
              onChange={setDelayYears}
              value={story.delay}
              valueText={delayText}
            />
          </HeroPicture>
        )}
        settings={(
          <SettingsLine locale={locale} onToggle={setSettingsOpen} open={settingsOpen} summary={copy.settings(percentText(annualRate, locale))}>
            <RateInput hint={language.common.exampleRate} invalid={rateField.invalid} label={language.common.rateLabel} locale={locale} onChange={rateField.set} value={rateField.raw} />
            <RateInput invalid={taxField.invalid} label={language.common.taxLabel} locale={locale} onChange={taxField.set} value={taxField.raw} />
            <RateInput invalid={inflationField.invalid} label={language.common.inflationLabel} locale={locale} onChange={inflationField.set} value={inflationField.raw} />
          </SettingsLine>
        )}
        stale={error !== null}
      >
        <Segmented
          label={copy.modeLabel}
          onChange={setMode}
          options={[{ label: copy.build, value: "build" }, { label: copy.goal, value: "goal" }]}
          small
          value={mode}
        />
        {isGoal ? (
          <>
            <h1>{copy.goalTitle}</h1>
            <p className={styles.sentence}>
              {fillSentence(copy.goalSentence, {
                amount: <MoneyInput invalid={targetField.invalid} label={copy.goalAmountLabel} locale={locale} onChange={targetField.set} value={targetField.raw} />,
                years: yearSelect,
              })}
            </p>
            <BigAnswer label={copy.goalAnswer} locale={locale} value={Math.round(monthly)} />
            <SplitFigures items={[{ label: copy.goalDeposited, value: totals.deposited }, { label: copy.goalGrowth, value: totals.growth }]} locale={locale} />
          </>
        ) : (
          <>
            <h1>{copy.title}</h1>
            <p className={styles.sentence}>
              {fillSentence(copy.sentence, {
                amount: <MoneyInput holds={30_000} invalid={monthlyField.invalid} label={copy.amountLabel} locale={locale} onChange={monthlyField.set} value={monthlyField.raw} />,
                years: yearSelect,
              })}
            </p>
            <AmountSlider field={monthlyField} label={copy.amountLabel} locale={locale} range="monthly" short={language.shortTaka} />
            <BigAnswer label={copy.answer(yearText(years))} locale={locale} value={story.today} />
            <SplitFigures items={[{ label: copy.own, value: story.deposits.today }, { label: language.fdr.profit, value: story.today - story.deposits.today }]} locale={locale} />
          </>
        )}
      </AnswerCard>

      {isGoal ? (
        <TipRow
          action={{ label: copy.goalTipAction, onClick: () => setMode("build") }}
          next={{ href: "/wealth/tools/fdr", label: copy.next }}
          tip={story.delay === 0
            ? copy.tipNoDelay
            : story.catchUp === null ? copy.tipWhole : <TipText parts={copy.goalTip(money(story.catchUp.extra))} />}
        />
      ) : (
        <TipRow
          action={story.delay > 0 && story.delay < years ? { label: copy.tipAction, onClick: openAsTarget } : undefined}
          next={{ href: "/wealth/tools/fdr", label: copy.next }}
          tip={story.delay === 0
            ? copy.tipNoDelay
            : story.catchUpMonthly === null ? copy.tipWhole : <TipText parts={copy.tip(delayText, money(story.catchUpMonthly))} />}
        />
      )}

      <MoreSection>
        <section>
          <h2>{isGoal ? copy.goalTableTitle : copy.tableTitle}</h2>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">{copy.yearsLabel}</th>
                {isGoal ? null : <th scope="col">{copy.tableDeposited}</th>}
                <th scope="col">{isGoal ? copy.goalTableMonthly : copy.tableTotal}</th>
              </tr>
            </thead>
            <tbody>
              {TABLE_YEARS.map((year) => (
                <tr data-current={year === years} key={year}>
                  <th scope="row">{yearText(year)}</th>
                  {isGoal ? null : <td>{money(monthly * 12 * year)}</td>}
                  <td>{money(isGoal ? requiredMonthlyForTarget(targetField.value, annualRate, year, taxRate) ?? 0 : story.valueAt(year))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section>
          <h2>{copy.milestonesTitle}</h2>
          <table className={styles.table}>
            <tbody>
              {MILESTONES.map((value) => (
                <tr key={value}>
                  <th scope="row">{copy.milestones[value]}</th>
                  <td>{milestoneDate(monthsToReach(value, { monthly, annualRate, taxRate }), locale) ?? copy.beyond}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p style={{ marginTop: 12 }}>
            {copy.todaysPrice(percentText(inflationField.value, locale))}: <b className={styles.keep}>{money(todaysPrice(totals.total, inflationField.value, years))}</b>
          </p>
        </section>
        <SaveBlock account={{ onChange: setAccount, value: account }} locale={locale} onSave={addToSnapshot} onSaveScenario={saveScenario} />
      </MoreSection>
    </SavingsPage>
  );
}

function milestoneDate(months: number | null, locale: AppLocale) {
  if (months === null) return null;
  const now = new Date();
  const date = new Date(now.getFullYear(), now.getMonth() + months, 1);
  return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", { month: "long", year: "numeric" }).format(date);
}
