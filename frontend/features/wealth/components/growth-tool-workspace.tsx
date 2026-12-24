"use client";

import { useState } from "react";

import { WEALTH_DEFAULT_RATES } from "@/features/wealth/catalog/wealth-catalog";
import { fillSentence, MarkedSlider, MoneyInput, percentText, RateInput, useNumberField } from "@/features/wealth/components/savings/savings-inputs";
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
import { yearStops } from "@/features/wealth/lib/savings-input";
import { formatLocalNumber, formatTaka } from "@/features/wealth/lib/wealth-formatters";
import { buildGrowthStory } from "@/features/wealth/view-models/planning-view-model";
import { getWealthPlanningLanguage } from "@/features/wealth/wealth-planning-language";
import { getWealthSavingsLanguage } from "@/features/wealth/wealth-savings-language";
import type { AppLocale } from "@/lib/locale/app-locale";

const YEARS = { max: 30, min: 1 };
const FDR_TAX = 10;

export function GrowthToolWorkspace({ locale }: { locale: AppLocale }) {
  const language = getWealthSavingsLanguage(locale);
  const copy = getWealthPlanningLanguage(locale).growth;
  const save = useSaveScenario("cagr", "Understand past growth");
  const startField = useNumberField("100000", { min: 1 });
  const endField = useNumberField("180000", { min: 1 });
  const fdrField = useNumberField(WEALTH_DEFAULT_RATES.fdr, { max: 30 });
  const inflationField = useNumberField(WEALTH_DEFAULT_RATES.inflation, { max: 30 });
  const [years, setYears] = useState(5);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const start = startField.value;
  const end = endField.value;
  const story = buildGrowthStory({ start, end, years, fdrRate: fdrField.value, fdrTaxRate: FDR_TAX, inflationRate: inflationField.value });
  const grew = story.change >= 0;
  const money = (value: number) => formatTaka(value, locale);
  const yearText = language.years(years);
  const ahead = Math.round(end) - story.fdr;
  const widest = Math.max(end, story.fdr, story.keepingUp);
  const error = startField.invalid || endField.invalid
    ? language.common.amountError
    : fdrField.invalid || inflationField.invalid ? language.common.rateError : null;

  return (
    <SavingsPage locale={locale}>
      <AnswerCard
        error={error}
        art="cagr"
        picture={(
          <HeroPicture>
            <HeroHead tone={ahead < 0 ? "coral" : "green"}>
              <p>{copy.againstFdr}</p>
              <strong>{ahead === 0 ? copy.same : ahead > 0 ? copy.more(money(ahead)) : copy.less(money(-ahead))}</strong>
            </HeroHead>
            <BarRow label={copy.nowValue} value={money(end)}><GapBar of={widest} value={end} /></BarRow>
            <BarRow label={copy.fdr} value={money(story.fdr)}><GapBar muted of={widest} value={story.fdr} /></BarRow>
            <BarRow label={copy.prices} value={money(story.keepingUp)}><GapBar muted of={widest} value={story.keepingUp} /></BarRow>
            <MarkedSlider
              label={copy.slider}
              marks={yearStops(YEARS.min, YEARS.max).map((value) => ({ label: formatLocalNumber(value, locale), value }))}
              max={YEARS.max}
              min={YEARS.min}
              now={copy.sliderNow(yearText)}
              onChange={setYears}
              step={0.5}
              value={years}
              valueText={yearText}
            />
          </HeroPicture>
        )}
        settings={(
          <SettingsLine
            locale={locale}
            onToggle={setSettingsOpen}
            open={settingsOpen}
            summary={copy.settings(percentText(fdrField.value, locale), percentText(inflationField.value, locale))}
          >
            <RateInput hint={copy.fdrHint} invalid={fdrField.invalid} label={copy.fdrLabel} locale={locale} onChange={fdrField.set} value={fdrField.raw} />
            <RateInput invalid={inflationField.invalid} label={language.common.inflationLabel} locale={locale} onChange={inflationField.set} value={inflationField.raw} />
          </SettingsLine>
        )}
        stale={error !== null}
      >
        <h1>{copy.title}</h1>
        <p className={styles.sentence}>
          {fillSentence(copy.sentence, {
            start: <MoneyInput invalid={startField.invalid} label={copy.startLabel} locale={locale} onChange={startField.set} value={startField.raw} />,
            end: <MoneyInput invalid={endField.invalid} label={copy.endLabel} locale={locale} onChange={endField.set} value={endField.raw} />,
            years: <b className={styles.keep}>{copy.during(yearText)}</b>,
          })}
        </p>
        <BigAnswer format={percentText} label={grew ? copy.answerUp : copy.answerDown} locale={locale} loss={!grew} value={Math.abs(story.rate)} />
        <SplitFigures
          items={[
            { label: grew ? copy.totalUp : copy.totalDown, value: Math.abs(story.change) },
            { label: copy.real, value: percentText(story.realRate, locale) },
          ]}
          locale={locale}
        />
      </AnswerCard>

      <TipRow
        next={{ href: "/tools/invest", label: copy.next }}
        tip={story.doubleYears !== null
          ? <TipText parts={copy.tipDouble(language.years(story.doubleYears))} />
          : story.recovery !== null ? <TipText parts={copy.tipRecover(percentText(Math.round(story.recovery), locale))} /> : copy.tipFlat}
      />

      <MoreSection>
        <section>
          <h2>{copy.aboutTitle}</h2>
          <p>{copy.about}</p>
        </section>
        <SaveBlock
          locale={locale}
          onSaveScenario={() => save(
            { beginning_value: start, ending_value: end, years },
            { headline_value: Number(story.rate.toFixed(2)), headline_label: "CAGR", metrics: [{ label: "Total change", value: story.change }] },
          )}
        />
      </MoreSection>
    </SavingsPage>
  );
}
