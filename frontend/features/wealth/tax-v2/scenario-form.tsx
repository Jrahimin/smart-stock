import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import type { AppLocale } from "@/lib/locale/app-locale";
import type { TaxBreakdown, TaxRequest, TaxResult } from "./contracts";
import { EligibleInvestments } from "./eligible-investments";
import { hasMoney, investmentEntry, normalizeMoneyInput, validMoney } from "./facts";
import { bdt, Button, Input, Select, translator } from "./fields";
import { InfoDialog } from "./info-dialog";
import { checkableTypes, InvestmentCheck } from "./investment-check";
import { categoryOptions, InvestmentFields, newId, type FormProps } from "./planner-form";
import { rebateComplete, subtractMoney, sumMoney, usableBase } from "./planner-template";
import { SavingsJars } from "./savings-jars";
import css from "./planner.module.css";
import fieldCss from "./tax.module.css";

function ExtraAmount({ value, locale, disabled, invalid, onChange }: { value: string; locale: AppLocale; disabled: boolean; invalid: boolean; onChange: (value: string) => void }) {
  const id = useId(), t = translator(locale);
  const formatted = (v: string) => validMoney(v) ? bdt(v, locale).replace("৳", "") : v;
  const [editing, setEditing] = useState(false), [draft, setDraft] = useState(() => formatted(value));
  useEffect(() => {
    // Keep typing and pasting intact; follow changes that come from the slider, a share or Reset.
    if (!editing || (normalizeMoneyInput(draft) || "0") !== value) setDraft(formatted(value));
  }, [value, locale, editing]);
  return <><label htmlFor={id}>{t("Extra Investment", "আরও Investment")}</label>
    <span className={css.amount} data-path="scenario.amount"><span aria-hidden="true">৳</span><input id={id} type="text" inputMode="decimal" autoComplete="off" maxLength={40} disabled={disabled} aria-invalid={invalid || undefined} value={editing ? draft : formatted(value)}
      onFocus={() => { setDraft(value === "0" ? "" : formatted(value)); setEditing(true); }} onChange={(event) => { setDraft(event.target.value); onChange(normalizeMoneyInput(event.target.value) || "0"); }} onBlur={() => setEditing(false)} /></span></>;
}

/** Every Tax amount comes from the response. Only the slider's own position is worked out here. */
export function ScenarioForm({ facts, change, selected, locale, asOf, calculate, disabled, base, shown, result, request, pending = false, invalid = false }: FormProps & {
  asOf: string; calculate: () => void; disabled: boolean; base?: TaxBreakdown; shown?: TaxBreakdown; result?: TaxResult; request?: TaxRequest | null; pending?: boolean; invalid?: boolean;
}) {
  const t = translator(locale), scenario = facts.scenario;
  const { income_period_start: start, income_period_end: end } = selected.identity;
  const date = asOf < start ? start : asOf > end ? end : asOf;
  const categories = categoryOptions(selected, locale, undefined, true), types = checkableTypes(selected);
  const canCheckCategory = facts.investmentMode === "itemized" || (facts.investmentMode === "aggregate" ? !hasMoney(facts.aggregate) : !Object.values(facts.categoryAmounts ?? {}).some(hasMoney));
  const conditional = () => ({ mode: "confirmed_eligible_total", amount: "0", contributed_on: date, confirmed_for_year: true } as const);
  const [checking, setChecking] = useState<string>();
  const [position, setPosition] = useState<number>(), gliding = useRef(0);
  useEffect(() => () => cancelAnimationFrame(gliding.current), []);

  const display = (value?: string | null) => value == null ? "—" : bdt(value, locale);
  const available = usableBase(base), complete = rebateComplete(base), annual = available ? base!.annual_liability! : null;
  const limit = !available ? null : complete ? "0" : base!.rebate.additional_eligible_investment_for_lowest_usable_liability;
  const maximumSaving = available ? base!.rebate.potential_additional_tax_saving : null;
  const lowestTax = annual !== null && maximumSaving != null ? subtractMoney(annual, maximumSaving) : null;
  const savedSoFar = available ? base!.rebate.effective_tax_reduction : null;
  const need = Number(limit ?? 0), ready = !disabled && available && need > 0;
  const amount = scenario?.mode === "itemized" ? scenario.entry.amount || "0" : scenario?.amount ?? "0";
  const wanted = validMoney(amount) ? Number(amount) : 0, itemized = scenario?.mode === "itemized";
  // A comparison of nothing extra still reads as today.
  const planning = !!scenario && (itemized || !validMoney(amount) || hasMoney(amount));
  const ratio = need > 0 ? Math.min(1, wanted / need) : 0, slider = Math.min(need || 1, position ?? wanted);

  // The last answer stays, dimmed, while the next one is on its way.
  const returned = scenario && !invalid && usableBase(result?.scenario?.breakdown) ? result!.scenario! : undefined;
  const stale = !!scenario && pending && !invalid;
  const tax = returned ? returned.breakdown.annual_liability : !scenario || stale ? annual : null;
  const saving = returned ? returned.annual_saving : available && (!scenario || stale) ? "0" : null;
  const already = complete && savedSoFar != null && hasMoney(savedSoFar);
  // Money already invested has earned part of the saving; the jar then counts only what is left to earn.
  const earned = !already && savedSoFar != null && hasMoney(savedSoFar) ? savedSoFar : null;
  const share = saving != null && Number(maximumSaving) > 0 ? Math.min(1, Number(saving) / Number(maximumSaving)) : 0;
  const lowest = ready && annual && lowestTax ? Number(lowestTax) / Number(annual) : null;
  const follow = stale && !itemized && lowest !== null;
  const savedLevel = already ? 1 : follow ? ratio : share;
  const taxLevel = !annual || !hasMoney(annual) ? 0 : follow ? 1 - (1 - lowest) * ratio : tax != null ? Number(tax) / Number(annual) : 1;
  const percent = new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-IN", { maximumFractionDigits: 0 });

  const setAmount = (next: string) => change({ scenario: { ...(scenario?.mode === "confirmed_eligible_total" ? scenario : conditional()), amount: next }, scenarioConfirmed: true });
  const reset = () => { glide(0); change({ scenario: null, scenarioConfirmed: false }); };
  const step = need > 5000 ? 500 : 1;
  const quarter = (part: number) => part === 4 ? limit ?? "0" : String(Math.min(need, Math.round(need * part / 4 / step) * step));
  function glide(to: number) {
    cancelAnimationFrame(gliding.current);
    const from = slider, began = performance.now();
    if (document.hidden || typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setPosition(undefined); return; }
    const move = (now: number) => {
      const part = Math.min(1, Math.max(0, (now - began) / 480));
      setPosition(part === 1 ? undefined : from + (to - from) * (1 - (1 - part) ** 3));
      if (part < 1) gliding.current = requestAnimationFrame(move);
    };
    setPosition(from);
    gliding.current = requestAnimationFrame(move);
  }
  function drag(raw: number) {
    cancelAnimationFrame(gliding.current);
    setPosition(undefined);
    const near = Math.round(raw / need * 4);
    setAmount(Math.abs(raw - Number(quarter(near))) < need * .013 ? quarter(near) : String(Math.min(need, Math.round(raw / step) * step)));
  }
  function nudge(event: KeyboardEvent<HTMLInputElement>) {
    const direction = ["ArrowRight", "ArrowUp"].includes(event.key) ? 1 : ["ArrowLeft", "ArrowDown"].includes(event.key) ? -1 : 0;
    if (!direction || !ready) return;
    event.preventDefault();
    const by = need > 5000 ? 500 : 50, next = Math.max(0, Math.round(wanted) + direction * by * (event.shiftKey ? 5 : 1));
    setAmount(next >= need ? limit! : String(next));
  }
  const noIncome = !!annual && !hasMoney(annual) && !base!.income.some((row) => hasMoney(row.entered_amount));
  const left = validMoney(amount) && limit !== null ? subtractMoney(limit, amount) : "0";
  const message = !available ? t("Check the facts above to compare.", "তুলনা করতে উপরের তথ্য যাচাই করুন।")
    : noIncome ? t("Enter your income first", "আগে আয় লিখুন")
    : !hasMoney(annual!) ? t("No Tax, so nothing to save", "কোনো Tax নেই, সাশ্রয়েরও দরকার নেই")
    : complete ? already ? t("You already get the full saving", "পুরো সাশ্রয় পাচ্ছেন") : t("Tax is already at the minimum", "Tax এখন সর্বনিম্ন")
    : scenario && (invalid || !stale && !returned) ? t("Check the amount, date or type to see this.", "ফল দেখতে অঙ্ক, তারিখ বা ধরন যাচাই করুন।")
    : limit === null ? t("The saving limit is not available for these facts.", "এই তথ্যে সাশ্রয়ের সীমা পাওয়া যাচ্ছে না।")
    : itemized ? <>{t("Counted: ", "ধরা হলো: ")}<b>{display(returned?.eligible_increment)}</b></>
    : left.startsWith("-") ? locale === "bn" ? <>বাড়তি <b>{display(left.slice(1))}</b>-তে Tax আর কমবে না</> : <>The last <b>{display(left.slice(1))}</b> won’t lower Tax further</>
    : !hasMoney(left) ? <><b>{t("Jar full!", "জার ভরে গেছে!")}</b> {t("You get the full saving", "পুরো সাশ্রয় পাবেন")}</>
    : hasMoney(amount) ? locale === "bn" ? <>জার ভরতে আরও <b>{display(left)}</b></> : <><b>{display(left)}</b> more fills the jar</>
    : t("Drag the slider to fill the green jar", "স্লাইডার টানুন, সবুজ জার ভরুন");

  const section = { className: css.panel + " " + css.pad + " " + css.sim, "data-guide": "tax-planner-rebate", "data-path": "scenario", id: "tax-planner-play-explore", tabIndex: -1 };
  const guideLink = <EligibleInvestments rules={selected.rules} policies={selected.investment_policies} locale={locale} />;

  // With no Tax there is nothing for the jars to show. Follows the estimate on screen, so it does not flicker while that updates.
  if (usableBase(shown) && shown && !hasMoney(shown.annual_liability!) && shown.income.some((row) => hasMoney(row.entered_amount))) return <section {...section}>
    <h2>{t("What if I invest more?", "আরও Invest করলে কী হবে?")}</h2>
    <p className={css.noTax}><b>{t("No Tax, so nothing to save", "কোনো Tax নেই, সাশ্রয়েরও দরকার নেই")}</b>
      {shown.minimum_tax_triggered === false && <span>{locale === "bn"
        ? <>আপনার করযোগ্য আয় {display(sumMoney([shown.ordinary_income, shown.special_rate_income]))}, যা করমুক্ত সীমা {display(shown.allowance)}-এর মধ্যে।</>
        : <>Your taxable income of {display(sumMoney([shown.ordinary_income, shown.special_rate_income]))} is within your tax-free limit of {display(shown.allowance)}.</>}</span>}</p>
    <div className="tax-guide-slot" data-tax-tour-example />
    <div className={css.where}><div>{guideLink}</div></div>
  </section>;

  return <section {...section}>
    <div className={css.between}><h2>{t("What if I invest more?", "আরও Invest করলে কী হবে?")}</h2><button type="button" className={css.quiet} disabled={disabled || !scenario} onClick={reset}><span aria-hidden="true">↺ </span>{t("Reset", "রিসেট")}</button></div>
    <div className={css.scene} role="status" aria-label={t("Investment comparison", "Investment-এর তুলনা")} aria-busy={stale}>
      <div className={css.reading}><span>{planning ? t("Tax after investing", "Invest করলে Tax") : t("Annual Tax", "বার্ষিক Tax")}</span><strong data-stale={stale || undefined}>{noIncome ? "—" : display(tax)}</strong>
        <small className={ready && !planning ? css.dashed : undefined}>{!available || noIncome ? "" : planning ? t("was ", "আগে ") + display(annual) : ready && lowestTax ? t("can drop to ", "কমে হতে পারে ") + display(lowestTax) : ""}</small></div>
      <SavingsJars tax={taxLevel} saved={savedLevel} lowest={lowest} savedLabel={percent.format(Math.floor(savedLevel * 100 + 1e-6)) + "%"} />
      <div className={css.reading}><span>{already ? t("Already saved", "আপনার বেঁচেছে") : earned ? t("Extra you keep", "আরও বাঁচবে") : t("You keep", "আপনার বাঁচবে")}</span><strong className={css.good} data-stale={stale || undefined}>{noIncome ? "—" : display(already ? savedSoFar : saving)}</strong>
        <small>{already ? t("full saving", "পুরো সাশ্রয়") : ready && maximumSaving ? t(`of ${display(maximumSaving)} possible`, `${display(maximumSaving)} পর্যন্ত সম্ভব`) : ""}</small>
        {earned && <small className={css.earned}>{t("Saved so far ", "এখন পর্যন্ত বেঁচেছে ")}<b>{display(earned)}</b></small>}</div>
    </div>
    {scenario?.mode !== "itemized" ? <>
      <div className={css.controls}><ExtraAmount value={amount} locale={locale} disabled={!ready && !scenario} invalid={invalid || !validMoney(amount)} onChange={(next) => { cancelAnimationFrame(gliding.current); setPosition(undefined); setAmount(next); }} />
        <p className={css.message} role="status">{message}</p>
        <div className={css.segments} role="group" aria-label={t("Share of the full saving", "পুরো সাশ্রয়ের কতটা")}>{[1, 2, 3, 4].map((part) => <button type="button" key={part} disabled={!ready} aria-pressed={ready && !!scenario && validMoney(amount) && Math.abs(wanted - Number(quarter(part))) < .005} onClick={() => { glide(Number(quarter(part))); setAmount(quarter(part)); }}>{part === 4 ? t("Full", "পুরোটা") : percent.format(part * 25) + "%"}</button>)}</div></div>
      <div data-tax-tour-slider><div data-tax-tour-rail className={css.rail} style={{ "--position": (need ? slider / need * 100 : 0) + "%" } as CSSProperties}><div />{[25, 50, 75].map((at) => <i key={at} style={{ left: at + "%" }} />)}
        <input type="range" min={0} max={need || 1} step="any" value={slider} disabled={!ready} aria-label={t("Extra Investment slider", "আরও Investment স্লাইডার")} aria-valuetext={display(validMoney(amount) ? amount : null)} onKeyDown={nudge} onChange={(event) => drag(Number(event.target.value))} />
        {ready && <output aria-hidden="true">{display(validMoney(amount) ? amount : null)}</output>}</div>
        <div className={css.ends} aria-hidden="true"><span>{display("0")}</span><span>{ready ? t("Full saving at ", "পুরো সাশ্রয় ") + display(limit) : ""}</span></div></div>
    </> : <div className={css.controls}><label>{t("Type check: ", "ধরন যাচাই: ")}{display(amount)}</label><p className={css.message} role="status">{message}</p></div>}
    <div className="tax-guide-slot" data-tax-tour-example />
    <div className={css.where}>{request && types.length > 0 && <><span>{t("How much of it counts?", "কোনটায় কতটা ধরা হয়?")}</span>
      {types.map((type) => <button type="button" key={type.category} className={css.chip} onClick={() => setChecking(type.category)}><img src={type.picture} alt="" />{t(...type.name)}</button>)}</>}
      <div>{guideLink}
        <InfoDialog title={t("Date and type checks", "তারিখ ও ধরনের শর্ত")} icon="◈" link>
          <p className={fieldCss.dialogIntro}>{t("The slider assumes your extra Investment counts in full. Try another date or check one type here.", "স্লাইডারে ধরা হয় আপনার বাড়তি Investment পুরোটাই যোগ্য। অন্য তারিখ বা একটি ধরন এখানে যাচাই করুন।")}</p>
          {!scenario && <Button onClick={() => change({ scenario: conditional(), scenarioConfirmed: true })}>{t("Customize comparison", "তুলনা সাজান")}</Button>}
          {scenario && <>
            <Select label={t("Scenario basis", "তুলনার ভিত্তি")} value={scenario.mode} options={[["confirmed_eligible_total", t("Eligible extra amount", "যোগ্য অতিরিক্ত অঙ্ক")], ...(categories.length && canCheckCategory ? [["itemized", t("Check an investment category", "Investment-এর ধরন যাচাই করুন")] as const] : scenario.mode === "itemized" ? [["itemized", t("One investment category", "একটি Investment-এর ধরন")] as const] : [])]} onChange={(mode) => change({ scenario: mode === "itemized" && categories.length ? { mode, entry: investmentEntry(categories[0][0], newId("scenario"), "", date) } : conditional(), scenarioConfirmed: true })} />
            {scenario.mode === "confirmed_eligible_total" ? <div className={fieldCss.fields}><Input money moneyLocale={locale} label={t("Hypothetical eligible amount", "সম্ভাব্য যোগ্য জমা")} path="scenario.amount" value={scenario.amount} onChange={(next) => change({ scenario: { ...scenario, amount: next }, scenarioConfirmed: true })} /><Input type="date" label={t("Hypothetical contribution date", "সম্ভাব্য জমার তারিখ")} path="scenario.contributed_on" min={start} max={end} value={scenario.contributed_on} onChange={(contributed_on) => change({ scenario: { ...scenario, contributed_on }, scenarioConfirmed: true })} /></div>
              : <InvestmentFields entry={scenario.entry} scenario path="scenario.entry" selected={selected} locale={locale} update={(entry) => change({ scenario: { mode: "itemized", entry } })} />}
            <p role="status">Tax: {display(annual)} → {display(stale ? null : tax)} · {t("You keep", "আপনার বাঁচবে")}: {display(stale ? null : saving)}</p>
            <div><Button primary disabled={disabled} onClick={calculate}>{t("Calculate comparison", "তুলনা হিসাব করুন")}</Button></div>
          </>}
        </InfoDialog></div></div>
    {request && checking && <InfoDialog title={t("How much counts?", "কতটা ধরা হবে?")} open onOpenChange={(open) => { if (!open) setChecking(undefined); }} hideTrigger narrow>
      <InvestmentCheck selected={selected} locale={locale} request={request} date={date} category={checking} amount={hasMoney(validMoney(amount) ? amount : "") ? amount : limit && hasMoney(limit) ? limit : ""}
        used={(category) => facts.investmentMode === "categories" ? facts.categoryAmounts?.[category] ?? "" : ""} invested={hasMoney(base?.eligible_investment ?? "")} onCategory={setChecking}
        onUse={(counted) => { setChecking(undefined); glide(Math.min(need, Number(counted))); setAmount(counted); }} />
    </InfoDialog>}
  </section>;
}
