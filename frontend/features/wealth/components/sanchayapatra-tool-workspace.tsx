"use client";

import { ExternalLink, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { useAuth } from "@/features/auth/context/auth-context";
import { WEALTH_TOOL_CONFIG } from "@/features/wealth/catalog/wealth-catalog";
import {
  AmountSlider,
  fillSentence,
  MarkedSlider,
  MoneyInput,
  percentText,
  Segmented,
  useNumberField,
} from "@/features/wealth/components/savings/savings-inputs";
import { BarRow, GapBar, HeroHead, HeroPicture } from "@/features/wealth/components/savings/savings-heroes";
import {
  AnswerCard,
  BigAnswer,
  HeroImage,
  MoreSection,
  SaveBlock,
  SavingsPage,
  SettingsLine,
  SplitFigures,
  TipRow,
  type HeroArt,
} from "@/features/wealth/components/savings/savings-page";
import styles from "@/features/wealth/components/savings/savings.module.css";
import { useCertificateCalculation, useCertificateRates } from "@/features/wealth/hooks/use-certificate";
import {
  appendLocalScenarioTitle,
  readLocalMoneySnapshot,
  saveLocalMoneySnapshotDraft,
} from "@/features/wealth/lib/local-money-snapshot";
import { formatLocalNumber, formatTaka } from "@/features/wealth/lib/wealth-formatters";
import type {
  CalculateCertificateRequest,
  CertificateCalculation,
  CertificateKey,
  CertificateRates,
  CertificateResult,
  LimitProblem,
} from "@/features/wealth/types/sanchayapatra-types";
import {
  certificateAmountRange,
  certificateMetadata,
  readCertificateResult,
} from "@/features/wealth/view-models/sanchayapatra-view-model";
import { formatDay, formatShortDay, getWealthSavingsLanguage } from "@/features/wealth/wealth-savings-language";
import { saveWealthScenario } from "@/lib/api/wealth-api";
import type { AppLocale } from "@/lib/locale/app-locale";

const CARD_ART: Record<CertificateKey, HeroArt> = {
  "family-savings": "family",
  "pensioner-savings": "pensioner",
  "three-month-profit": "quarter",
  "five-year-bangladesh": "five-year",
};
const OFFICIAL_SITE = "https://nationalsavings.gov.bd";

export function SanchayapatraToolWorkspace({ initialRates, locale }: { initialRates: CertificateRates | null; locale: AppLocale }) {
  const rates = useCertificateRates(initialRates);
  const copy = getWealthSavingsLanguage(locale).sanchayapatra;

  if (!rates.data) {
    return (
      <SavingsPage locale={locale}>
        <div aria-busy={rates.isPending} className={styles.card} style={{ minHeight: 320 }}>
          {rates.isError ? (
            <div className={styles.words}>
              <h1>{copy.title[1]}</h1>
              <p className={styles.error} role="alert">{copy.loadFailed}</p>
              <button className={styles.primaryButton} onClick={() => void rates.refetch()} type="button">{copy.retry}</button>
            </div>
          ) : null}
        </div>
      </SavingsPage>
    );
  }
  if (rates.data.state === "missing" || rates.data.state === "outdated" || rates.data.certificates.length === 0) {
    return (
      <SavingsPage locale={locale}>
        <div className={styles.card}>
          <div className={styles.words}>
            <h1>{copy.missingTitle}</h1>
            <p className={styles.sentence}>{copy.missingBody}</p>
            <div className={styles.linkList}>
              <a className={styles.primaryButton} href={rates.data.source?.url ?? OFFICIAL_SITE} rel="noreferrer" target="_blank">{copy.officialSite}</a>
              <Link className={styles.quietButton} href="/wealth/tools/fdr">{copy.meanwhileFdr}</Link>
            </div>
          </div>
        </div>
      </SavingsPage>
    );
  }
  return <CertificateCalculator locale={locale} rates={rates.data} />;
}

function openingAnswer(rates: CertificateRates, example: CertificateResult): CertificateCalculation | null {
  if (!rates.revision_id || !rates.effective_from || !rates.effective_to) return null;
  return {
    ...example,
    revision_id: rates.revision_id,
    rate_state: rates.state === "current" ? "current" : "expired",
    effective_from: rates.effective_from,
    effective_to: rates.effective_to,
    purchase_date: rates.as_of,
  };
}

function CertificateCalculator({ locale, rates }: { locale: AppLocale; rates: CertificateRates }) {
  const language = getWealthSavingsLanguage(locale);
  const copy = language.sanchayapatra;
  const { isAuthenticated } = useAuth();
  const [picked, setPicked] = useState<CertificateKey>("family-savings");
  const amount = useNumberField(String(Number(rates.example_principal)), { min: 1 });
  const heldTotal = useNumberField("0");
  const heldSame = useNumberField("0");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [wantsJoint, setWantsJoint] = useState(false);
  const [keep, setKeep] = useState<number | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [account, setAccount] = useState("");

  const certificate = rates.certificates.find((item) => item.key === picked) ?? rates.certificates[0];
  const joint = wantsJoint && certificate.joint_limit !== null;
  const range = certificateAmountRange(certificate, joint);
  const request: CalculateCertificateRequest = {
    certificate_type: certificate.key,
    principal: amount.value,
    ...(purchaseDate ? { purchase_date: purchaseDate } : {}),
    ...(joint ? { joint } : {}),
    ...(heldTotal.value ? { held_total: heldTotal.value } : {}),
    ...(heldSame.value ? { held_same: heldSame.value } : {}),
  };
  // The opening amount comes with the rates, so the first view and each card answer at once.
  const example = Object.keys(request).length === 2 && amount.value === Number(rates.example_principal) ? certificate.example : null;
  const known = useMemo(() => (example ? openingAnswer(rates, example) : null), [example, rates]);
  const calculation = useCertificateCalculation(known ? null : request);
  // While a new answer loads, keep the last one for this certificate rather than an empty space.
  const [last, setLast] = useState<CertificateCalculation | null>(known);
  const fresh = known ?? (calculation.settled ? calculation.data ?? null : null);
  if (fresh && fresh !== last) setLast(fresh);
  const shown = fresh ?? (last?.certificate_type === certificate.key ? last : null);
  const saved = fresh;

  const money = (value: number | string) => formatTaka(value, locale);
  const date = (iso: string) => formatDay(iso, locale);
  const lakh = (value: string | number) => language.shortTaka(Number(value));
  const name = locale === "bn" ? certificate.name_bn : certificate.name_en;
  const buyers = locale === "bn" ? certificate.buyers_bn : certificate.buyers_en;
  const payout = certificate.payout_months ?? 0;
  // Above a purchase limit the answer is worked out on the limit; with no room left there is nothing to show.
  const overLimit = fresh?.limit_problem?.code === "above_limit" || fresh?.limit_problem?.code === "above_combined_limit";
  const noRoom = overLimit && !fresh?.limit_problem?.allowed;
  const view = shown && !noRoom ? readCertificateResult(shown, keep ?? shown.tenure_years) : null;
  const keptYears = view ? language.years(view.kept) : "";
  const invalid = amount.invalid || heldTotal.invalid || heldSame.invalid;
  const problem = invalid ? null : fresh?.limit_problem ?? null;
  const counted = overLimit && !noRoom;
  const error = invalid
    ? language.common.amountError
    : calculation.errorCode && !known
      ? calculation.errorCode === "SANCHAYAPATRA_RATE_UNKNOWN" ? copy.unknownDate : copy.calculationFailed
      : problem ? problemText(problem) : null;

  function problemText({ allowed, code }: LimitProblem) {
    if (code === "below_minimum" && allowed) return copy.belowMinimum(money(allowed).replace("৳", ""));
    if (!allowed) return copy.noRoom;
    if (code === "above_combined_limit" && heldTotal.value) return copy.aboveCombined(lakh(allowed));
    return heldSame.value ? copy.aboveLimit(lakh(allowed)) : copy.aboveLimitFresh(lakh(allowed), joint);
  }

  function choose(key: CertificateKey) {
    setPicked(key);
    setKeep(null);
    // "Of these, how much of this kind" was about the other certificate.
    heldSame.set("0");
  }

  function addToSnapshot() {
    if (!saved) return;
    const current = readLocalMoneySnapshot();
    saveLocalMoneySnapshotDraft({
      monthly_savings: current.monthly_savings,
      assets: [
        ...current.assets,
        {
          category: "SANCHAYAPATRA",
          label: copy.savedLabel(name),
          value: Number(saved.principal),
          metadata: { ...certificateMetadata(saved), ...(account.trim() ? { account_identifier: account.trim() } : {}) },
        },
      ],
      liabilities: current.liabilities,
    });
    appendLocalScenarioTitle(WEALTH_TOOL_CONFIG.sanchayapatra.title);
  }

  async function saveScenario() {
    if (isAuthenticated && saved) {
      await saveWealthScenario({
        scenario_type: "TOOL",
        slug: "sanchayapatra",
        title: WEALTH_TOOL_CONFIG.sanchayapatra.title,
        input_json: { ...request, purchase_date: saved.purchase_date },
        output_json: saved,
      });
    }
    appendLocalScenarioTitle(WEALTH_TOOL_CONFIG.sanchayapatra.title);
  }

  return (
    <SavingsPage locale={locale}>
      <fieldset className={styles.certificates}>
        <legend className={styles.srOnly}>{copy.choose}</legend>
        {rates.certificates.map((item) => (
          <label className={styles.certificate} key={item.key}>
            <input checked={item.key === certificate.key} name="certificate" onChange={() => choose(item.key)} type="radio" value={item.key} />
            <HeroImage art={CARD_ART[item.key]} className={styles.certificateArt} />
            <span className={styles.certificateText}>
              <b>{locale === "bn" ? item.name_bn : item.name_en}</b>
              <strong>{copy.pays[item.payout_months ?? 0]}</strong>
              <small>
                <span className={styles.audience}>{locale === "bn" ? item.audience_bn : item.audience_en} · </span>
                {copy.cardYears(language.years(item.tenure_years))} · {percentText(Number(item.card_rate), locale)}
              </small>
            </span>
          </label>
        ))}
      </fieldset>

      <AnswerCard
        art="sanchayapatra"
        error={null}
        picture={view ? (
          <HeroPicture>
            <HeroHead tone={view.gain < 0 ? "coral" : "green"}><p>{copy.totalProfit(keptYears)}</p><strong>{money(view.gain)}</strong></HeroHead>
            <BarRow label={copy.pictureStart} value={money(view.principal)}><GapBar muted of={Math.max(view.total, view.principal)} value={view.principal} /></BarRow>
            <BarRow label={copy.pictureTotal(view.paidOut)} value={money(view.total)}><GapBar of={Math.max(view.total, view.principal)} value={view.total} /></BarRow>
            {view.years.length > 1 ? (
              <MarkedSlider
                label={copy.slider}
                marks={view.years.map((row) => ({ label: formatLocalNumber(row.years, locale), value: row.years }))}
                max={view.years.length}
                min={1}
                now={copy.sliderNow(keptYears, view.full)}
                onChange={setKeep}
                value={view.kept}
                valueText={keptYears}
              />
            ) : null}
          </HeroPicture>
        ) : null}
        settings={(
          <SettingsLine
            action={copy.settingsAction}
            locale={locale}
            onToggle={setSettingsOpen}
            open={settingsOpen}
            summary={view && shown ? copy.settings(percentText(view.rate, locale), view.taxed, shown.rate_state) : ""}
          >
            <label className={styles.settingField}>
              <span>{copy.purchaseDate}<small>{copy.purchaseDateHint}</small></span>
              <span className={styles.pill}>
                <input
                  className={styles.dateField}
                  max={rates.as_of}
                  min={rates.earliest_purchase_date ?? undefined}
                  onChange={(event) => setPurchaseDate(event.target.value)}
                  type="date"
                  value={purchaseDate}
                />
              </span>
            </label>
            <div className={styles.settingField}>
              <span>{copy.heldTotal}</span>
              <MoneyInput invalid={heldTotal.invalid} label={copy.heldTotal} locale={locale} onChange={heldTotal.set} value={heldTotal.raw} />
            </div>
            <div className={styles.settingField}>
              <span>{copy.heldSame(name)}</span>
              <MoneyInput invalid={heldSame.invalid} label={copy.heldSame(name)} locale={locale} onChange={heldSame.set} value={heldSame.raw} />
            </div>
            {certificate.joint_limit !== null ? (
              <div className={styles.settingField}>
                <span>{copy.ownership}</span>
                <Segmented
                  label={copy.ownership}
                  onChange={(value) => setWantsJoint(value === "joint")}
                  options={[{ label: copy.single, value: "single" }, { label: copy.joint, value: "joint" }]}
                  small
                  value={joint ? "joint" : "single"}
                />
              </div>
            ) : null}
          </SettingsLine>
        )}
        stale={(error !== null && !counted) || fresh === null}
      >
        <h1>{copy.title[payout]}</h1>
        {rates.state === "expired" && rates.effective_to && !purchaseDate ? (
          <p className={styles.late}><b>{copy.lateTitle}</b>{copy.lateBody(date(rates.effective_to))}</p>
        ) : null}
        <p className={styles.sentence}>
          {fillSentence(copy.sentence, {
            amount: <MoneyInput invalid={amount.invalid || problem !== null} label={copy.amountLabel} locale={locale} onChange={amount.set} value={amount.raw} />,
            name: <b>{copy.inName(name)}</b>,
          })}
        </p>
        <AmountSlider
          field={amount}
          label={copy.amountLabel}
          locale={locale}
          range={range}
          // Only the two ends carry the word; the line break shows on narrow screens, where CSS keeps it.
          short={(value) => (value === range.min || value === range.max ? language.shortTaka(value).replace(" ", "\n") : formatLocalNumber(value / 100_000, locale))}
        />
        {error ? (
          <div>
            <p className={styles.error} role="alert">{error}{counted && fresh ? ` ${copy.countedOn(money(fresh.principal))}` : null}</p>
            {problem?.allowed ? (
              <button className={styles.textLink} onClick={() => amount.set(String(Number(problem.allowed)))} type="button">{copy.useAmount(money(problem.allowed))}</button>
            ) : calculation.errorCode === "SANCHAYAPATRA_RATE_UNKNOWN" ? (
              <button className={styles.textLink} onClick={() => setPurchaseDate("")} type="button">{copy.clearDate}</button>
            ) : calculation.errorCode && !known ? (
              <button className={styles.textLink} onClick={() => void calculation.refetch()} type="button">{copy.retry}</button>
            ) : null}
          </div>
        ) : null}
        {view && shown ? (
          <>
            <BigAnswer
              label={view.payout !== null
                ? copy.answer(copy.when[payout], view.taxed, shown.is_minimum)
                : view.full ? copy.answerEnd(keptYears, view.taxed, shown.is_minimum) : copy.answerEarly(keptYears)}
              locale={locale}
              value={view.payout ?? view.now.returned}
            />
            <SplitFigures
              items={[
                view.paidOut
                  ? { label: view.full ? copy.backAtEnd : copy.backEarly, value: view.now.returned }
                  : { label: copy.ownMoney, value: view.principal },
                view.paidOut && !view.full
                  ? { label: copy.receivedBy(keptYears), value: view.now.received }
                  : { label: copy.maturity, value: formatShortDay(shown.maturity_date, locale) },
              ]}
              locale={locale}
            />
          </>
        ) : null}
      </AnswerCard>

      <TipRow
        icon={<Users size={18} strokeWidth={1.8} />}
        tip={<><strong>{copy.whoCanBuy}</strong> {buyers} {copy.limit(lakh(certificate.single_limit), certificate.joint_limit ? lakh(certificate.joint_limit) : null)}</>}
      />

      {rates.effective_to && rates.source ? (
        <p className={styles.source}>
          <ShieldCheck aria-hidden="true" size={16} />
          <span>
            {locale === "bn"
              ? <>{copy.valid} <b>{date(rates.effective_to)}</b> পর্যন্ত।</>
              : <>{copy.valid} <b>{date(rates.effective_to)}</b>.</>}
            {rates.first_slab_limit ? ` ${(shown?.is_minimum ? copy.stepNote : copy.cardRate)(lakh(rates.first_slab_limit))}` : null}
            {rates.source.checked_on ? ` ${copy.checked(date(rates.source.checked_on))}` : null}
          </span>
          <a href={rates.source.url} rel="noreferrer" target="_blank">{copy.notice} <ExternalLink aria-hidden="true" size={13} style={{ display: "inline", marginTop: 0 }} /></a>
        </p>
      ) : null}

      <MoreSection>
        {view && shown ? (
          <>
            <section>
              <h2>{copy.earlyTitle}</h2>
              <p>{copy.earlyBody}</p>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">{copy.earlyYears}</th>
                    {view.paidOut ? <th scope="col">{copy.earlyReceived}</th> : null}
                    <th scope="col">{copy.earlyReturned}</th>
                  </tr>
                </thead>
                <tbody>
                  {view.years.map((row) => (
                    <tr key={row.years}>
                      <th scope="row">{language.years(row.years)}</th>
                      {view.paidOut ? <td>{money(row.received)}</td> : null}
                      <td>{money(row.returned)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
            <section>
              <h2>{copy.breakdownTitle}</h2>
              <table className={styles.table}>
                <tbody>
                  <tr><th scope="row">{copy.grossProfit}</th><td>{money(view.grossProfit)}</td></tr>
                  <tr><th scope="row">{copy.tax(percentText(view.taxRate, locale))}</th><td>{money(-view.tax)}</td></tr>
                  <tr><th scope="row">{copy.netProfit}</th><td>{money(view.netProfit)}</td></tr>
                  <tr><th scope="row">{copy.maturity}</th><td>{date(shown.maturity_date)}</td></tr>
                </tbody>
              </table>
            </section>
          </>
        ) : null}
        {saved && (!error || counted) ? <SaveBlock account={{ onChange: setAccount, value: account }} locale={locale} onSave={addToSnapshot} onSaveScenario={saveScenario} /> : null}
      </MoreSection>
    </SavingsPage>
  );
}
