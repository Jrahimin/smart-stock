"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { AdminPageHeader } from "@/features/admin/components/admin-page-header";
import { useAuth } from "@/features/auth/context/auth-context";
import { formatLocalNumber, formatTaka } from "@/features/wealth/lib/wealth-formatters";
import { Button, Check, dateLabel, Input, Select } from "@/features/wealth/tax-v2/fields";
import css from "@/features/wealth/tax-v2/tax.module.css";
import "@/features/wealth/tax-v2/admin-workspace.css";
import type {
  CertificateResult,
  CertificateRules,
  RateIssue,
  RatePack,
  RatePreview,
  RateRevision,
  RateRevisionSummary,
} from "@/features/wealth/types/sanchayapatra-types";
import { BackendApiError } from "@/lib/api/backend-api-client";
import {
  createRateDraft,
  discardRateDraft,
  getRateRevision,
  getRateRevisions,
  previewRateDraft,
  publishRateDraft,
  saveRateDraft,
} from "@/lib/api/sanchayapatra-api";

import styles from "./sanchayapatra-admin.module.css";

const TABS = ["Rates", "Limits & buyers", "Tax", "Source", "Review & publish", "History"] as const;
type Tab = (typeof TABS)[number];
const TAB_FOR: Record<RateIssue["section"], Tab> = { rates: "Rates", limits: "Limits & buyers", tax: "Tax", source: "Source" };
const STATUS: Record<RateRevisionSummary["status"], string> = { draft: "Draft", published: "Published", superseded: "Replaced", discarded: "Discarded" };
const REMIND_DAYS = 14;

const day = (value: string) => dateLabel(value, "en");
const period = (row: { effective_from: string; effective_to: string }) => `${day(row.effective_from)} to ${day(row.effective_to)}`;
const lakh = (value: string) => `${formatLocalNumber(Number(value) / 100_000, "en")} lakh`;
const message = (error: unknown) => (error instanceof BackendApiError ? error.message : "The request could not be completed. Try again.");

export function slabLabel(limits: string[], index: number) {
  if (!limits.length) return "Any amount";
  if (index === 0) return `Up to ${lakh(limits[0])}`;
  return index < limits.length ? `${lakh(limits[index - 1])} to ${lakh(limits[index])}` : `Above ${lakh(limits[index - 1])}`;
}

/** Keeps one row of rates for each amount step and one box for each year. Extra ones are dropped, missing ones start empty. */
export function fitRates(rules: RatePack): RatePack {
  return {
    ...rules,
    certificates: rules.certificates.map((item) => ({
      ...item,
      rates: Array.from({ length: rules.slab_limits.length + 1 }, (_, slab) => (
        Array.from({ length: item.tenure_years }, (_, year) => item.rates[slab]?.[year] ?? null)
      )),
    })),
  };
}

function resultText(result: CertificateResult | null) {
  if (!result) return "—";
  return result.payout === null
    ? `${formatTaka(result.returned, "en")} at the end`
    : `${formatTaka(result.payout, "en")} ${result.payout_months === 1 ? "a month" : result.payout_months === 3 ? "every 3 months" : "a year"}`;
}

export function SanchayapatraAdmin() {
  const { user } = useAuth();
  return user ? <Workspace canWrite={user.role === "SUPER_ADMIN"} key={user.id} /> : null;
}

function Workspace({ canWrite }: { canWrite: boolean }) {
  const queryClient = useQueryClient();
  const key = ["admin", "sanchayapatra"];
  const overview = useQuery({ queryKey: [...key, "revisions"], queryFn: getRateRevisions, retry: false });
  const rows = overview.data?.revisions ?? [];
  const draft = rows.find((row) => row.status === "draft");
  const [chosen, setChosen] = useState<string>();
  const id = chosen ?? draft?.id ?? overview.data?.active_revision_id ?? rows[0]?.id;
  const detail = useQuery({ queryKey: [...key, "revision", id], queryFn: () => getRateRevision(id!), enabled: Boolean(id), retry: false });
  const revision = detail.data;

  const [edits, setEdits] = useState<RatePack | null>(null);
  const [tab, setTab] = useState<Tab>("Rates");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const rules = edits ?? revision?.rules ?? null;
  const editable = canWrite && revision?.status === "draft";
  const dirty = edits !== null;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function run(action: () => Promise<RateRevision>, done: string, nextTab?: Tab) {
    setBusy(true); setError(""); setNotice("");
    try {
      const saved = await action();
      queryClient.setQueryData([...key, "revision", saved.id], saved);
      setChosen(saved.id);
      setEdits(null);
      if (nextTab) setTab(nextTab);
      setNotice(done);
    } catch (reason) {
      setError(message(reason));
    } finally {
      await queryClient.invalidateQueries({ queryKey: [...key, "revisions"] });
      setBusy(false);
    }
  }

  const change = (patch: Partial<RatePack>) => rules && setEdits(fitRates({ ...rules, ...patch }));
  const changeCertificate = (certificate: CertificateRules, patch: Partial<CertificateRules>) => rules && change({
    certificates: rules.certificates.map((item) => (item.key === certificate.key ? { ...item, ...patch } : item)),
  });

  const daysLeft = overview.data?.days_left ?? null;
  const active = rows.find((row) => row.id === overview.data?.active_revision_id);

  return (
    <div className={`admin-workspace workspace-page-stack tax-admin-workspace ${css.page} ${styles.page}`}>
      <AdminPageHeader description="Rates, limits and tax for the Sanchayapatra page." title="Sanchayapatra rates" />

      {overview.isError ? <p className={css.notice} role="alert">{message(overview.error)}</p> : null}
      {overview.data?.state === "missing" ? (
        <p className={css.notice}><b>Visitors see no result yet.</b> Publish checked rates to turn the page on.</p>
      ) : daysLeft !== null && daysLeft <= REMIND_DAYS ? (
        <p className={css.notice} role="alert">
          <b>{daysLeft < 0 ? `The published rates ended ${-daysLeft} days ago.` : daysLeft === 0 ? "The published rates end today." : `The published rates end in ${daysLeft} ${daysLeft === 1 ? "day" : "days"}.`}</b>
          {" "}Check National Savings for a new notice, then add the next period.
        </p>
      ) : null}

      <section aria-label="Choose a revision" className={`${css.panel} ${css.stack}`}>
        <p className={css.muted}>{active ? <>Visitors see revision {active.revision_number}, {period(active)}.</> : "Nothing is published for today."}</p>
        <div className={styles.controls}>
          {rows.length ? (
            <Select
              disabled={dirty || busy}
              label="Revision"
              onChange={(value) => { setChosen(value); setError(""); setNotice(""); }}
              options={rows.map((row) => [row.id, `${row.revision_number} · ${STATUS[row.status]} · ${period(row)}`] as const)}
              value={id ?? ""}
            />
          ) : null}
          {editable ? (
            <>
              <Button disabled={!dirty || busy} onClick={() => void run(() => saveRateDraft(revision.id, { edit_version: revision.edit_version, rules: rules! }), "Draft saved. Visitors still see the published rates.")} primary>Save draft</Button>
              {dirty ? <Button disabled={busy} onClick={() => { setEdits(null); setError(""); }}>Undo changes</Button> : null}
            </>
          ) : null}
          {canWrite && !draft && overview.isSuccess ? (
            <>
              <Button disabled={busy} onClick={() => void run(() => createRateDraft({ mode: "next" }), rows.length ? "Draft ready. Enter the new rates and their notice." : "Draft ready. Check every value against the notice.", "Rates")} primary>
                {rows.some((row) => row.status === "published") ? "Add the next period" : "Start the first draft"}
              </Button>
              {revision?.status === "published" ? (
                <Button disabled={busy} onClick={() => void run(() => createRateDraft({ mode: "correct", revision_id: revision.id }), "Draft ready. Publishing it replaces this revision.", "Rates")}>Correct this revision</Button>
              ) : null}
            </>
          ) : null}
        </div>
        {dirty ? <p className={css.muted}>You have unsaved changes.</p> : null}
        {!canWrite ? <p className={css.muted}>Only a super admin can change rates.</p> : null}
        {notice ? <p className={css.muted} role="status" style={{ margin: 0 }}>{notice}</p> : null}
        {error ? <p className={css.notice} role="alert" style={{ margin: 0 }}>{error}</p> : null}
      </section>

      {revision && !rules ? <p className={css.notice} role="alert">This revision cannot be read, so it is not used for visitors.</p> : null}
      {detail.isError ? <p className={css.notice} role="alert">{message(detail.error)}</p> : null}

      {revision && rules ? (
        <section aria-label="Selected revision" className={`${css.panel} ${styles.workspace}`}>
          <div aria-label="Sections" className="tax-admin-tabs" role="tablist">
            {TABS.map((name) => (
              <button aria-controls="sanchayapatra-panel" aria-selected={tab === name} id={`tab-${name}`} key={name} onClick={() => setTab(name)} role="tab" type="button">{name}</button>
            ))}
          </div>
          <div aria-labelledby={`tab-${tab}`} className="tax-admin-content" id="sanchayapatra-panel" role="tabpanel">
            {tab === "Rates" ? <RatesTab change={change} changeCertificate={changeCertificate} disabled={!editable} rules={rules} /> : null}
            {tab === "Limits & buyers" ? <LimitsTab change={change} changeCertificate={changeCertificate} disabled={!editable} rules={rules} /> : null}
            {tab === "Tax" ? <TaxTab changeCertificate={changeCertificate} disabled={!editable} rules={rules} /> : null}
            {tab === "Source" ? <SourceTab change={change} disabled={!editable} rules={rules} today={overview.data?.today} /> : null}
            {tab === "Review & publish" ? (
              revision.status === "draft"
                ? dirty
                  ? <p>Save the draft first, then review it here.</p>
                  : <ReviewTab busy={busy} canWrite={canWrite} go={setTab} key={revision.content_hash} revision={revision} run={run} />
                : <p>This revision is {STATUS[revision.status].toLowerCase()}. Start a draft to publish a change.</p>
            ) : null}
            {tab === "History" ? <HistoryTab rows={rows} /> : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}

type EditProps = {
  change: (patch: Partial<RatePack>) => void;
  changeCertificate: (certificate: CertificateRules, patch: Partial<CertificateRules>) => void;
  disabled: boolean;
  rules: RatePack;
};

function RatesTab({ change, changeCertificate, disabled, rules }: EditProps) {
  const longest = Math.max(...rules.certificates.map((item) => item.tenure_years));
  const setRate = (item: CertificateRules, slab: number, year: number, value: string) => changeCertificate(item, {
    rates: item.rates.map((row, rowIndex) => row.map((rate, index) => (rowIndex === slab && index === year ? value || null : rate))),
  });
  return (
    <>
      <div className={css.fields}>
        <Input disabled={disabled} label="Bought from" onChange={(value) => change({ effective_from: value })} type="date" value={rules.effective_from} />
        <Input disabled={disabled} label="Bought until" onChange={(value) => change({ effective_to: value })} type="date" value={rules.effective_to} />
        {rules.slab_limits.map((limit, index) => (
          <Input
            disabled={disabled}
            key={index}
            label={rules.slab_limits.length > 1 ? `Amount step ${index + 1} ends at` : "Lower rates start above"}
            money
            moneyLocale="en"
            onChange={(value) => change({ slab_limits: rules.slab_limits.map((old, at) => (at === index ? value : old)) })}
            value={limit}
          />
        ))}
        <Select
          disabled={disabled}
          help="When someone holds more than the step"
          label="How the lower rate applies"
          onChange={(slab_method) => change({ slab_method })}
          options={[["unconfirmed", "Not confirmed: show the lower result"], ["whole", "To the whole new purchase"], ["excess", "Only to the part above"]]}
          value={rules.slab_method}
        />
      </div>
      {disabled ? null : (
        <div className={css.row}>
          <Button disabled={rules.slab_limits.length >= 4} onClick={() => change({ slab_limits: [...rules.slab_limits, String(Number(rules.slab_limits.at(-1) ?? 0) + 500_000)] })}>Add an amount step</Button>
          <Button disabled={!rules.slab_limits.length} onClick={() => change({ slab_limits: rules.slab_limits.slice(0, -1) })}>Remove the last step</Button>
        </div>
      )}
      <div className={css.scroll}>
        <table className={`${css.table} ${styles.rates}`}>
          <thead>
            <tr><th scope="col">Certificate</th><th scope="col">Amount</th>{Array.from({ length: longest }, (_, year) => <th key={year} scope="col">Year {year + 1}</th>)}</tr>
          </thead>
          {rules.certificates.map((item) => (
            <tbody key={item.key}>
              {item.rates.map((row, slab) => (
                <tr key={slab}>
                  {slab === 0 ? (
                    <th rowSpan={item.rates.length} scope="rowgroup">
                      <b>{item.name_en || item.key}</b>
                      <span>{item.name_bn}</span>
                      <Check checked={item.enabled} disabled={disabled} label="Show to visitors" onChange={(enabled) => changeCertificate(item, { enabled })} />
                    </th>
                  ) : null}
                  <td>{slabLabel(rules.slab_limits, slab)}</td>
                  {Array.from({ length: longest }, (_, year) => (
                    <td key={year}>
                      {year < row.length ? (
                        <Input ariaLabel={`${item.name_en}, ${slabLabel(rules.slab_limits, slab)}, year ${year + 1}`} disabled={disabled} invalid={row[year] === null} label={`Year ${year + 1}`} money onChange={(value) => setRate(item, slab, year, value)} value={row[year] ?? ""} />
                      ) : null}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
      <p className={css.muted}>Yearly profit in percent. The last year is the full-term rate, used for the regular payments. Earlier years are used when someone cashes in early.</p>
    </>
  );
}

function LimitsTab({ change, changeCertificate, disabled, rules }: EditProps) {
  return (
    <>
      <div className={css.fields}>
        <Input disabled={disabled} label="All certificates together, one name" money moneyLocale="en" onChange={(value) => change({ combined_limit_single: value })} value={rules.combined_limit_single} />
        <Input disabled={disabled} label="All certificates together, two names" money moneyLocale="en" onChange={(value) => change({ combined_limit_joint: value })} value={rules.combined_limit_joint} />
      </div>
      {rules.certificates.map((item) => (
        <section className="tax-admin-group" key={item.key}>
          <h3>{item.name_en || item.key}</h3>
          <div className={css.fields}>
            <Input disabled={disabled} label="Name, Bangla" maxLength={80} onChange={(name_bn) => changeCertificate(item, { name_bn })} value={item.name_bn} />
            <Input disabled={disabled} label="Name, English" maxLength={80} onChange={(name_en) => changeCertificate(item, { name_en })} value={item.name_en} />
            <Input disabled={disabled} help="A few words on the card" label="For whom, Bangla" maxLength={80} onChange={(audience_bn) => changeCertificate(item, { audience_bn })} value={item.audience_bn} />
            <Input disabled={disabled} help="A few words on the card" label="For whom, English" maxLength={80} onChange={(audience_en) => changeCertificate(item, { audience_en })} value={item.audience_en} />
            <Input disabled={disabled} label="Least amount" money moneyLocale="en" onChange={(minimum_amount) => changeCertificate(item, { minimum_amount })} value={item.minimum_amount} />
            <Input disabled={disabled} label="Most in one name" money moneyLocale="en" onChange={(single_limit) => changeCertificate(item, { single_limit })} value={item.single_limit} />
            <Input disabled={disabled} help="Leave empty if not allowed" label="Most in two names" money moneyLocale="en" onChange={(value) => changeCertificate(item, { joint_limit: value || null })} value={item.joint_limit ?? ""} />
          </div>
          <div className={styles.texts}>
            <LongText disabled={disabled} label="Who can buy, Bangla" onChange={(buyers_bn) => changeCertificate(item, { buyers_bn })} value={item.buyers_bn} />
            <LongText disabled={disabled} label="Who can buy, English" onChange={(buyers_en) => changeCertificate(item, { buyers_en })} value={item.buyers_en} />
          </div>
          <Check checked={item.counts_toward_combined_limit} disabled={disabled} label="Counts toward the limit for all certificates together" onChange={(counts_toward_combined_limit) => changeCertificate(item, { counts_toward_combined_limit })} />
        </section>
      ))}
    </>
  );
}

function LongText({ disabled, label, onChange, value }: { disabled: boolean; label: string; onChange: (value: string) => void; value: string }) {
  return (
    <label className={css.field}><span>{label}</span>
      <textarea disabled={disabled} maxLength={400} onChange={(event) => onChange(event.target.value)} rows={3} value={value} />
    </label>
  );
}

function TaxTab({ changeCertificate, disabled, rules }: Omit<EditProps, "change">) {
  return (
    <>
      {rules.certificates.map((item) => (
        <section className="tax-admin-group" key={item.key}>
          <h3>{item.name_en || item.key}</h3>
          <div className={css.fields}>
            <Input disabled={disabled} label="Tax on profit, %" money onChange={(tax_rate) => changeCertificate(item, { tax_rate })} value={item.tax_rate} />
            <Input disabled={disabled} help="Leave empty if every amount is taxed" label="No tax up to a total of" money moneyLocale="en" onChange={(value) => changeCertificate(item, { tax_free_total: value || null })} value={item.tax_free_total ?? ""} />
          </div>
        </section>
      ))}
    </>
  );
}

function SourceTab({ change, disabled, rules, today }: Omit<EditProps, "changeCertificate"> & { today?: string }) {
  const { source } = rules;
  const set = (patch: Partial<RatePack["source"]>) => change({ source: { ...source, ...patch } });
  return (
    <>
      <div className={css.fields}>
        <Input disabled={disabled} label="Notice number" maxLength={120} onChange={(notice_number) => set({ notice_number })} value={source.notice_number} />
        <Input disabled={disabled} label="Notice date" max={today} onChange={(value) => set({ notice_date: value || null })} type="date" value={source.notice_date ?? ""} />
        <Input disabled={disabled} label="You checked it on" max={today} onChange={(value) => set({ checked_on: value || null })} type="date" value={source.checked_on ?? ""} />
      </div>
      <Input disabled={disabled} help="A secure link on a government site. Visitors can open it." label="Link to the notice" maxLength={600} onChange={(url) => set({ url: url.trim() })} value={source.url} />
      <div className={css.row}>
        {/^https:\/\//.test(source.url) ? <a href={source.url} rel="noreferrer" target="_blank">Open the notice</a> : null}
        {disabled || !today ? null : <Button onClick={() => set({ checked_on: today })}>I checked it today</Button>}
      </div>
    </>
  );
}

function ReviewTab({ busy, canWrite, go, revision, run }: {
  busy: boolean;
  canWrite: boolean;
  go: (tab: Tab) => void;
  revision: RateRevision;
  run: (action: () => Promise<RateRevision>, done: string, nextTab?: Tab) => Promise<void>;
}) {
  const queryClient = useQueryClient();
  const preview = useQuery({
    queryKey: ["admin", "sanchayapatra", "preview", revision.id, revision.content_hash],
    queryFn: () => previewRateDraft(revision.id),
    gcTime: 0,
    retry: false,
  });
  const [reason, setReason] = useState("");
  const [compared, setCompared] = useState(false);
  const [accepted, setAccepted] = useState(false);
  if (preview.isError) return <p className={css.notice} role="alert">{message(preview.error)}</p>;
  if (!preview.data) return <p className={css.muted}>Checking the draft…</p>;
  const { blockers, warnings } = preview.data;
  const version = { edit_version: preview.data.edit_version, content_hash: preview.data.content_hash, reason };
  const ready = canWrite && !busy && !blockers.length && compared && (accepted || !warnings.length) && reason.trim().length > 0;

  async function publish() {
    await run(
      () => publishRateDraft(revision.id, { ...version, compared_with_notice: true, acknowledge_warnings: accepted }),
      "Published. Visitors now see these rates for purchases in this period.",
      "Rates",
    );
    await queryClient.invalidateQueries({ queryKey: ["wealth", "sanchayapatra"] });
  }

  return (
    <div className="tax-admin-overview-grid">
      <div className={css.stack}>
        <h2>What changes for visitors</h2>
        <p className={css.muted}>For {formatTaka(preview.data.principal, "en")} in one name, after tax. Bought {period(revision)}.</p>
        <PreviewTable rows={preview.data.rows} />
        <label className={css.field}><span>Why are you publishing this?</span>
          <textarea disabled={!canWrite} maxLength={500} onChange={(event) => setReason(event.target.value)} rows={2} value={reason} />
        </label>
        <Check checked={compared} disabled={!canWrite} label="I compared every rate, limit and tax value with the signed notice." onChange={setCompared} />
        {warnings.length ? <Check checked={accepted} disabled={!canWrite} label="I have read the warnings." onChange={setAccepted} /> : null}
        <div className={css.row}>
          <Button disabled={!ready} onClick={() => void publish()} primary>Publish for visitors</Button>
          <Button disabled={!canWrite || busy || !reason.trim()} onClick={() => void run(() => discardRateDraft(revision.id, version), "Draft discarded. It stays in the history.", "History")}>Discard this draft</Button>
        </div>
        <p className={css.muted}>Older periods stay as they are. A past purchase keeps the rate of the day it was bought.</p>
      </div>
      <aside className="tax-admin-context">
        <h3>Checks</h3>
        {!blockers.length && !warnings.length ? <p>Everything needed is filled in.</p> : null}
        {blockers.length ? <IssueList go={go} issues={blockers} title="Fix before publishing" /> : <p>Nothing blocks publishing.</p>}
        {warnings.length ? <IssueList go={go} issues={warnings} title="Look at these" /> : null}
      </aside>
    </div>
  );
}

function PreviewTable({ rows }: { rows: RatePreview["rows"] }) {
  const rate = (result: CertificateResult | null) => (result ? `${formatLocalNumber(result.annual_rate, "en")}%` : "—");
  return (
    <div className={css.scroll}>
      <table className={css.table}>
        <thead><tr><th scope="col">Certificate</th><th scope="col">Before</th><th scope="col">New</th></tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.certificate_type}>
              <th scope="row">{row.name}</th>
              <td>{rate(row.before)}<br />{resultText(row.before)}</td>
              <td><b>{rate(row.after)}<br />{resultText(row.after)}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function IssueList({ go, issues, title }: { go: (tab: Tab) => void; issues: RateIssue[]; title: string }) {
  return (
    <div className={css.stack}>
      <b>{title}</b>
      <ul className={css.stack}>
        {issues.map((issue) => (
          <li key={`${issue.code}-${issue.certificate}-${issue.message}`}>
            {issue.message} <button className="tax-admin-text-action" onClick={() => go(TAB_FOR[issue.section])} type="button">Open {TAB_FOR[issue.section]}</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function HistoryTab({ rows }: { rows: RateRevisionSummary[] }) {
  return (
    <div className={css.scroll}>
      <table className={css.table}>
        <thead><tr><th scope="col">Revision</th><th scope="col">Status</th><th scope="col">For purchases</th><th scope="col">Last change</th><th scope="col">Reason</th></tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <th scope="row">{row.revision_number}</th>
              <td>{STATUS[row.status]}</td>
              <td>{period(row)}</td>
              <td>{day(row.published_at ?? row.updated_at)}</td>
              <td>{row.discard_reason ?? row.change_reason ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
