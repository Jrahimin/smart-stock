"use client";

import { ArrowRight, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";

import { dateLabel } from "@/features/global-markets/market-data";
import { useMarketOverview } from "@/features/global-markets/queries";
import { WEALTH_DEFAULT_RATES } from "@/features/wealth/catalog/wealth-catalog";
import {
  AmountSlider,
  type AmountRange,
  fillSentence,
  MarkedSlider,
  MoneyInput,
  NumberField,
  percentText,
  RateInput,
  RatePill,
  Segmented,
} from "@/features/wealth/components/savings/savings-inputs";
import { AnswerCard, BigAnswer, MoreSection, SettingsLine, SplitFigures, TipRow, TipText } from "@/features/wealth/components/savings/savings-page";
import { BarRow, GapBar, HeroHead, HeroPicture, SplitBar } from "@/features/wealth/components/savings/savings-heroes";
import styles from "@/features/wealth/components/savings/savings.module.css";
import { getInvestmentLanguage } from "@/features/wealth/investment-language";
import { parseSavingsNumber, yearStops } from "@/features/wealth/lib/savings-input";
import { formatLocalNumber, formatTaka } from "@/features/wealth/lib/wealth-formatters";
import {
  buildFlatStory,
  buildGoldStory,
  buildInvestmentStory,
  buildLandStory,
  buildOfferStory,
  type InvestmentStory,
  monthlyTakaToProfit,
  type ProfitMode,
  profitToMonthlyTaka,
  rateToMatchFdr,
  weakerInvestment,
} from "@/features/wealth/view-models/investment-view-model";
import { getWealthSavingsLanguage } from "@/features/wealth/wealth-savings-language";
import type { AppLocale } from "@/lib/locale/app-locale";

export type InvestField =
  | "amount" | "bhori" | "costsRise" | "emptyMonths" | "income" | "incomeRise" | "katha" | "makingRate" | "monthlyCosts"
  | "price" | "priceRise" | "salePrice" | "shopCut" | "startCosts" | "stopMonth" | "taxRate" | "years";
/** `exact` keeps the full number when the box shows a rounded one. */
type NumberEntry = { invalid: boolean; raw: string; set: (raw: string, exact?: number) => void; value: number };
/** `price` is null until someone types their own. */
export type GoldChoice = { price: string | null; purity: "22k" | "21k" | "18k" | "traditional" };
export type ProfitChoice = { mode: ProfitMode; reinvest: boolean };
export type ViewProps = {
  /** Opens the offer card with this deal filled in. */
  checkOffer: (amount: number, monthly: number) => void;
  fdrRate: NumberEntry;
  /** `typed` is false while a box still has no number of its own. */
  field: (name: InvestField) => NumberEntry & { typed: boolean };
  gold: GoldChoice & { set: (choice: GoldChoice) => void };
  locale: AppLocale;
  profit: ProfitChoice & { set: (choice: ProfitChoice) => void };
};

const MAX_YEARS = 30;
const FDR_TAX = 10;
const PURITIES = ["22k", "21k", "18k", "traditional"] as const;

const PROFIT_MODES = ["yearly", "monthly", "taka"] as const satisfies readonly ProfitMode[];
const RATE_RANGES = { monthly: { marks: [0, 1, 2, 3, 4, 5], step: 0.1 }, yearly: { marks: [0, 5, 10, 15, 20, 25, 30], step: 0.5 } };
const MAX_RATE = 1_000;
const RENT_RANGE: AmountRange = { marks: [5_000, 25_000, 50_000, 75_000], max: 75_000, min: 5_000, step: 1_000 };
const KATHA_RANGE: AmountRange = { marks: [100_000, 400_000, 700_000, 1_000_000], max: 1_000_000, min: 100_000, step: 10_000 };

/** Round stops at fixed parts of an amount, such as none to three times the price. */
function rangeOf(amount: number, parts: number[]): AmountRange {
  const top = amount * parts[parts.length - 1];
  const step = 10 ** Math.max(Math.floor(Math.log10(Math.max(top, 1_000))) - 2, 0);
  const marks = parts.map((part) => Math.round((amount * part) / step) * step);
  return { marks, max: marks[marks.length - 1], min: marks[0], step };
}

/** Wording, formats and the boxes every card uses. */
function useView({ fdrRate, field, locale }: ViewProps) {
  const language = getWealthSavingsLanguage(locale);
  const copy = getInvestmentLanguage(locale);
  const [open, setOpen] = useState(false);
  const years = field("years").value;
  const money = (amount: number) => formatTaka(amount, locale);
  const percent = (rate: number | null) => (rate === null ? "—" : percentText(Number(rate.toFixed(1)), locale));
  return {
    copy,
    fdr: { rate: fdrRate.value, taxRate: FDR_TAX },
    language,
    money,
    percent,
    years,
    yearText: language.years(years),
    /** One message for any box that cannot be read. */
    errorIn: (names: InvestField[]) => (fdrRate.invalid || names.some((name) => field(name).invalid) ? copy.error : null),
    moneyBox: (name: InvestField, label: string) => {
      const item = field(name);
      return <MoneyInput invalid={item.invalid} label={label} locale={locale} onChange={item.set} value={item.raw} />;
    },
    moneySetting: (name: InvestField, label: string, hint?: string) => <NumberField hint={hint} label={label} locale={locale} money onChange={field(name).set} value={field(name).raw} />,
    rateSetting: (name: InvestField, label: string, hint?: string) => {
      const item = field(name);
      return <RateInput hint={hint} invalid={item.invalid} label={label} locale={locale} onChange={item.set} value={item.raw} />;
    },
    settings: (summary: string, children: ReactNode, withFdr = true) => (
      <SettingsLine locale={locale} onToggle={setOpen} open={open} summary={summary}>
        {children}
        {withFdr ? <RateInput invalid={fdrRate.invalid} label={copy.fdrRate} locale={locale} onChange={fdrRate.set} value={fdrRate.raw} /> : null}
      </SettingsLine>
    ),
    yearSlider: (
      <MarkedSlider
        label={copy.years}
        marks={yearStops(1, MAX_YEARS).map((year) => ({ label: formatLocalNumber(year, locale), value: year }))}
        max={MAX_YEARS}
        min={1}
        now={copy.yearsNow(language.years(years))}
        onChange={(year) => field("years").set(String(year))}
        value={years}
        valueText={language.years(years)}
      />
    ),
  };
}

export function AnythingView(props: ViewProps) {
  const { checkOffer, field, locale, profit: { mode, reinvest, set: setProfit } } = props;
  const { copy: all, errorIn, fdr, language, money, moneyBox, moneySetting, percent, rateSetting, settings, yearSlider, years, yearText } = useView(props);
  const copy = all.any;
  const value = (name: InvestField) => field(name).value;
  const price = value("price");
  const profit = field("income");
  const sale = field("salePrice");
  const tooHigh = mode !== "taka" && profit.value > MAX_RATE;
  const monthlyIncome = profitToMonthlyTaka(mode, tooHigh ? MAX_RATE : profit.value, price);
  const yearlyRate = monthlyTakaToProfit("yearly", monthlyIncome, price);
  const inputs = {
    costsRise: value("costsRise"),
    incomeRise: value("incomeRise"),
    monthlyCosts: value("monthlyCosts"),
    monthlyIncome,
    price,
    reinvest,
    // Until someone types a sale price, the money put in comes back.
    salePrice: sale.typed ? sale.value : price,
    startCosts: value("startCosts"),
    taxRate: value("taxRate"),
    years,
  };
  const story = buildInvestmentStory(inputs, fdr, Number(WEALTH_DEFAULT_RATES.inflation));
  const weaker = buildInvestmentStory(weakerInvestment(inputs), fdr);
  const matchRate = rateToMatchFdr(inputs, fdr);
  const offer = buildOfferStory({ amount: price, monthly: monthlyIncome, stopMonth: 1 }, fdr);
  const recovered = (row: InvestmentStory) => (typeof row.recovered === "string" ? copy.recoveredText[row.recovered] : language.months(row.recovered));
  const error = tooHigh ? all.error : errorIn(["price", "income", "startCosts", "monthlyCosts", "incomeRise", "costsRise", "taxRate", ...(sale.typed ? ["salePrice" as const] : [])]);
  const widest = Math.max(story.profit, story.fdr.profit, story.keepUp);
  const summary = [
    sale.typed && sale.value !== price ? copy.settingsSale(money(sale.value)) : null,
    value("startCosts") > 0 ? copy.settings(money(value("startCosts"))) : null,
    value("monthlyCosts") > 0 ? copy.settingsMonthly(money(value("monthlyCosts"))) : null,
  ].filter(Boolean).join(", ");

  /** The same deal in the other words, so the answer does not change. */
  function changeMode(next: ProfitMode) {
    const same = monthlyTakaToProfit(next, monthlyIncome, price);
    profit.set(String(Number(same.toFixed(next === "taka" ? 0 : 2))), same);
    setProfit({ mode: next, reinvest });
  }

  function profitSlider() {
    if (mode === "taka") return <AmountSlider field={profit} label={copy.askProfit[mode]} locale={locale} range={rangeOf(price, [0, 0.01, 0.03, 0.05])} short={language.shortTaka} />;
    const { marks, step } = RATE_RANGES[mode];
    const max = marks[marks.length - 1];
    const at = Math.min(Number((Math.round(profit.value / step) * step).toFixed(1)), max);
    return (
      <MarkedSlider
        compact
        exact={Math.abs(at - profit.value) < 0.001}
        label={copy.askProfit[mode]}
        marks={marks.map((rate) => ({ label: percentText(rate, locale), value: rate }))}
        max={max}
        min={0}
        onChange={(rate) => profit.set(String(rate))}
        step={step}
        value={at}
        valueText={percentText(at, locale)}
      />
    );
  }

  return (
    <>
      <AnswerCard
        art="invest"
        error={error}
        picture={(
          <HeroPicture>
            <HeroHead tone={story.lead < 0 ? "coral" : "green"}>
              <p>{copy.againstFdr}</p>
              <strong>{story.lead === 0 ? copy.same : story.lead > 0 ? copy.more(money(story.lead)) : copy.less(money(-story.lead))}</strong>
              <p>{all.taxNote(value("taxRate") > 0 ? percent(value("taxRate")) : null, percent(FDR_TAX))}</p>
            </HeroHead>
            <BarRow label={copy.thisOne} value={money(story.profit)}><GapBar of={widest} value={story.profit} /></BarRow>
            <BarRow label="FDR" value={money(story.fdr.profit)}><GapBar muted of={widest} value={story.fdr.profit} /></BarRow>
            <BarRow label={copy.prices} value={money(story.keepUp)}><GapBar muted of={widest} value={story.keepUp} /></BarRow>
            {yearSlider}
          </HeroPicture>
        )}
        settings={settings(summary || copy.settingsNone, (
          <>
            <NumberField hint={copy.saleHint} label={copy.saleLabel} locale={locale} money onChange={sale.set} value={sale.typed ? sale.raw : field("price").raw} />
            {moneySetting("startCosts", copy.startCosts)}
            {moneySetting("monthlyCosts", copy.monthlyCosts)}
            {rateSetting("incomeRise", copy.incomeRise)}
            {rateSetting("costsRise", copy.costsRise)}
            {rateSetting("taxRate", copy.incomeTax)}
          </>
        ))}
        stale={error !== null}
      >
        <h1>{copy.title}</h1>
        <div className={styles.form}>
          <div className={styles.formRow}>
            <span>{copy.priceLabel}</span>
            {moneyBox("price", copy.priceLabel)}
          </div>
          <div className={styles.modeRow}>
            <Segmented label={copy.modeLabel} onChange={changeMode} options={PROFIT_MODES.map((key) => ({ label: copy.modes[key], value: key }))} value={mode} />
          </div>
          <div className={styles.formRow}>
            <span>{copy.askProfit[mode]}</span>
            {mode === "taka"
              ? moneyBox("income", copy.askProfit.taka)
              : <RatePill invalid={profit.invalid || tooHigh} label={copy.askProfit[mode]} locale={locale} onChange={profit.set} value={profit.raw} />}
          </div>
          {profitSlider()}
          <div className={styles.formRow}>
            <span>{copy.keepLabel}</span>
            <Segmented
              label={copy.keepLabel}
              onChange={(choice) => setProfit({ mode, reinvest: choice === "put" })}
              options={(["take", "put"] as const).map((key) => ({ label: copy.keep[key], value: key }))}
              small
              value={reinvest ? "put" : "take"}
            />
          </div>
        </div>
        <BigAnswer label={story.profit < 0 ? copy.loss(yearText) : copy.profit(yearText)} locale={locale} loss={story.profit < 0} value={Math.abs(story.profit)} />
        <SplitFigures
          items={[
            mode === "yearly" ? { label: copy.meansMonthly, value: Math.round(monthlyIncome) } : { label: copy.meansYearly, value: percent(yearlyRate) },
            { label: "ROI", value: percent(story.roi) },
          ]}
          locale={locale}
        />
      </AnswerCard>

      <TipRow
        action={offer.care === "high" && offer.timesFdr !== null ? { label: copy.highAction, onClick: () => checkOffer(price, Math.round(monthlyIncome)) } : undefined}
        next={{ href: "/wealth/tools/fdr", label: all.next }}
        tip={offer.care === "high" && offer.timesFdr !== null
          ? <TipText parts={copy.high(percent(yearlyRate), formatLocalNumber(Number(offer.timesFdr.toFixed(1)), locale))} />
          : matchRate === null ? copy.tipNever : matchRate === 0 ? copy.tipSale : <TipText parts={copy.tip(percent(matchRate))} />}
      />

      <MoreSection>
        <section>
          <h2>{copy.worse.title}</h2>
          <table className={`${styles.table} ${styles.sameWeight}`}>
            <thead><tr><td /><th scope="col">{copy.worse.now}</th><th scope="col">{copy.worse.weak}</th></tr></thead>
            <tbody>
              <tr><th scope="row">{copy.worse.putIn}</th><td>{money(story.putIn)}</td><td>{money(weaker.putIn)}</td></tr>
              <tr><th scope="row">{copy.worse.income}</th><td>{money(story.income)}</td><td>{money(weaker.income)}</td></tr>
              <tr><th scope="row">{copy.worse.sale}</th><td>{money(story.sale)}</td><td>{money(weaker.sale)}</td></tr>
              <tr data-total><th scope="row">{copy.worse.profit}</th><td>{money(story.profit)}</td><td>{money(weaker.profit)}</td></tr>
              <tr><th scope="row">ROI</th><td>{percent(story.roi)}</td><td>{percent(weaker.roi)}</td></tr>
              <tr><th scope="row">{copy.worse.yearly}</th><td>{percent(story.yearly)}</td><td>{percent(weaker.yearly)}</td></tr>
              <tr><th scope="row">{copy.recovered}</th><td>{recovered(story)}</td><td>{recovered(weaker)}</td></tr>
            </tbody>
          </table>
          <p>{copy.worse.note}{reinvest ? null : ` ${copy.worse.noteTake}`}</p>
        </section>
        <section>
          <h2>{copy.shares.title}</h2>
          <p>{copy.shares.text}</p>
          <Link className={styles.textLink} href="/stocks">{copy.shares.link}<ArrowRight aria-hidden="true" size={15} /></Link>
        </section>
      </MoreSection>
    </>
  );
}

export function FlatView(props: ViewProps) {
  const { field, locale } = props;
  const { copy: all, errorIn, fdr, language, money, moneyBox, moneySetting, percent, rateSetting, settings, yearSlider, years, yearText } = useView(props);
  const copy = all.flat;
  const empty = field("emptyMonths");
  const story = buildFlatStory({
    emptyMonths: empty.value,
    monthlyCosts: field("monthlyCosts").value,
    price: field("price").value,
    rent: field("income").value,
    rentRise: field("incomeRise").value,
    startCosts: field("startCosts").value,
    years,
  }, fdr);
  const error = errorIn(["price", "income", "startCosts", "monthlyCosts", "emptyMonths", "incomeRise"]);
  const widest = Math.max(story.income, story.fdrProfit);
  const span = (months: number) => {
    const whole = Math.round(months);
    const inYears = Math.floor(whole / 12);
    return all.yearsAndMonths(inYears > 0 ? language.years(inYears) : null, whole % 12 > 0 || whole === 0 ? language.months(whole % 12) : null);
  };
  return (
    <>
      <AnswerCard
        art="flat"
        error={error}
        picture={(
          <HeroPicture>
            <HeroHead tone={story.income < 0 ? "coral" : "green"}><p>{copy.share(yearText)}</p><strong>{copy.shareValue(percent(Math.round(story.share)))}</strong>
              <p>{all.taxNote(null, percent(FDR_TAX))}</p>
            </HeroHead>
            <BarRow label={copy.fromRent} value={money(story.income)}><GapBar of={widest} value={story.income} /></BarRow>
            <BarRow label={copy.fdrProfit} value={money(story.fdrProfit)}><GapBar muted of={widest} value={story.fdrProfit} /></BarRow>
            {yearSlider}
          </HeroPicture>
        )}
        settings={settings(copy.settings(language.months(empty.value), money(field("monthlyCosts").value)), (
          <>
            <NumberField label={copy.emptyMonths} locale={locale} onChange={empty.set} suffix={copy.monthsUnit} value={empty.raw} />
            {moneySetting("monthlyCosts", copy.monthlyCosts)}
            {rateSetting("incomeRise", copy.rentRise)}
            {moneySetting("startCosts", copy.startCosts, copy.startCostsHint)}
          </>
        ))}
        stale={error !== null}
      >
        <h1>{copy.title}</h1>
        <p className={styles.sentence}>{fillSentence(copy.sentence, { price: moneyBox("price", copy.priceLabel), rent: moneyBox("income", copy.rentLabel) })}</p>
        <AmountSlider field={field("income")} label={copy.rentLabel} locale={locale} range={RENT_RANGE} short={language.shortTaka} />
        <BigAnswer format={(months) => (story.paybackMonths === null ? copy.never : span(months))} label={copy.answer} locale={locale} loss={story.paybackMonths === null} value={story.paybackMonths ?? 0} />
        <SplitFigures items={[{ label: copy.perYear, value: story.perYear }, { label: copy.yieldRate, value: all.perYear(percent(story.yieldRate)) }]} locale={locale} />
      </AnswerCard>
      <TipRow
        next={{ href: "/wealth/tools/fdr", label: all.next }}
        tip={story.saleToMatchFdr > 0 ? <TipText parts={copy.tip(yearText, money(story.saleToMatchFdr))} /> : copy.tipIncome}
      />
    </>
  );
}

export function LandView(props: ViewProps) {
  const { field, locale } = props;
  const { copy: all, errorIn, fdr, language, money, moneyBox, moneySetting, percent, settings, yearSlider, years, yearText } = useView(props);
  const copy = all.land;
  const katha = field("katha");
  const perKatha = field("price").value;
  const costs = field("startCosts").value;
  const story = buildLandStory({ katha: katha.value, perKatha, startCosts: costs, years }, fdr);
  const error = errorIn(["katha", "price", "startCosts"]);
  const widest = Math.max(story.toMatchFdr, story.toRecover);
  return (
    <>
      <AnswerCard
        art="land"
        error={error}
        picture={(
          <HeroPicture>
            <HeroHead><p>{copy.rise(yearText)}</p><strong>{percent(story.rise)}</strong>
              <p>{all.taxNote(null, percent(FDR_TAX))}</p>
            </HeroHead>
            <BarRow label={copy.recover} value={money(story.toRecover)}><GapBar muted of={widest} value={story.toRecover} /></BarRow>
            <BarRow label={all.matchFdr} value={money(story.toMatchFdr)}><GapBar of={widest} value={story.toMatchFdr} /></BarRow>
            {yearSlider}
          </HeroPicture>
        )}
        settings={settings(copy.settings(money(costs)), moneySetting("startCosts", copy.startCosts, copy.startCostsHint))}
        stale={error !== null}
      >
        <h1>{copy.title}</h1>
        <p className={styles.sentence}>
          {fillSentence(copy.sentence, {
            katha: <RatePill invalid={katha.invalid} label={copy.kathaLabel} locale={locale} onChange={katha.set} unit={copy.kathaUnit} value={katha.raw} />,
            price: moneyBox("price", copy.priceLabel),
          })}
        </p>
        <AmountSlider field={field("price")} label={copy.priceLabel} locale={locale} range={KATHA_RANGE} short={language.shortTaka} />
        <BigAnswer label={copy.answer(yearText)} locale={locale} value={story.toMatchFdr} />
        <SplitFigures items={[{ label: copy.total, value: story.putIn }, { label: copy.yearlyRise, value: all.perYear(percent(story.yearlyRise)) }]} locale={locale} />
      </AnswerCard>
      <TipRow next={{ href: "/wealth/tools/fdr", label: all.next }} tip={<TipText parts={copy.tip(yearText)} />} />
    </>
  );
}

export function GoldView(props: ViewProps) {
  const { field, gold: { price: typedPrice, purity, set: setGold }, locale } = props;
  const { copy: all, errorIn, money, percent, rateSetting, settings } = useView(props);
  const copy = all.gold;
  const market = useMarketOverview();
  const saved = market.data?.gold_rates.find((rate) => rate.purity === purity);
  const savedPrice = saved?.per_bhori ? String(Math.round(Number(saved.per_bhori))) : "";
  const price = typedPrice ?? savedPrice;
  const readPrice = parseSavingsNumber(price, { min: 1 });
  const bhori = field("bhori");
  const priceRise = field("priceRise");
  const story = buildGoldStory({
    bhori: bhori.value,
    makingRate: field("makingRate").value,
    pricePerBhori: readPrice ?? 0,
    priceRise: priceRise.value,
    shopCut: field("shopCut").value,
  });
  const noPrice = readPrice === null && typedPrice === null;
  const error = noPrice ? (market.isPending ? null : copy.noPrice) : readPrice === null ? all.error : errorIn(["bhori", "makingRate", "shopCut"]);
  const widest = Math.max(story.paid, story.received);
  const riseText = percent(priceRise.value);
  const old = typedPrice === null && saved?.official && saved.official.freshness !== "fresh" ? dateLabel(locale, saved.official.as_of) : null;
  return (
    <>
      <AnswerCard
        art="gold"
        error={error}
        picture={(
          <HeroPicture>
            <HeroHead><p>{copy.recover}</p><strong>{percent(story.riseToRecover)}</strong></HeroHead>
            <BarRow label={copy.paidBar} value={money(story.paid)}><GapBar muted of={widest} value={story.paid} /></BarRow>
            <BarRow label={copy.receivedBar} value={money(story.received)}><GapBar of={widest} value={story.received} /></BarRow>
            <MarkedSlider
              label={copy.slider}
              marks={[0, 10, 25, 50].map((rise) => ({ label: percentText(rise, locale), value: rise }))}
              max={50}
              min={0}
              now={copy.sliderNow(riseText)}
              onChange={(rise) => priceRise.set(String(rise))}
              value={priceRise.value}
              valueText={riseText}
            />
          </HeroPicture>
        )}
        settings={settings(copy.settings(percent(field("makingRate").value), percent(field("shopCut").value)), (
          <>
            {rateSetting("makingRate", copy.making, copy.makingHint)}
            {rateSetting("shopCut", copy.cut, copy.cutHint)}
          </>
        ), false)}
        stale={error !== null || noPrice}
      >
        <h1>{copy.title}</h1>
        <p className={styles.sentence}>
          {fillSentence(copy.sentence, {
            bhori: <RatePill invalid={bhori.invalid} label={copy.bhoriLabel} locale={locale} onChange={bhori.set} unit={copy.bhoriUnit} value={bhori.raw} />,
            price: <MoneyInput invalid={error !== null && readPrice === null} label={copy.priceLabel} locale={locale} onChange={(next) => setGold({ price: next, purity })} value={price} />,
            purity: (
              <label className={styles.pill}>
                <select aria-label={copy.purityLabel} onChange={(event) => setGold({ price: null, purity: event.target.value as GoldChoice["purity"] })} value={purity}>
                  {PURITIES.map((key) => <option key={key} value={key}>{copy.purities[key]}</option>)}
                </select>
                <ChevronDown aria-hidden="true" size={14} />
              </label>
            ),
          })}
        </p>
        <MarkedSlider
          compact
          exact={Number.isInteger(bhori.value)}
          label={copy.bhoriLabel}
          marks={[1, 3, 5, 10].map((weight) => ({ label: formatLocalNumber(weight, locale), value: weight }))}
          max={10}
          min={1}
          onChange={(weight) => bhori.set(String(weight))}
          value={Math.min(Math.max(Math.round(bhori.value), 1), 10)}
          valueText={`${formatLocalNumber(bhori.value, locale)} ${copy.bhoriUnit}`}
        />
        <BigAnswer label={priceRise.value === 0 ? copy.sellToday : copy.sellLater(riseText)} locale={locale} value={story.received} />
        <SplitFigures items={[{ label: copy.paid, value: story.paid }, { label: story.gain > 0 ? copy.gained : copy.lost, value: Math.abs(story.gain) }]} locale={locale} />
      </AnswerCard>
      <TipRow next={{ href: "/wealth/global-markets", label: copy.next }} tip={<TipText parts={old ? copy.oldPrice(old) : copy.tip} />} />
    </>
  );
}

const CARE_TONE = { high: "coral", near: "green", some: "gold" } as const;

export function OfferView(props: ViewProps) {
  const { field, locale } = props;
  const { copy: all, errorIn, fdr, language, money, moneyBox, percent } = useView(props);
  const copy = all.offer;
  const amount = field("amount").value;
  const stop = field("stopMonth");
  const story = buildOfferStory({ amount, monthly: field("income").value, stopMonth: stop.value }, fdr);
  const error = errorIn(["amount", "income"]);
  const widest = Math.max(story.yearly, story.fdrYearly);
  const months = language.months(stop.value);
  const lost = Math.max(-story.ifStopped, 0);
  return (
    <>
      <AnswerCard
        art="offer"
        error={error}
        picture={(
          <HeroPicture>
            <HeroHead tone={CARE_TONE[story.care]}>
              <p>{story.timesFdr === null ? "FDR" : copy.times(formatLocalNumber(Number(story.timesFdr.toFixed(1)), locale))}</p>
              <strong>{copy.care[story.care]}</strong>
            </HeroHead>
            <BarRow label={copy.thisOffer} value={all.perYear(percent(story.yearly))}><SplitBar first={{ label: "", value: story.care === "near" ? story.yearly : 0 }} of={widest} second={{ label: "", value: story.care === "near" ? 0 : story.yearly }} tone={story.care === "high" ? "coral" : "gold"} /></BarRow>
            <BarRow label={all.fdrAfterTax} value={all.perYear(percent(story.fdrYearly))}><GapBar muted of={widest} value={story.fdrYearly} /></BarRow>
            <BarRow label={copy.stopped(months)} value={story.ifStopped < 0 ? <span className={styles.lossText}>{copy.loss(money(lost))}</span> : story.ifStopped > 0 ? copy.gain(money(story.ifStopped)) : copy.even}>
              <SplitBar first={{ label: "", value: story.received }} of={Math.max(amount, story.received)} second={{ label: "", value: lost }} tone="coral" />
            </BarRow>
            <MarkedSlider
              label={copy.slider}
              marks={[1, 6, 12, 18, 24].map((month) => ({ label: formatLocalNumber(month, locale), value: month }))}
              max={24}
              min={1}
              now={copy.sliderNow(months)}
              onChange={(month) => stop.set(String(month))}
              value={stop.value}
              valueText={months}
            />
          </HeroPicture>
        )}
        stale={error !== null}
      >
        <h1>{copy.title}</h1>
        <p className={styles.sentence}>{fillSentence(copy.sentence, { amount: moneyBox("amount", copy.amountLabel), monthly: moneyBox("income", copy.monthlyLabel) })}</p>
        <AmountSlider field={field("income")} label={copy.monthlyLabel} locale={locale} range={rangeOf(amount, [0.005, 0.02, 0.05, 0.1])} short={language.shortTaka} />
        <BigAnswer format={(rate) => percent(rate)} label={copy.answer} locale={locale} loss={story.care === "high"} value={story.yearly} />
        <SplitFigures items={[{ label: copy.ownMoney, value: story.monthsToOwnMoney === null ? copy.never : language.months(story.monthsToOwnMoney) }, { label: copy.fdrMonthly, value: story.fdrMonthly }]} locale={locale} />
      </AnswerCard>
      <TipRow next={{ href: "/wealth/tools/fdr", label: copy.next }} tip={<TipText parts={copy.tip} />} />
    </>
  );
}
