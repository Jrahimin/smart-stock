"use client";

import { useState } from "react";

import { WEALTH_DEFAULT_RATES } from "@/features/wealth/catalog/wealth-catalog";
import {
  AmountSlider,
  fillSentence,
  MarkedSlider,
  MoneyInput,
  NumberField,
  percentText,
  RateInput,
  Segmented,
  useNumberField,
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
import { useSaveScenario } from "@/features/wealth/hooks/use-save-scenario";
import { appendLocalScenarioTitle, readLocalMoneySnapshot, saveLocalMoneySnapshotDraft } from "@/features/wealth/lib/local-money-snapshot";
import { yearStops } from "@/features/wealth/lib/savings-input";
import { formatLocalNumber, formatTaka } from "@/features/wealth/lib/wealth-formatters";
import { buildRetirementStory, type RetirementInputs } from "@/features/wealth/view-models/planning-view-model";
import { getWealthPlanningLanguage } from "@/features/wealth/wealth-planning-language";
import { getWealthSavingsLanguage } from "@/features/wealth/wealth-savings-language";
import type { AppLocale } from "@/lib/locale/app-locale";

const YEARS = { max: 40, min: 5 };
const TABLE_YEARS = [10, 15, 20, 25, 30, 35];
const LATER = 5;
const EXTRA_SAVING = 5_000;
const SPENDING_RANGE = { marks: [10_000, 50_000, 100_000, 150_000], max: 150_000, min: 10_000, step: 5_000 };
const SAVING_RANGE = { marks: [1_000, 25_000, 50_000, 75_000, 100_000], max: 100_000, min: 1_000, step: 1_000 };

export function RetirementToolWorkspace({ locale }: { locale: AppLocale }) {
  const language = getWealthSavingsLanguage(locale);
  const copy = getWealthPlanningLanguage(locale).retirement;
  const save = useSaveScenario("retirement", "Retirement goal");
  const [mode, setMode] = useState<RetirementInputs["mode"]>("need");
  const spendingField = useNumberField("30000", { min: 1 });
  const monthlyField = useNumberField("15000");
  const savedField = useNumberField("0");
  const rateField = useNumberField(WEALTH_DEFAULT_RATES.dps, { max: 30 });
  const inflationField = useNumberField(WEALTH_DEFAULT_RATES.inflation, { max: 30 });
  const afterField = useNumberField("20", { max: 50, min: 1 });
  const [years, setYears] = useState(25);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const inputs: RetirementInputs = {
    mode,
    spending: spendingField.value,
    monthly: monthlyField.value,
    saved: savedField.value,
    years,
    yearsAfter: afterField.value,
    annualRate: rateField.value,
    inflationRate: inflationField.value,
  };
  const story = buildRetirementStory(inputs);
  const isNeed = mode === "need";
  const amountField = isNeed ? spendingField : monthlyField;
  const amountLabel = isNeed ? copy.spendLabel : copy.monthlyLabel;
  const money = (value: number) => formatTaka(value, locale);
  const total = isNeed ? story.target : story.fund;
  const error = amountField.invalid || savedField.invalid
    ? language.common.amountError
    : rateField.invalid || inflationField.invalid || afterField.invalid ? language.common.rateError : null;

  const enough = isNeed && story.saving === 0;
  const later = isNeed && !enough && years + LATER <= YEARS.max ? buildRetirementStory({ ...inputs, years: years + LATER }).saving : null;
  const tip = enough
    ? copy.tipEnough
    : later !== null && later < story.saving
      ? <TipText parts={copy.tipLater(language.years(LATER), money(later))} />
      : (
        <TipText
          parts={copy.tipMore(
            money(EXTRA_SAVING),
            money(buildRetirementStory({ ...inputs, mode: "have", monthly: story.saving + EXTRA_SAVING }).income
              - buildRetirementStory({ ...inputs, mode: "have", monthly: story.saving }).income),
          )}
        />
      );

  return (
    <SavingsPage locale={locale}>
      <AnswerCard
        error={error}
        art="retirement"
        picture={(
          <HeroPicture>
            <HeroHead tone="green">
              <p>{isNeed ? copy.fund : copy.futureFund}</p>
              <strong>{money(total)}</strong>
            </HeroHead>
            <BarRow label={copy.ownMoney} value={money(story.own)}><GapBar muted of={Math.max(story.own, story.growth)} value={story.own} /></BarRow>
            <BarRow label={copy.growth} value={money(story.growth)}><GapBar of={Math.max(story.own, story.growth)} value={story.growth} /></BarRow>
            <MarkedSlider
              label={copy.slider}
              marks={yearStops(YEARS.min, YEARS.max).map((value) => ({ label: formatLocalNumber(value, locale), value }))}
              max={YEARS.max}
              min={YEARS.min}
              now={copy.sliderNow(language.years(years))}
              onChange={setYears}
              value={years}
              valueText={language.years(years)}
            />
          </HeroPicture>
        )}
        settings={(
          <SettingsLine
            action={savedField.value > 0 ? undefined : copy.savedAction}
            locale={locale}
            onToggle={setSettingsOpen}
            open={settingsOpen}
            summary={copy.settings(percentText(rateField.value, locale), percentText(inflationField.value, locale), savedField.value > 0 ? money(savedField.value) : null)}
          >
            <NumberField label={copy.savedLabel} locale={locale} money onChange={savedField.set} value={savedField.raw} />
            <RateInput invalid={rateField.invalid} label={language.common.rateLabel} locale={locale} onChange={rateField.set} value={rateField.raw} />
            <RateInput invalid={inflationField.invalid} label={language.common.inflationLabel} locale={locale} onChange={inflationField.set} value={inflationField.raw} />
            <NumberField label={copy.afterLabel} locale={locale} onChange={afterField.set} value={afterField.raw} />
          </SettingsLine>
        )}
        stale={error !== null}
      >
        <Segmented
          label={copy.modeLabel}
          onChange={setMode}
          options={[{ label: copy.need, value: "need" }, { label: copy.have, value: "have" }]}
          small
          value={mode}
        />
        <h1>{isNeed ? copy.needTitle : copy.haveTitle}</h1>
        <p className={styles.sentence}>
          {fillSentence(isNeed ? copy.needSentence : copy.haveSentence, {
            amount: <MoneyInput holds={(isNeed ? SPENDING_RANGE : SAVING_RANGE).max} invalid={amountField.invalid} label={amountLabel} locale={locale} onChange={amountField.set} value={amountField.raw} />,
          })}
        </p>
        <AmountSlider field={amountField} label={amountLabel} locale={locale} range={isNeed ? SPENDING_RANGE : SAVING_RANGE} short={language.shortTaka} />
        <BigAnswer
          label={isNeed ? (enough ? copy.needEnough : copy.needAnswer) : copy.haveAnswer}
          locale={locale}
          value={isNeed ? story.saving : story.income}
        />
        <p className={styles.under}>{copy.noTax}</p>
        <SplitFigures
          items={[isNeed
            ? { label: copy.laterSpend, value: story.laterSpending }
            : { label: copy.futureSpend, value: story.laterIncome }]}
          locale={locale}
        />
      </AnswerCard>

      <TipRow next={{ href: "/wealth/tools/dps", label: copy.next }} tip={tip} />

      <MoreSection>
        <section>
          <h2>{copy.tableTitle}</h2>
          <table className={styles.table}>
            <thead><tr><th scope="col">{copy.tableYears}</th><th scope="col">{isNeed ? copy.tableNeed : copy.tableHave}</th></tr></thead>
            <tbody>
              {TABLE_YEARS.map((value) => {
                const row = buildRetirementStory({ ...inputs, years: value });
                return <tr data-current={value === inputs.years} key={value}><th scope="row">{language.years(value)}</th><td>{money(isNeed ? row.saving : row.income)}</td></tr>;
              })}
            </tbody>
          </table>
        </section>
        <section>
          <h2>{copy.howTitle}</h2>
          <p>{copy.how(language.years(afterField.value))}</p>
        </section>
        <SaveBlock
          locale={locale}
          onSave={() => {
            saveLocalMoneySnapshotDraft({ ...readLocalMoneySnapshot(), monthly_savings: story.saving });
            appendLocalScenarioTitle("Retirement goal");
          }}
          onSaveScenario={() => save(
            { ...inputs, monthly: story.saving },
            {
              headline_value: isNeed ? story.saving : story.income,
              headline_label: isNeed ? "Monthly saving needed for retirement" : "Monthly retirement spending in today's prices",
              metrics: [
                { label: "Retirement fund", value: story.fund },
                { label: "Own money", value: story.own },
                { label: "Growth from returns", value: story.growth },
              ],
            },
          )}
        />
      </MoreSection>
    </SavingsPage>
  );
}
