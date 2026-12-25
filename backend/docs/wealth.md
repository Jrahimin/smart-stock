# Wealth Workspace

The Wealth Workspace is an educational money-decision surface inside Smart Stock. It helps users explore scenarios, compare paths, and gradually build a lightweight **Money Snapshot**—not a ledger, tax system, or full wealth-management account.

## Philosophy

- Lead with situations and comparisons, not calculator directories.
- Fewer fields first; inflation and advanced assumptions stay optional.
- Formulas are globally standard; Bangladesh defaults (BDT, FDR/DPS labels, typical rates) live in assumptions only.
- Sanchayapatra is a first-class Bangladesh asset class, separate from FDR/deposits.
- Outputs are scenario analysis, not personalized financial or legal advice.

## How it works

```text
Landing (/wealth)
  → See the cost of waiting (DPS example), then Global Markets, Tax Planner or a calculator
  → Tool or comparison page (live calculation)
  → Insights + next steps (compare, save scenario, open snapshot)
  → Money Snapshot (/wealth/snapshot) — add assets, liabilities, monthly savings
  → Dashboard summary (logged-in) — net worth, clarity, passive-income estimate
```

### Anonymous users

- Can use all public tools and comparisons immediately.
- Can save scenarios locally (device storage) and build a **local** Money Snapshot (assets, liabilities, monthly savings).
- Sign in to sync snapshot and scenarios to the backend.

### Logged-in users

- Same public tools, plus protected snapshot/dashboard APIs.
- Money Snapshot persists per user; dashboard refreshes from saved data.
- Saved scenarios stored in `wealth_scenarios` for return visits.

## Available options

### Scenario tools (`POST /api/v1/wealth/tools/{tool_slug}/calculate`)

| Slug | Familiar label | Core inputs | Rate handling |
|------|----------------|-------------|---------------|
| `fdr` | FDR | Deposit, **FDR rate %**, years | User-editable; optional monthly/quarterly/yearly/maturity profit sharing; **source tax 10/15%** on interest |
| `dps` | DPS | Monthly saving, **DPS rate %**, years | User-editable; optional account identifier; **source tax 10/15%** on returns |
| `sanchayapatra` | Sanchayapatra | Certificate, amount | Official rate for the purchase date from the published rate table. No user rate. See [Sanchayapatra rates](#sanchayapatra-rates) |
| `compound-growth` | Invest | Principal, monthly contribution, **expected return %**, years | User-editable; optional withdrawal-rate income potential and monthly-income target inverse calculation |
| `investment-evaluation` | Evaluate an investment | Initial investment, one-time costs, monthly income/expenses, period, optional exit value | Ownership, tax, fees, and yearly income/expense growth are optional; returns monthly net income, break-even, profit, ROI, and annualized return when valid |
| `emi` | Loan / EMI | Loan amount, **loan rate %**, tenure (months) | User-editable |
| `cagr` | CAGR | Start value, end value, years | Derived rate (no rate input) |
| `zakat` | Zakat | Cash (hand, bank, mobile wallet), gold, investments, receivables, liabilities | **Fixed 2.5%** once wealth reaches nisab. See [Zakat nisab](#zakat-nisab) |
| `tax-planner` | Tax Planner | Quick estimate or detailed yearly income and eligible investments | Bangladesh resident individual planning estimate; stateless V1, not a filing system |
| `retirement` | Retirement | Page: monthly spending or saving, already saved, years, **profit %**, inflation. API: goal, saved, monthly savings, **return %**, years | User-editable |

Inflation is adjustable separately (advanced assumption) for purchasing-power context.

`compound-growth` can optionally estimate withdrawal-rate income from projected capital: `monthly_income = projected_capital × withdrawal_rate / 12`. For a monthly income target, it derives required capital and, when the annuity factor is positive, the additional monthly investment needed to close the gap. These are planning estimates, not guaranteed income.

`investment-evaluation` keeps the estimate explicit: `total_capital = initial_investment + additional_costs`; monthly net income starts from `(monthly_income - monthly_expenses) × ownership_percentage` and applies optional tax and fees; `net_profit = total_income + exit_value - total_capital`; `roi_percent = net_profit / total_capital × 100`; and `break_even_months = total_capital / monthly_net_income`. Income and expense growth are applied every 12 months. Annualized return is returned only when capital, period, and total return value make the calculation valid.

### Savings pages (DPS, FDR, DPS vs FDR, Invest)

These four pages answer one question each and show the answer before any setting is changed: what a late DPS start costs, what an FDR returns, which of DPS and FDR gives more for the same total, and what an investment such as a flat, land, gold or a monthly offer really gives next to an FDR.

- Displayed figures are calculated in the browser by `frontend/features/wealth/lib/net-savings-math.ts` (view models in `view-models/savings-view-model.ts`), so sliders and inputs respond at once. The backend keeps the same formulas for the API and saved scenarios. `savings-pages.test.ts` and `test_wealth_calculations.py` hold the same check figures: change both together.
- DPS and FDR results are after source tax on profit only (10% unless changed). `dps-vs-fdr` applies the same 10% in the API and in the page.
- The Bangladesh DPS example rate is 10%, FDR 9%, inflation 8%. They are examples, labelled as such, and editable.
- Invest has five cards, each answering its own question (`investment-planner-workspace.tsx` holds the numbers, `investment-views.tsx` the views, `view-models/investment-view-model.ts` the maths, `investment-language.ts` the words). Each card keeps its own numbers. The starting numbers are round examples, not market prices, and the page does not call the calculator API.
  - Anything: total profit and ROI next to an FDR and the rise in prices. The profit can be typed as a yearly rate, a monthly rate or taka a month; switching converts the same deal at full precision. A monthly rate is twelve times itself a year. "Take it out" uses the same formulas as `_calculate_investment_evaluation`; "put it back" adds each year's profit to the money and earns the same rate on it. The money put in comes back at the end unless a sale price is typed. Above twice the FDR rate the tip links to the offer card with the same numbers. The yearly average spreads the whole return over the years, so income is not treated as reinvested while the FDR beside it compounds.
  - Flat: how long rent alone takes to return everything paid, after costs and empty months, and the sale price that would equal an FDR. Looks up to 100 years ahead, then says never.
  - Land: the price per katha that returns the money, and the one that equals an FDR.
  - Gold: what jewellery brings when sold back. The bhori price comes from the Global Markets overview and can be typed over; an old price is dated in the tip, and a missing one asks for a price. BAJUS prices have included a fixed VAT since June 2026, so none is added. The 6% making charge and 15% shop deduction are editable examples, not confirmed current rules.
  - Got an offer?: a promised monthly payment as a yearly rate beside an FDR after 10% tax, and the loss if payments stop and the main money is not returned. Up to 1.25 times that after-tax FDR rate reads as close, up to 2 as ask more, above that as be very careful. These limits are ours, not a regulator's.
  - Shares link to the Stocks page instead of having a card.
- Each page has one slider under its picture (`MarkedSlider`, with labelled stops): years late on DPS, years kept on the other three (up to 20, 20 and 30). Details under the answer are always open, as small cards (`MoreSection`). FDR terms of 1, 3, 6, 9 and 18 months are chosen in the settings line. `AmountSlider` sits under the typed amount: ৳50,000 steps up to ৳20 lakh on FDR, ৳500 steps up to ৳30,000 a month on DPS and DPS vs FDR.
- Shared layout, inputs and drawings are in `frontend/features/wealth/components/savings/`. `WealthSubNav` takes `calm` on these pages only.

- DPS, FDR, Invest and Loan / EMI carry artwork (`public/wealth/calculators/*.webp`, set with `art` on `AnswerCard`): beside the title on a phone, in the picture column from 820px. The live bars next to it are in `savings-heroes.tsx`; every amount they show comes from the view models. Kept calm on purpose: DPS opens on what you get with the cost of waiting beside it, Invest compares each card with an FDR (gold with what was paid), Loan shows loan against total interest (the first and last EMI split is in the cards below), and FDR states the price rise only in the tip.

### Planning pages (Retirement, Loan / EMI, CAGR)

These use the same card, slider and `net-savings-math.ts` as the savings pages; view models are in `view-models/planning-view-model.ts` and words in `wealth-planning-language.ts`.

- **Retirement** starts from monthly spending today, not a target amount. Spending is raised by inflation to the retirement year and multiplied by the months the fund should last (20 years unless changed). After retirement the fund is assumed to grow only as fast as prices. "Need" gives the monthly saving, "have" gives the monthly spending a current saving allows in today's prices. Profit is before tax. The `retirement` API tool still projects a plain goal amount and is no longer called by this page.
- **Loan / EMI** uses a reducing balance, the same as `calculate_emi`. The loan amount, interest rate and years are all set on the left, with nothing hidden; the other side shows results only. Periods move in half years from 1 to 25. A running loan's start date and amount paid are optional and sit in the cards below.
- **CAGR** matches `calculate_cagr`. It is compared with an FDR (after 10% tax) and with keeping up with prices. A fall in value is shown as a fall, with the rise needed to recover.

### Comparisons (`POST /api/v1/wealth/comparisons/{comparison_slug}/evaluate`)

| Slug | What it compares |
|------|------------------|
| `dps-vs-fdr` | Monthly DPS discipline vs lump-sum FDR |

Four older comparisons were removed on 25 December 2026. Their pages redirect permanently (`frontend/next.config.ts`): `inflation-impact` to FDR, `save-vs-spend` and `fdr-vs-stocks` to Invest, `loan-prepayment-vs-investing` to Loan / EMI. The API refuses their slugs. Scenarios people saved from them are untouched.

### Money Snapshot & dashboard (protected)

| Route | Purpose |
|-------|---------|
| `GET /api/v1/wealth/snapshot` | Read saved snapshot (assets, liabilities, monthly savings) |
| `PATCH /api/v1/wealth/snapshot` | Partial update; replaces asset/liability lists when provided |
| `GET /api/v1/wealth/dashboard` | Net worth, clarity score, asset mix, insights, saved scenarios |
| `POST /api/v1/wealth/scenarios` | Save a tool/comparison result |

### Zakat nisab

`ZakatService` is the only place nisab and Zakat are calculated. Nisab is 52.5 bhori of silver (the default, the owner's decision of 24 December 2026) or 7.5 bhori of gold, priced at the saved local 22K rate that Global Markets collects. There is no fixed taka threshold.

- A saved rate is used only while it is fresh (24 hours after the last successful pull). A stale rate is returned with its date but never used. With no fresh rate the status is `price_needed` until the visitor enters a price per bhori.
- Until something is entered, the page shows a labelled example (Tk 3,00,000 in cash) with the boxes left empty.
- Gold is entered by weight (bhori and ana, at the BAJUS-based local rate for its purity) or by value. With no fresh gold rate, only the value can be entered.
- Wealth equal to nisab is due. Amounts below zero or not numeric are rejected with 422.
- `gold_only` lets the page point out that the gold nisab usually applies to someone who has only gold.
- Entries stay in memory in the browser so the visitor can go to the gold value tool and come back. Nothing is stored.

### Public context

| Route | Purpose |
|-------|---------|
| `GET /api/v1/wealth/seasonal-context` | Lightweight seasonal card (e.g. Ramadan Zakat) |

## User journey to the wealth dashboard

1. **Arrive** at `/wealth` — see how much less a DPS pays when it starts 3 years late, move the slider, then open DPS or pick another question.
2. **Explore** — enter amount, **interest rate**, and horizon; results update live.
3. **Understand** — read insights (liquidity, inflation, trade-offs).
4. **Continue** — compare another path, save scenario, or open Money Snapshot.
5. **Build picture** — at `/wealth/snapshot`, add cash, FDR, Sanchayapatra, stocks, gold, property, and loans; save.
6. **Sign in** (optional) — sync snapshot to backend.
7. **Dashboard** — `/wealth/snapshot` shows net worth, clarity, passive-income estimate, and saved scenarios.

**Clarity score** (0–100) reflects how much useful context is saved (asset values, liabilities, rates, maturity dates, goals, scenarios)—not how wealthy someone is.
Optional projection context is stored in asset/liability `metadata` so users can start with only values and add details later.
Optional identifiers such as FDR account number, DPS account number, Sanchayapatra certificate number, or loan account number are stored as context only. They are never required for the first lightweight entry.
`/wealth/calendar` provides a lightweight money calendar for maturity dates, profit payouts, EMIs, and payoff milestones derived from snapshot context.

## Sanchayapatra rates

Code: `backend/app/modules/wealth/sanchayapatra/`. Rates, slabs, tax, limits, buyers and the source notice live in the
`sanchayapatra_rate_revisions` table and are managed at `/admin/sanchayapatra` (super admin). There are no rates in the frontend,
and `starter.py` only fills the very first draft; visitors never see it.

**Rules**

- Above a purchase limit the figures are worked out on the limit, and the page says so. With no room left it shows the warning only.
- `calculator.py` is the only calculation. Profit is simple interest on the invested amount, after tax.
- For certificates that pay during the term, the maturity amount is the money put in. Profit already paid is not added again.
- The purchase date picks the revision. Past purchases keep that revision's rate.
- Until the National Savings method above the first slab is confirmed, larger amounts show the lower result, marked "at least".
- Early cash-in amounts are estimates.
- A row changed outside the admin screen fails its checksum and is not served.

**What visitors see**

| State | When | Page |
|-------|------|------|
| `current` | A published revision covers today | Normal |
| `expired` | It ended up to 60 days ago | Earlier rates, with a notice |
| `outdated` | It ended more than 60 days ago | No new-purchase figures; past purchases still work |
| `missing` | Nothing usable is published | No figures |

**Each half-year (January and July)**

1. Open `/admin/sanchayapatra`, then **Add the next period**.
2. Enter the rates and limits, and the notice number, date and government link.
3. Check **Review & publish**, give a reason, tick the checks and publish.

Use **Correct this revision** for a mistake in a published period. The old version stays in the history.

**First release**: run the migration, then publish the first revision. Until then the page shows no figures.

**Saved purchases** store the rate, tax, payout and dates with the asset. My Snapshot, the money calendar and the dashboard use only
those. An entry without a saved rate shows no income.

## Tax Planner

The Tax Planner is a stateless educational planning tool for ordinary resident individuals. V1 avoids saved scenarios, backend persistence, Money Snapshot writes, document uploads, government-form UX, and full minimum-tax modeling.

Detailed implementation guidance, API contract, config placement, insight types, and future integration notes live in `backend/docs/tax_planner.md`.

## Backend module

Location: `backend/app/modules/wealth/`

| File | Role |
|------|------|
| `wealth_router.py` | HTTP routes |
| `wealth_service.py` | Snapshot, dashboard, scenario persistence |
| `wealth_calculation_service.py` | Tool calculations |
| `wealth_comparison_service.py` | Comparison evaluations |
| `wealth_assumptions_service.py` | Country defaults (BD rates, nisab, labels) |
| `wealth_guide_service.py` | Deterministic insights, seasonal context |
| `wealth_snapshot_repository.py` | DB access for snapshot/goals/scenarios |
| `formulas/financial_formulas.py` | Pure financial math |

## Database models (`backend/app/models.py`)

### `money_snapshots`

One row per user: country (`BD`), currency (`BDT`), optional `monthly_savings`, optional `primary_goal`, and flexible `metadata` JSON. Anchor for the user’s financial picture.

### `money_snapshot_assets`

Broad asset lines: category (cash, deposit, Sanchayapatra, stock, gold, …), label, value, liquidity tier. Optional `metadata` holds projection context such as rate, purchase/maturity date, certificate type, payout style, account/certificate identifier, monthly/periodic profit, and notes. Optional `source_scenario_id` links an asset to a saved calculator run. Not a transaction ledger.

### `money_snapshot_liabilities`

Loans and similar obligations: balance, optional rate, EMI, remaining months, and optional account identifier in metadata. Optional link to source scenario (e.g. EMI tool).

### `money_snapshot_history`

Append-only summary snapshots (net worth, totals) when the user updates their picture—used for progress over time, not transaction history.

### `wealth_goals`

Future targets (emergency fund, retirement, etc.): amount, progress, horizon. Model exists; full goal CRUD API may be added later.

### `wealth_scenarios`

Saved tool/comparison inputs and outputs as JSON (`input_json`, `output_json`) with a `scenario_type` (TOOL, COMPARISON, GOAL). Powers “saved scenarios” on the dashboard.

Relationships: `User` → one `MoneySnapshot` → many assets/liabilities/history; `User` → many `wealth_goals` and `wealth_scenarios`.

## Frontend routes

- `/wealth` — landing. The number comes from `buildDpsDelayStory` with the DPS page's own starting values (`view-models/wealth-landing-view-model.ts`), and the button carries the chosen delay to DPS. Below it are two large cards (Global Markets and Tax Planner), six calculator cards, three text links and one Snapshot bar, which shows the saved money once something is saved on the device or in the account. The Global Markets card shows the saved BAJUS 22K price and the USD/BDT rate, and names the date of either when it is not current. Its question (৳1 lakh of gold 5 years ago) carries that amount and period to the "what if" tool on Global Markets, which uses international prices, not the jewellery rate; if prices do not reach back that far, the tool shows one year. On taller wide screens the artwork and type grow. Copy is in `wealth-landing-language.ts`.
- `/wealth/tools/[toolSlug]` — scenario tool
- `/tools/invest` — Invest: five cards (anything, flat, land, gold, offer); the legacy `/wealth/tools/compound-growth` route redirects here
- `/wealth/compare/[comparisonSlug]` — comparison
- `/wealth/snapshot` — add/edit assets, liabilities, monthly savings
- `/wealth/global-markets` — Bangladesh gold valuation, official notices when enabled, international price history and comparisons. A visitor can open a calculated amount as an editable Gold Asset or Zakat draft. The value passes within the current tab and is saved only by the existing Wealth action. [Market operations](global_markets.md)

## Migration

From `backend/`:

```bash
alembic upgrade head
```

## Tests

From `backend/`:

```bash
python -m pytest app/tests/test_wealth_calculations.py
```
