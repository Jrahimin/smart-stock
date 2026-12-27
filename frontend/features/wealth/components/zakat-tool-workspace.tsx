"use client";

import { CircleCheck, CirclePlus, Lightbulb } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import { useAuth } from "@/features/auth/context/auth-context";
import { dateLabel } from "@/features/global-markets/market-data";
import { WEALTH_TOOL_CONFIG } from "@/features/wealth/catalog/wealth-catalog";
import { WealthInfoModal } from "@/features/wealth/components/wealth-info-modal";
import { AnswerCard, MoreSection, SavingsPage, SettingsLine, useCountUp } from "@/features/wealth/components/savings/savings-page";
import savings from "@/features/wealth/components/savings/savings.module.css";
import { useZakat } from "@/features/wealth/hooks/use-zakat";
import { carryPaper } from "@/features/wealth/money/money-carry";
import { takeGoldDraft } from "@/features/wealth/lib/gold-valuation-draft";
import { appendLocalScenarioTitle } from "@/features/wealth/lib/local-money-snapshot";
import { parseSavingsNumber } from "@/features/wealth/lib/savings-input";
import { formatLocalNumber, formatTaka, localizeDigits } from "@/features/wealth/lib/wealth-formatters";
import type { GoldPurity, ZakatBasis, ZakatInputs, ZakatResult } from "@/features/wealth/types/zakat-types";
import { getWealthSavingsLanguage } from "@/features/wealth/wealth-savings-language";
import { getWealthToolsLanguage } from "@/features/wealth/wealth-tools-language";
import { getZakatLanguage } from "@/features/wealth/zakat-language";
import { saveWealthScenario } from "@/lib/api/wealth-api";
import type { AppLocale } from "@/lib/locale/app-locale";

import styles from "./zakat-tool-workspace.module.css";

const AMOUNT_KEYS = ["cash", "gold", "investments", "receivables", "liabilities"] as const;
type AmountKey = (typeof AMOUNT_KEYS)[number];
type Entries = Record<AmountKey, string>;

const EMPTY: Entries = { cash: "", gold: "", investments: "", receivables: "", liabilities: "" };
const NO_PRICES: Record<ZakatBasis, string> = { silver: "", gold: "" };
const PURITIES: GoldPurity[] = ["22k", "21k", "18k", "traditional"];
type GoldEntry = { by: "weight" | "value"; bhori: string; ana: string; purity: GoldPurity; note: string };
const NO_GOLD: GoldEntry = { by: "weight", bhori: "", ana: "", purity: "22k", note: "" };
/** Shown until the visitor enters something. The boxes stay empty, so there is nothing to delete. */
const EXAMPLE_CASH = 300_000;
/** Long enough to finish typing a number, so the answer does not flip at every digit. */
const SETTLE_MS = 300;
/** Survives a visit to the gold tool and back. In memory only: nothing is stored or put in a URL. */
let kept: { entries: Entries; basis: ZakatBasis; prices: Record<ZakatBasis, string>; gold: GoldEntry } | null = null;

const fill = (text: string, parts: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_match, key: string) => parts[key] ?? "");

export function ZakatToolWorkspace({ locale }: { locale: AppLocale }) {
  const copy = getZakatLanguage(locale);
  const guide = getWealthToolsLanguage(locale).zakat;
  const { isAuthenticated } = useAuth();
  const [entries, setEntries] = useState(EMPTY);
  const [basis, setBasis] = useState<ZakatBasis>("silver");
  const [prices, setPrices] = useState(NO_PRICES);
  const [gold, setGold] = useState(NO_GOLD);
  const [guideOpen, setGuideOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState<boolean | null>(null);
  const restored = useRef(false);

  useEffect(() => {
    if (!restored.current) {
      restored.current = true;
      const draft = takeGoldDraft();
      setEntries({ ...(kept?.entries ?? EMPTY), ...(draft ? { gold: draft.amount } : {}) });
      setBasis(kept?.basis ?? "silver");
      setPrices(kept?.prices ?? NO_PRICES);
      setGold({ ...(kept?.gold ?? NO_GOLD), ...(draft ? { by: "value", bhori: "", ana: "", note: draft.note } : {}) });
      return;
    }
    kept = { entries, basis, prices, gold };
  }, [basis, entries, gold, prices]);

  const amounts = Object.fromEntries(
    AMOUNT_KEYS.map((key) => [key, entries[key].trim() ? parseSavingsNumber(entries[key]) : 0]),
  ) as Record<AmountKey, number | null>;
  const price = prices[basis].trim() ? parseSavingsNumber(prices[basis], { min: 0.01, max: 100_000_000 }) : undefined;
  const byWeight = gold.by === "weight";
  const bhori = gold.bhori.trim() ? parseSavingsNumber(gold.bhori, { max: 100_000 }) : 0;
  const ana = gold.ana.trim() ? parseSavingsNumber(gold.ana, { max: 15.99 }) : 0;
  const badWeight = bhori === null || ana === null;
  const readable = price !== null && (byWeight ? !badWeight : amounts.gold !== null)
    && AMOUNT_KEYS.every((key) => key === "gold" || amounts[key] !== null);
  const typed: ZakatInputs | null = readable
    ? {
        ...(amounts as Record<AmountKey, number>),
        basis,
        gold: byWeight ? 0 : amounts.gold!,
        gold_bhori: byWeight ? bhori! : 0,
        gold_ana: byWeight ? ana! : 0,
        gold_purity: gold.purity,
        ...(price === undefined ? {} : { price_per_bhori: price }),
      }
    : null;
  const example = [entries.cash, entries.investments, entries.receivables, entries.liabilities,
    ...(byWeight ? [gold.bhori, gold.ana] : [entries.gold])].every((text) => !text.trim());
  const settled = useSettled({ inputs: typed && example ? { ...typed, cash: EXAMPLE_CASH } : typed, example });
  const query = useZakat(settled.inputs, settled.example);
  // The last answer stays up until the next one is ready, so nothing disappears in between.
  const result = query.data;
  const nisab = result?.nisab;
  const shownBasis = nisab?.basis ?? basis;
  const oldPrice = nisab && nisab.saved_price_status !== "fresh" ? nisab.saved_price_status : null;
  // Without a fresh rate, gold can only be entered in taka.
  const noGoldPrice = result !== undefined && result.gold.price_per_bhori === null;
  useEffect(() => {
    if (noGoldPrice && result?.gold.purity === gold.purity) setGold((all) => (all.by === "weight" ? { ...all, by: "value" } : all));
  }, [gold.purity, noGoldPrice, result?.gold.purity]);
  const priceParts = {
    metal: copy.basis.metalNames[shownBasis],
    date: dateLabel(locale, nisab?.saved_price_at),
    price: formatTaka(nisab?.saved_price_per_bhori, locale),
  };
  const priceField = (
    <AmountField
      error={price === null ? copy.form.invalidPrice : undefined}
      label={fill(copy.basis.priceLabel, priceParts)}
      locale={locale}
      onChange={(value) => setPrices((all) => ({ ...all, [basis]: value }))}
      value={prices[basis]}
    />
  );

  const [message, setMessage] = useState<string | null>(null);
  const common = getWealthSavingsLanguage(locale).common;
  const own = readable && result !== undefined && !result.example;
  const due = readable && result?.status === "due";
  const showMore = moreOpen ?? (["investments", "receivables", "liabilities"] as const).some((key) => entries[key].trim());

  async function saveScenario() {
    if (!typed || !result) return;
    appendLocalScenarioTitle(WEALTH_TOOL_CONFIG.zakat.title);
    try {
      if (isAuthenticated) {
        await saveWealthScenario({
          scenario_type: "TOOL",
          slug: "zakat",
          title: WEALTH_TOOL_CONFIG.zakat.title,
          input_json: typed,
          output_json: result,
        });
      }
      setMessage(common.scenarioSaved);
    } catch {
      setMessage(common.saveFailed);
    }
  }

  const amountField = (key: AmountKey, extra?: ReactNode) => (
    <AmountField
      error={amounts[key] === null ? copy.form.invalid : undefined}
      label={copy.form[key]}
      locale={locale}
      onChange={(value) => {
        setMessage(null);
        if (key === "gold") setGold((all) => ({ ...all, bhori: "", ana: "", note: "" }));
        setEntries((current) => ({ ...current, [key]: value }));
      }}
      placeholder={key === "cash" && example ? formatTaka(EXAMPLE_CASH, locale) : undefined}
      value={entries[key]}
    >
      {extra}
    </AmountField>
  );

  const nisabLine = nisab?.amount
    ? fill(copy.basis.line, { metal: copy.basis.metals[shownBasis], amount: formatTaka(nisab.amount, locale) })
    : fill(copy.basis.lineNoPrice, { metal: copy.basis.metals[shownBasis] });

  return (
    <SavingsPage locale={locale}>
      <AnswerCard
        picture={(
          <div className={styles.picture}>
            <ZakatDisc due={due} />
            {result?.nisab.amount ? <NisabBar copy={copy} locale={locale} result={result} /> : null}
            <div className={styles.nisab}>
              <SettingsLine locale={locale} onToggle={setSettingsOpen} open={settingsOpen} summary={nisabLine}>
                <Nisab basis={basis} copy={copy} locale={locale} onBasis={setBasis}>
                  {nisab && !oldPrice ? priceField : null}
                </Nisab>
              </SettingsLine>
              {nisab?.price_from === "saved" ? (
                <p className={styles.source}>
                  {fill(copy.basis.priceLine, { ...priceParts, metal: copy.basis.metals[shownBasis], price: formatTaka(nisab.price_per_bhori, locale) })} ·{" "}
                  <a href={nisab.source_url ?? undefined} rel="noreferrer" target="_blank">{nisab.provider}</a>
                </p>
              ) : nisab?.price_from === "user" ? <p className={styles.source}>{copy.basis.ownPrice}</p> : null}
            </div>
          </div>
        )}
        settings={null}
      >
        <h1>{copy.title}</h1>
        <Answer
          copy={copy}
          failed={query.isError}
          locale={locale}
          onRetry={() => void query.refetch()}
          onUseGold={basis === "silver" && result?.gold_only ? () => setBasis("gold") : undefined}
          readable={readable}
          result={result}
        />
        {oldPrice ? (
          <>
            <p className={styles.warning}>{fill(copy.basis[oldPrice], priceParts)}</p>
            {priceField}
          </>
        ) : null}
        <div className={`${styles.fields} ${styles.main}`}>
          {amountField("cash")}
          <GoldField
            amount={amounts.gold}
            copy={copy}
            entry={gold}
            invalidWeight={byWeight && badWeight}
            locale={locale}
            noPrice={noGoldPrice}
            onChange={(next) => { setMessage(null); setGold((all) => ({ ...all, ...next })); }}
            onValue={(value) => {
              setMessage(null);
              setGold((all) => ({ ...all, bhori: "", ana: "", note: "" }));
              setEntries((all) => ({ ...all, gold: value }));
            }}
            onValueMode={() => {
              // Switching to taka carries over what the weight came to.
              if (Number(result?.gold.value)) setEntries((all) => ({ ...all, gold: String(result?.gold.value) }));
              setGold((all) => ({ ...all, by: "value" }));
            }}
            rate={result?.gold}
            value={entries.gold}
          />
          <button aria-expanded={showMore} className={styles.more} onClick={() => setMoreOpen(!showMore)} type="button">
            <CirclePlus aria-hidden="true" size={18} />
            <span><b>{copy.form.more}</b>{copy.form.moreHint}</span>
          </button>
        </div>
        {showMore ? (
          <div className={`${styles.fields} ${styles.extra}`}>
            {amountField("investments", copy.form.investmentsHint)}
            {amountField("receivables")}
            {amountField("liabilities", copy.form.liabilitiesHint)}
          </div>
        ) : null}
      </AnswerCard>

      <div className={savings.tip}>
        <span aria-hidden="true" className={savings.tipIcon}><Lightbulb size={18} strokeWidth={1.8} /></span>
        <p>
          {copy.tip[0]}
          <button className={styles.inline} onClick={() => setMoreOpen(true)} type="button">‘{copy.tip[1]}’</button>
          {copy.tip[2]}
        </p>
      </div>

      <MoreSection>
        <section>
        <p>{copy.note}</p>
        <div className={styles.actions}>
          <button className={styles.action} onClick={() => setGuideOpen(true)} type="button">{guide.learnMore}</button>
          <Link className={styles.action} href="/wealth/snapshot" onClick={() => carryPaper({ type: "gold" })}>{copy.addGold}</Link>
          {own && result.status !== "price_needed" ? (
            <button className={styles.action} onClick={() => void saveScenario()} type="button">{common.saveScenario}</button>
          ) : null}
        </div>
        {message ? <p role="status">{message}</p> : null}
        </section>
      </MoreSection>
      <WealthInfoModal closeLabel={guide.modal.close} content={guide.modal} isOpen={guideOpen} locale={locale} onClose={() => setGuideOpen(false)} />
    </SavingsPage>
  );
}

/** Zakat as a small part of the whole. The gold slice appears only when some is due. */
function ZakatDisc({ due }: { due: boolean }) {
  const id = useId();
  const point = (degrees: number, dx = 0, dy = 0) => {
    const angle = (degrees * Math.PI) / 180;
    return `${(220 + 178 * Math.cos(angle) + dx).toFixed(1)} ${(125 + 96 * Math.sin(angle) + dy).toFixed(1)}`;
  };
  const [from, to, depth] = [2, 22, 36];
  return (
    <svg aria-hidden="true" className={styles.disc} data-due={due} viewBox="0 0 440 280">
      <defs>
        <linearGradient id={`${id}top`} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="var(--green-t2)" />
          <stop offset="0.35" stopColor="var(--green-1)" />
          <stop offset="1" stopColor="var(--green-2)" />
        </linearGradient>
        <linearGradient id={`${id}side`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="var(--green-3)" />
          <stop offset="0.5" stopColor="var(--green-1)" />
          <stop offset="1" stopColor="var(--green-3)" />
        </linearGradient>
        <linearGradient id={`${id}gold`} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#fbeab8" />
          <stop offset="1" stopColor="#c2933c" />
        </linearGradient>
      </defs>
      <ellipse className={styles.floor} cx="220" cy="196" rx="182" ry="66" />
      <g className={styles.whole}>
        <path d={`M${point(0)} A178 96 0 0 1 ${point(180)} v${depth} A178 96 0 0 0 ${point(0, 0, depth)} Z`} fill={`url(#${id}side)`} />
        <ellipse className={styles.edge} cx="220" cy="125" fill={`url(#${id}top)`} rx="178" ry="96" />
      </g>
      <g className={styles.cut}>
        <path d={`M${point(to)} A178 96 0 0 1 ${point(180)} v${depth} A178 96 0 0 0 ${point(to, 0, depth)} Z`} fill={`url(#${id}side)`} />
        <path d={`M220 125 L${point(from)} v${depth} L220 ${125 + depth} Z`} fill="var(--green-3)" />
        <path className={styles.edge} d={`M220 125 L${point(to)} A178 96 0 1 1 ${point(from)} Z`} fill={`url(#${id}top)`} />
        <g className={styles.slice}>
          <path d={`M${point(from, 30, 8)} A178 96 0 0 1 ${point(to, 30, 8)} v${depth * 0.7} A178 96 0 0 0 ${point(from, 30, 8 + depth * 0.7)} Z`} fill="#a87a2c" />
          <path d={`M250 133 L${point(to, 30, 8)} v${depth * 0.7} L250 ${133 + depth * 0.7} Z`} fill="#8d6522" />
          <path className={styles.edge} d={`M250 133 L${point(from, 30, 8)} A178 96 0 0 1 ${point(to, 30, 8)} Z`} fill={`url(#${id}gold)`} />
        </g>
      </g>
    </svg>
  );
}

/** Where the wealth stands against the nisab line. Both figures and the gap come from the backend. */
function NisabBar({ copy, locale, result }: { copy: Copy; locale: AppLocale; result: ShownResult }) {
  const wealth = Math.max(Number(result.wealth), 0);
  const nisab = Number(result.nisab.amount);
  const gap = Number(result.nisab_gap);
  const scale = Math.max(wealth, nisab) * 1.2;
  const share = (value: number) => `${(value / scale) * 100}%`;
  const amount = formatTaka(Math.abs(gap), locale);
  return (
    <div className={styles.bar} data-status={result.status}>
      <p>
        <span>{result.example ? copy.answer.exampleWealth : copy.answer.wealth} <b>{formatTaka(result.wealth, locale)}</b></span>
        <em>{gap === 0 ? copy.answer.atNisab : fill(gap > 0 ? copy.answer.above : copy.answer.below, { amount })}</em>
      </p>
      <div aria-hidden="true" className={styles.track}>
        <i style={{ width: share(Math.min(wealth, nisab)) }} />
        <i className={styles.over} style={{ left: share(nisab), width: share(Math.max(wealth - nisab, 0)) }} />
        <s style={{ left: share(nisab) }} />
        <u style={{ left: share(wealth) }} />
      </div>
    </div>
  );
}

type Copy = ReturnType<typeof getZakatLanguage>;
type ShownResult = ZakatResult & { example: boolean };

/** Always a heading, one big figure and a note, each with its space kept, so the fields below never move. */
function Answer({ copy, failed, locale, onRetry, onUseGold, readable, result }: {
  copy: Copy;
  failed: boolean;
  locale: AppLocale;
  onRetry: () => void;
  onUseGold?: () => void;
  readable: boolean;
  result?: ShownResult;
}) {
  const text = copy.answer;
  const state = !readable ? "fix" : failed ? "error" : !result ? "loading"
    : result.status === "price_needed" ? "price" : result.example ? "example" : result.status;
  const heading = {
    fix: text.fixInput,
    error: text.error,
    loading: text.updating,
    price: text.priceNeeded,
    example: fill(text.example, { amount: formatTaka(EXAMPLE_CASH, locale) }),
    due: text.due,
    not_due: text.notDue,
  }[state];
  const amount = state === "due" || state === "not_due" || state === "example" ? result?.zakat_amount : null;
  return (
    <div aria-live="polite" className={styles.verdict} data-status={state}>
      <h2>
        {state === "due" ? <CircleCheck aria-hidden="true" size={22} /> : null}
        {heading}
      </h2>
      {amount ? <Amount locale={locale} value={Number(amount)} /> : <strong className={styles.amount}>—</strong>}
      <p>
        {state === "error" ? <button className={styles.link} onClick={onRetry} type="button">{text.retry}</button>
          : state === "example" ? text.exampleNote
            : state === "due" && onUseGold ? (
              <>{copy.basis.goldOnly} <button className={styles.link} onClick={onUseGold} type="button">{copy.basis.switchToGold}</button></>
            ) : state === "due" ? text.dueWhy : state === "not_due" ? text.notDueWhy : null}
      </p>
    </div>
  );
}

function Amount({ locale, value }: { locale: AppLocale; value: number }) {
  const shown = useCountUp(value);
  return (
    <strong className={styles.amount}>
      <span aria-hidden="true">{formatTaka(shown, locale)}</span>
      <span className={savings.srOnly}>{formatTaka(value, locale)}</span>
    </strong>
  );
}

/** Gold by weight, as on the shop memo, or by value. Today's rate shows either way. */
function GoldField({ amount, copy, entry, invalidWeight, locale, noPrice, onChange, onValue, onValueMode, rate, value }: {
  amount: number | null;
  copy: Copy;
  entry: GoldEntry;
  invalidWeight: boolean;
  locale: AppLocale;
  noPrice: boolean;
  onChange: (next: Partial<GoldEntry>) => void;
  onValue: (value: string) => void;
  onValueMode: () => void;
  rate?: ZakatResult["gold"];
  value: string;
}) {
  const text = copy.form;
  const byWeight = entry.by === "weight";
  const error = byWeight ? (invalidWeight ? text.invalidWeight : null) : amount === null ? text.invalid : null;
  return (
    <div className={styles.field}>
      <div className={styles.goldHead}>
        <span id="zakat-gold">{byWeight ? text.goldByWeight : text.gold}</span>
        <div aria-label={text.entry} className={styles.units} role="group">
          <button aria-pressed={byWeight} disabled={noPrice} onClick={() => onChange({ by: "weight" })} type="button">{text.byWeight}</button>
          <button aria-pressed={!byWeight} onClick={onValueMode} type="button">{text.byValue}</button>
        </div>
      </div>
      {byWeight ? (
        <div aria-labelledby="zakat-gold" className={styles.weights} role="group">
          {(["bhori", "ana"] as const).map((unit) => (
            <label className={styles.box} key={unit}>
              <NumberInput invalid={invalidWeight} label={text[unit]} locale={locale} onChange={(next) => onChange({ [unit]: next })} placeholder="0" plain value={entry[unit]} />
              <span aria-hidden="true">{text[unit]}</span>
            </label>
          ))}
        </div>
      ) : (
        <label className={styles.box}>
          <NumberInput invalid={amount === null} label={text.gold} locale={locale} onChange={onValue} value={value} />
        </label>
      )}
      <div className={styles.goldNotes}>
        {error ? <span className={styles.error} role="alert">{error}</span> : byWeight ? (
          <>
            <select aria-label={text.purity} onChange={(event) => onChange({ purity: event.target.value as GoldPurity })} value={entry.purity}>
              {PURITIES.map((purity) => <option key={purity} value={purity}>{text.purities[purity]}</option>)}
            </select>
            {Number(rate?.value) ? <b>{formatTaka(rate?.value, locale)}</b> : null}
          </>
        ) : <span>{noPrice ? text.noGoldPrice : entry.note}</span>}
      </div>
      <div className={styles.goldNotes}>
        {rate?.source_url && !noPrice ? (
          <a href={rate.source_url} rel="noreferrer" target="_blank" title={`${rate.provider}, ${dateLabel(locale, rate.price_at)}`}>
            {fill(text.bajus, { price: formatTaka(rate.price_per_bhori, locale) })}
          </a>
        ) : null}
      </div>
    </div>
  );
}

function Nisab({ basis, children, copy, locale, onBasis }: {
  basis: ZakatBasis;
  children?: ReactNode;
  copy: Copy;
  locale: AppLocale;
  onBasis: (basis: ZakatBasis) => void;
}) {
  const text = copy.basis;
  return (
    <>
      <div aria-label={text.legend} className={styles.basis} role="radiogroup">
        <span>{text.legend}</span>
        {(["silver", "gold"] as const).map((option) => (
          <label key={option}>
            <input checked={basis === option} name="nisab-basis" onChange={() => onBasis(option)} type="radio" value={option} />
            {fill(text[option], { weight: formatLocalNumber(option === "silver" ? 52.5 : 7.5, locale) })}
          </label>
        ))}
      </div>
      {children}
    </>
  );
}

function AmountField({ children, error, label, locale, onChange, placeholder, value }: {
  children?: ReactNode;
  error?: string;
  label: string;
  locale: AppLocale;
  onChange: (value: string) => void;
  placeholder?: string;
  value: string;
}) {
  return (
    <div className={styles.field}>
      <label>
        <span className={styles.fieldName}>{label}</span>
        <span className={styles.box}>
          <NumberInput invalid={error !== undefined} locale={locale} onChange={onChange} placeholder={placeholder} value={value} />
        </span>
      </label>
      {/* The error takes the hint's place, so nothing below moves. */}
      <div className={styles.hint}>{error ? <span className={styles.error} role="alert">{error}</span> : children}</div>
    </div>
  );
}

/** Shows what was typed while editing, and the tidy form of it afterwards. `plain` leaves out the ৳. */
function NumberInput({ invalid, label, locale, onChange, placeholder = "৳", plain, value }: {
  invalid: boolean;
  label?: string;
  locale: AppLocale;
  onChange: (value: string) => void;
  placeholder?: string;
  plain?: boolean;
  value: string;
}) {
  const [editing, setEditing] = useState(false);
  const amount = parseSavingsNumber(value);
  return (
    <input
      aria-invalid={invalid ? true : undefined}
      aria-label={label}
      autoComplete="off"
      inputMode="decimal"
      onBlur={() => setEditing(false)}
      onChange={(event) => onChange(event.target.value)}
      onFocus={() => setEditing(true)}
      placeholder={localizeDigits(placeholder, locale)}
      type="text"
      value={editing || amount === null ? value : plain ? localizeDigits(value, locale) : formatTaka(amount, locale)}
    />
  );
}

/** The value once it has stopped changing for a moment. */
function useSettled<T>(value: T) {
  const key = JSON.stringify(value);
  const [settled, setSettled] = useState({ key, value });
  useEffect(() => {
    if (key === settled.key) return;
    const timer = setTimeout(() => setSettled({ key, value: JSON.parse(key) as T }), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [key, settled.key]);
  return settled.value;
}
