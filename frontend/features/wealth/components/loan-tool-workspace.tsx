"use client";

import { useState } from "react";

import { WEALTH_DEFAULT_RATES } from "@/features/wealth/catalog/wealth-catalog";
import {
  AmountSlider,
  fillSentence,
  MarkedSlider,
  MoneyInput,
  percentText,
  RatePill,
  useNumberField,
} from "@/features/wealth/components/savings/savings-inputs";
import {
  AnswerCard,
  BigAnswer,
  MoreSection,
  SaveBlock,
  SavingsPage,
  TipRow,
  TipText,
} from "@/features/wealth/components/savings/savings-page";
import { carryTo } from "@/features/wealth/components/savings/savings-carry";
import { HeroFigure, HeroHead, HeroPicture, SplitBar } from "@/features/wealth/components/savings/savings-heroes";
import heroStyles from "@/features/wealth/components/savings/savings-heroes.module.css";
import styles from "@/features/wealth/components/savings/savings.module.css";
import { useSaveScenario } from "@/features/wealth/hooks/use-save-scenario";
import { appendLocalScenarioTitle, readLocalMoneySnapshot, saveLocalMoneySnapshotDraft } from "@/features/wealth/lib/local-money-snapshot";
import { formatLocalNumber, formatTaka } from "@/features/wealth/lib/wealth-formatters";
import { addMonthsToDay, buildLoanProgress, buildLoanStory } from "@/features/wealth/view-models/planning-view-model";
import { getWealthPlanningLanguage } from "@/features/wealth/wealth-planning-language";
import { formatDay, getWealthSavingsLanguage } from "@/features/wealth/wealth-savings-language";
import type { AppLocale } from "@/lib/locale/app-locale";

const MONTHS = { max: 300, min: 12, step: 6 };
const YEAR_MARKS = [1, 5, 10, 15, 20, 25];
const TABLE_YEARS = [3, 5, 10, 15, 20];
const LOAN_RANGE = { marks: [100_000, 1_000_000, 2_500_000, 5_000_000], max: 5_000_000, min: 100_000, step: 100_000 };

export function LoanToolWorkspace({ locale }: { locale: AppLocale }) {
  const language = getWealthSavingsLanguage(locale);
  const copy = getWealthPlanningLanguage(locale).loan;
  const save = useSaveScenario("emi", "Loan / EMI");
  const principalField = useNumberField("1000000", { min: 1 });
  const rateField = useNumberField(WEALTH_DEFAULT_RATES.loan, { max: 30 });
  const repaidField = useNumberField("0");
  const [months, setMonths] = useState(60);
  const [startDate, setStartDate] = useState("");
  const [account, setAccount] = useState("");

  const principal = principalField.value;
  const annualRate = rateField.value;
  const story = buildLoanStory({ principal, annualRate, months });
  const progress = buildLoanProgress(story.total, repaidField.value);
  const money = (value: number) => formatTaka(value, locale);
  const period = language.years(months / 12);
  const error = principalField.invalid ? language.common.amountError : rateField.invalid ? language.common.rateError : null;

  function addToSnapshot() {
    const current = readLocalMoneySnapshot();
    saveLocalMoneySnapshotDraft({
      monthly_savings: current.monthly_savings,
      assets: current.assets,
      liabilities: [
        ...current.liabilities,
        {
          category: "LOAN",
          label: "Loan",
          balance: principal,
          interest_rate: annualRate || undefined,
          monthly_emi: story.emi,
          remaining_months: months,
          metadata: {
            ...(startDate ? { start_date: startDate } : {}),
            ...(account.trim() ? { account_identifier: account.trim() } : {}),
          },
        },
      ],
    });
    appendLocalScenarioTitle("Loan / EMI");
  }

  return (
    <SavingsPage locale={locale}>
      <AnswerCard
        art="loan"
        error={error}
        picture={(
          <HeroPicture>
            <HeroHead>
              <HeroFigure label={copy.total} large value={money(story.total)} />
            </HeroHead>
            <SplitBar
              first={{ label: copy.principal, value: principal }}
              of={story.total}
              second={{ label: "Interest", value: story.interest }}
              tone="coral"
            />
            <div className={heroStyles.duo}>
              <HeroFigure label={copy.principal} tone="green" value={money(principal)} />
              <HeroFigure label="Interest" tone="coral" value={money(story.interest)} />
            </div>
          </HeroPicture>
        )}
        stale={error !== null}
      >
        <h1>{copy.title}</h1>
        <p className={styles.sentence}>
          {fillSentence(copy.sentence, {
            amount: <MoneyInput holds={LOAN_RANGE.max} invalid={principalField.invalid} label={copy.amountLabel} locale={locale} onChange={principalField.set} value={principalField.raw} />,
            rate: <RatePill invalid={rateField.invalid} label={copy.rateLabel} locale={locale} onChange={rateField.set} value={rateField.raw} />,
          })}
        </p>
        <AmountSlider field={principalField} label={copy.amountLabel} locale={locale} range={LOAN_RANGE} short={language.shortTaka} />
        <MarkedSlider
          label={copy.slider}
          marks={YEAR_MARKS.map((year) => ({ label: formatLocalNumber(year, locale), value: year * 12 }))}
          max={MONTHS.max}
          min={MONTHS.min}
          now={copy.sliderNow(period)}
          onChange={setMonths}
          step={MONTHS.step}
          value={months}
          valueText={period}
        />
        <BigAnswer label={copy.answer} locale={locale} value={story.emi} />
      </AnswerCard>

      <TipRow
        next={{ href: "/wealth/tools/dps", label: copy.next, onClick: () => carryTo("dps", { amount: Math.round(story.emi), years: Math.min(20, Math.max(1, Math.round(months / 12))) }) }}
        tip={story.sooner && story.sooner.saved > 0 ? <TipText parts={copy.tip(money(story.sooner.saved), money(story.sooner.more))} /> : copy.tipShort}
      />

      <MoreSection>
        <section>
          <h2>{copy.splitTitle}</h2>
          <p>{copy.splitNote}</p>
          <table className={styles.table}>
            <thead><tr><td /><th scope="col">{copy.principalPaid}</th><th scope="col">Interest</th></tr></thead>
            <tbody>
              {([["first", copy.first], ["last", copy.last]] as const).map(([key, label]) => (
                <tr key={key}><th scope="row">{label}</th><td>{money(story[key].principal)}</td><td>{money(story[key].interest)}</td></tr>
              ))}
            </tbody>
          </table>
        </section>
        <section>
          <h2>{copy.tableTitle}</h2>
          <table className={styles.table}>
            <thead><tr><td /><th scope="col">{copy.tableEmi}</th><th scope="col">Interest</th></tr></thead>
            <tbody>
              {TABLE_YEARS.map((year) => {
                const row = buildLoanStory({ principal, annualRate, months: year * 12 });
                return <tr data-current={year * 12 === months} key={year}><th scope="row">{language.years(year)}</th><td>{money(row.emi)}</td><td>{money(row.interest)}</td></tr>;
              })}
            </tbody>
          </table>
        </section>
        <section className={styles.fields}>
          <h2>{copy.runningTitle}</h2>
          <label className={styles.settingField}>
            <span>{copy.startDate}</span>
            <span className={styles.pill}><input className={styles.dateField} onChange={(event) => setStartDate(event.target.value)} type="date" value={startDate} /></span>
          </label>
          <div className={styles.settingField}>
            <span>{copy.repaid}</span>
            <MoneyInput invalid={repaidField.invalid} label={copy.repaid} locale={locale} onChange={repaidField.set} value={repaidField.raw} />
          </div>
          <table className={styles.table}>
            <tbody>
              {startDate ? <tr><th scope="row">{copy.lastEmi}</th><td>{formatDay(addMonthsToDay(startDate, months), locale)}</td></tr> : null}
              <tr><th scope="row">{copy.remaining}</th><td>{money(progress.remaining)}</td></tr>
              <tr><th scope="row">{copy.progress}</th><td>{percentText(progress.percent, locale)}</td></tr>
            </tbody>
          </table>
          <p>{copy.fees}</p>
        </section>
        <SaveBlock
          account={{ onChange: setAccount, value: account }}
          locale={locale}
          onSave={addToSnapshot}
          onSaveScenario={() => save(
            { principal, annual_rate: annualRate, tenure_months: months, loan_start_date: startDate || null, amount_repaid: repaidField.value },
            {
              headline_value: story.emi,
              headline_label: "Monthly EMI",
              metrics: [{ label: "Total payment", value: story.total }, { label: "Total interest", value: story.interest }],
            },
          )}
        />
      </MoreSection>
    </SavingsPage>
  );
}
