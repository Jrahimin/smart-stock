# Global Markets in Wealth

The public workspace opens at **Wealth → Global Markets**. Bangladesh Gold Intelligence brings the local gold rate, an international metal equivalent and a personal valuation together. The calculator opens Gold Asset in Money Snapshot or the Zakat calculator on request. Entering a weight, switching purity and following those links leave saved balances under the user's control.

## Current Bangladesh gold

The existing scheduler fetches the four local rates from [Gold Price Bangladesh](https://gold-price.bd/api)
once an hour. The existing `global_markets_bajus_public` config gate controls exposure and polling.
No key, migration or new worker is needed. The provider invites app reuse with visible attribution,
shown with the source details in Local vs Global Gold.

The feed supplies BDT per gram and a JSON build time with no official effective date or notice URL.
New price rows store our observation time in `period_at`, the provider build time in `source_at`,
and the API URL as provenance. The first valid pull establishes a baseline. Subsequent pulls only add
rows for changed purities. A successful unchanged pull advances the last checked time. Last available
prices stay visible through outages, and comparison and calculator inputs expire 24 hours after the
last successful pull. The regular scheduler and `sync` command use the new feed. The same provider's
silver feed is pulled separately with the same rules, so one can fail without the other. The original source
and timestamps remain on existing history and manually imported notices.

The JSON does not specify whether VAT is included. Buy adds only user-entered charges and separately
quoted tax, and Sell applies the existing user-entered deduction. The feed never adds VAT automatically.

## Architecture

The FastAPI router reads through `app/modules/global_markets/service.py` and the module's SQLAlchemy repository. The scheduler owns outbound requests. The dashboard preview fetches independently after hydration. The Wealth page renders the initial price summary on the server through `SERVER_API_BASE_URL`. Both use the application's API envelope. TanStack Query keys and the short Redis overview cache have their own global-market namespace and clock.

Alembic revision `d8q9r0s1t2u3` creates three tables.

| Table | Purpose |
| --- | --- |
| `global_assets` | Instruments, published units and providers, last attempted and successful checks, next retry and sanitized error. |
| `global_asset_prices` | Positive decimal prices, source and ingestion timestamps, notice URL, VAT basis and quality. The primary key on instrument, kind and period supports bounded indexed lookups. The latest quote sample in each UTC day is retained. A completed provider bar and an effective notice have distinct identities. |
| `global_market_sync_windows` | PostgreSQL reservations coordinate provider budgets, retry deadlines and unavailable historical dates across scheduler restarts and CLI processes. |

The catalog defines an instrument's slug, source symbol, currency and unit. The scheduler registers configured assets. Missing observations are valid on a new database. Each notice is imported atomically across all four purities. Replays preserve identical observations and older arrivals cannot overwrite a newer same-day quote. DSE tables and session jobs have separate read and write paths. The two domains share the pure SMA and RSI functions.

## Sources and access

Public endpoint checks on 2 December 2026 (Dhaka) included the following. Financial values in this section describe the scope of the checks.

| Source | Probe and decision |
| --- | --- |
| Gold-API.com | Public spot responses for XAU, XAG and XPT returned USD, a symbol and an ISO source time. Gold and silver are enabled by default. Platinum is opt-in. The free quotation endpoint needs no API key. The OHLC endpoint returned HTTP 401 without its server-side key. Commercial application display is expressly permitted. This workspace stores observations supporting the application and does not offer a bulk feed. [Terms](https://gold-api.com/terms) · [API and quotas](https://gold-api.com/faqs) |
| Frankfurter metal reference history | XAU/USD and XAG/USD blended daily references in USD per troy ounce. Frankfurter permits commercial display and storage of its blended rates. Store the blend only. A successful authenticated Gold-API OHLC observation takes precedence on the same day. [API and data terms](https://frankfurter.dev/#faq) |
| Frankfurter / Banca d’Italia | Tested both a dated USD/BDT window and the latest reference. The adapter pins `providers=BDI` and the currency pair. The UI credits Banca d’Italia via Frankfurter. These are indicative reference rates. The bank's public statistical reuse policy permits commercial use with attribution and distinguishes third-party material. Keep this adapter scoped to this source and review source-specific rights before adding other series. [BDI dataset](https://frankfurter.dev/providers/bdi/) · [Statistical reuse](https://www.bancaditalia.it/statistiche/condizioni-utilizzo/index.html?com.dotmarketing.htmlpage.language=1) · [Frankfurter licence](https://frankfurter.dev/license/) |
| Gold Price Bangladesh | The current local gold feed publishes the latest saved BDT/gram rates for all four purities. Its documentation invites reuse with visible attribution. [API documentation](https://gold-price.bd/api) |
| Reviewed BAJUS notices | The manual historical importer preserves the notice date and original PDF. The 1 December notice includes VAT and gives day precision. Its 09:00 time describes the committee meeting. [Reviewed notice](https://www.bajus.org/storage/files/shares/Gold%20Price/1-Dec-2026.pdf) |
| Metals.dev | The public request returned HTTP 401. A key is required and the free allowance of 100 requests/month is below the proposed quote cadence. Redistribution and retention rights would need review before adopting it. [Pricing](https://metals.dev/pricing) |
| CoinGecko and Binance | CoinGecko returned BTC/USD and ETH/USD with update times. Binance returned BTC/USDT, a different quote currency. CoinGecko's commercial display and redistribution terms depend on plan and use. The release uses the existing USD adapter if informational crypto is explicitly enabled. [CoinGecko terms](https://www.coingecko.com/en/api_terms) · [Binance market data](https://developers.binance.com/docs/binance-spot-api-docs/rest-api/market-data-endpoints) |
| Other commodities | Gold-API returned HG, but the inspected source documentation did not establish the copper contract/unit to publish. Its symbols list did not contain crude oil. Both stay outside the public catalog. |

Bangladesh Bank's October 2026 circular reiterates restrictions on virtual assets and facilitating their exchange, transfer or trading. Informational crypto exposure requires a separate product and regulatory decision. Both a public flag and an enabled instrument are required. The interface has no order entry, exchange referral or trading recommendation. [Bangladesh Bank circular, Part H](https://www.bb.org.bd/mediaroom/circulars/fepd-2/oct292026fepd-209e.pdf)

## Calculations and coverage

- One bhori is **11.664 g**. One troy ounce is **31.1034768 g**. The international equivalent per gram is `XAU/USD × BDT per USD ÷ 31.1034768 × karat ÷ 24`. The bhori value multiplies the result by 11.664. Traditional gold has unspecified purity, so its spot equivalent is empty. The public calculator also accepts an explicitly entered rate.
- Reviewed BAJUS notices are effective-dated retail schedule entries. Date-only notices use the Dhaka civil day. A timestamped notice preserves its time and timezone, including same-day changes. Secondary-feed chart entries use their observation times. The step chart can carry in the preceding known rate and extends through the last successful feed check. The local-minus-spot difference includes the effects of different pricing bases.
- The quote table uses provider timestamps. Metal markets use an approximate Friday 22:00–Sunday 22:00 UTC weekend. Only spot samples populate the live metal quote. Completed bars can supply a separately labelled last close. Weekend valuations require a Friday sample from 18:00 UTC or later. Quotes age after three configured refresh intervals during open hours. Each usable rate carries a deadline that expires on the client even through a failed refresh. The FX reference expires after five days. Local gold stays visible after expiry; an up-to-date local rate is required for valuation and the price comparison.
- Intraday movement compares the latest quote with an earlier completed observation from the same provider. Historical metal charts use completed weekdays. Gold-API OHLC takes precedence, then Frankfurter's blended reference, then an eligible Gold-API sample. A sample uses the last observation at or after 20:00 UTC once the day is complete. Reference and sampled points have no intraday highs, lows, open, or volume.
- The FX feed revisits eight days to collect revisions. The first successful population requests 400 days in a single request. Historical metal conversion requires a same-date FX observation. A converted series has close/reference values only. Normalized comparison uses the intersection of the two series and sets both to 0% on the first shared date.
- Returns use 7, 30, 90 and 365 calendar days with a preceding baseline within four days for weekday markets and an exact baseline for crypto. A missing expected weekday (any missing calendar day for crypto) resets technical lookbacks. This conservative rule also resets at an unmodelled market holiday. Endpoint returns still use their dated baseline. SMA uses 20 observations and RSI uses Wilder's 14-period method. Volatility is the sample standard deviation of 20 daily log returns multiplied by the square root of 252 (365 for crypto). The observed range uses actual extrema when available and observed prices otherwise. Confirmed two-sided swing levels require 20 real bars. Inside/outside bars require two real consecutive bars in the covered series. Rates from a BAJUS notice have no market indicators.

## Configuration, quota and cost

The only Global Markets environment variable is `GLOBAL_MARKETS_GOLD_API_KEY`, which enables daily OHLC requests. Application defaults in `app/core/core_config.py` enable synchronization, gold, silver and USD/BDT, a 15-minute quote interval, and local gold. BTC and ETH are enabled for internal ingestion. Public crypto display is enabled and jewellery presets are empty. Market options in environment files are ignored. Set `RUN_SCHEDULER=true` on the dedicated scheduler as usual.

At the 15-minute cadence, four spot instruments use up to 11,520 calls in 30 days before retries. FX and historical reference requests use their own sources and schedules.

A free Gold-API key shares ten historical/OHLC requests per hour. Eight shared PostgreSQL rolling-hour slots and the existing two-per-15-minute slots protect scheduler and CLI requests in the same database. Separate installations using the same key are not coordinated. The history scheduler checks every 15 minutes, prioritizing metal updates and the latest crypto candles. A 429 extends the provider cooldown. Requests skip existing OHLC and unavailable days are deferred.

## Bitcoin and Ethereum

The existing scheduler and database also collect BTC/USD and ETH/USD from Gold-API. Quotes run every 15 minutes around the clock. The History endpoint imports completed daily averages with `daily_average` quality. The importer logs first and last dates and missing days, validates the range, stores batches transactionally, and persists completion in the sync window table. The initial request covers 2009 onward for BTC and 2015 onward for ETH. A one-time 7 December 2026 probe returned 5,760 BTC days from 1 March 2011 and 4,072 ETH days from 28 August 2015, with 47 missing ETH dates. This verifies those requested ranges, not a provider maximum.

A completed candle is one authenticated OHLC response for a full UTC day. Existing OHLC takes precedence over averages, and a new OHLC replaces the average. Technical lookbacks reset at methodology boundaries, and the chart and calendar disclose the presence of averages. Spot samples never stand in for crypto candles. After recent daily updates, enrichment proceeds through 30 days, 90 days, older month ends and then remaining history, newest first. It continues only when the scheduler runs and quota is available.

Public routes expose BTC and ETH only when both their instrument configuration and `global_markets_crypto_public` allow it. The flag is true by default and can be disabled in application configuration. The admin-only health endpoint includes internally collected assets even when public display is off. The same overview and history endpoints accept `bitcoin` and `ethereum` with the usual period and currency parameters. In BDT, each converted crypto close carries an `fx_date`: the same day's reference or the most recent preceding reference no more than four calendar days old. A missing eligible reference omits that close and increments `fx_missing`. Converted candles have no intraday extremes. Normalized comparisons and comparative drawdowns use only dates present in both series. Weight conversions and the investment simulator remain specific to their existing assets.

Gold-API permits commercial application display ([terms](https://gold-api.com/terms)). Public informational exposure still requires product and Bangladesh regulatory clearance ([Bangladesh Bank circular, Part H](https://www.bb.org.bd/mediaroom/circulars/fepd-2/oct292026fepd-209e.pdf)). No exchange links or trading actions are provided.

Local acceptance on 7 December 2026 covered two real spot quotes and four authenticated UTC daily candles (5–6 December, BTC and ETH). Using the Friday USD/BDT reference of 124.75 for both weekend closes produced the same partial-month returns in either currency: BTC +7.98% and ETH +7.93%. This is the tested local coverage, not a provider retention guarantee. The provider's bulk daily history supports averages or extrema; the candle pipeline requests one OHLC interval per day to preserve authentic closes.

## Operations

Run these commands from `backend/` with the application environment. For Docker releases, use the existing deployment workflow to run the migration before serving the new API and to update the API, scheduler and frontend together. The API and scheduler need identical exposure flags.

```sh
alembic upgrade head
python -m app.jobs.global_markets sync
python -m app.jobs.global_markets backfill usd-bdt --from 2025-12-01 --to 2026-11-30
python -m app.jobs.global_markets backfill-reference gold --from 2025-11-27 --to 2026-12-01
python -m app.jobs.global_markets backfill-reference silver --from 2025-11-27 --to 2026-12-01
python -m app.jobs.global_markets backfill gold --from 2026-11-01 --to 2026-11-30 --wait
```

Choose a completed UTC date range, at most 401 days. Without `--wait`, a metal or crypto backfill processes at most one eligible day per invocation and reports a reserved quota window. With `--wait`, it waits 15 minutes between attempts. The same command resumes by skipping existing bars. A verified notice can be loaded internally while public BAJUS display is disabled. Transcribe its four *gold* rates per gram and VAT basis from the signed official PDF. Use a date unless the notice actually specifies an effective time.

```sh
python -m app.jobs.global_markets import-bajus reviewed-notice.json
```

The input has `effective` (an ISO date or an offset-aware timestamp), `source_url` (the original BAJUS PDF), `unit` (`BDT/gram`), `vat` (`included`, `excluded` or `unspecified`) and a `rates` object with decimal values for `22k`, `21k`, `18k` and `traditional`. Use the effective date stated in the notice. This import adds historical data and is independent of the current feed.

The scheduler refreshes an eight-day window of international metal reference history every 12 hours. Run the separate `backfill-reference` commands to seed a year. The local gold scheduler uses the public JSON feed described above; importing historical notices remains an operator task.

**Admin → Jobs → Global market feeds** shows coverage, freshness, provider failures and retry deadlines. A changed notice link or changed amount requires a reviewer to import the new official notice. A changed board format preserves the last reviewed values and marks the board unverified. If spot history is empty, check the UTC-day boundary, sample coverage and server-side key. If BDT history has gaps, check dated FX coverage. For OHLC failures inspect the scheduler logs and provider quota. Redis is optional, with a 60-second overview TTL and direct PostgreSQL reads on cache misses. Roll back exposure with the public flags independently of DSE jobs. Keep the historical tables for subsequent recovery.

## Initial release verification · 2 December 2026

The migration, scheduler and API ran against an isolated PostgreSQL copy and Redis database. The scheduler persisted real precious-metal quotes and the FX backfill returned 280 dated observations. Importing the same signed BAJUS notice twice preserved the row count. The original 426 DSE stocks and 52,379 daily prices were counted before and after ingestion.

The first successful board check matched four gold rates. On a later check the official board returned HTTP 403. All four saved rates became stale and the local-minus-spot differences disappeared. A controlled spot-provider HTTP 429 retained the last price and persisted the retry deadline. A subsequent live sync recovered. Concurrent reservations of one provider budget produced a single winner.

The Next.js production build and all 951 frontend tests passed. The full backend suite had 1,394 passes, 95 skips and three failures. The same three failed independently on the unmodified checkout, in DSE cache invalidation, cached universe payload and confirmed-entry projection.

Chromium checks covered 1366 × 900 and 375 × 667, English and Bangla, both themes, the Gold Asset handoff, Zakat, signed-in Portfolio, DSE stock details and Admin Jobs. The DSE dashboard rendered while the Global Markets preview received a controlled HTTP 503. Additional browser checks used controlled bars to exercise candlesticks, a sampled day, keyboard inspection, the SMA overlay, shared-date comparison and recovery after a history outage. A mobile browser with both data paths unavailable valued two grams at a manually entered ৳12,000 per gram, then recovered to the default feed.

| Area | Review score | Basis and remaining limit |
| --- | --- | --- |
| Data correctness and reliability | 8.5/10 | Official notice and live spot/FX values checked. Real BAJUS access varied. Keyed OHLC success still needs a provider credential. |
| Architecture and maintainability | 9/10 | Independent tables, cache keys, router and provider budgets. Existing scheduler deployment and technical math are shared. |
| Financial usefulness | 8.5/10 | Four purity choices, gram/bhori valuation, source dates and explicit charge basis. The default public experience depends on the spot equivalent or a personal rate until BAJUS publication rights are confirmed. |
| Visual design and usability | 8.5/10 | The existing Wealth shell and themes carry through. A user can change purity and valuation basis, inspect the chart by keyboard and open either planning tool. |
| Mobile experience | 8.5/10 | Both languages and themes fit a 375 px phone without horizontal page overflow. The tested phone chart had a 323 × 215 px plotting area. |
| Performance | 8.5/10 | Two local checks measured 8–11 ms with a warm overview cache and 32–299 ms cold. The dashboard handled a market feed outage. Production load and latency remain unmeasured. |
| Production readiness | 8/10 | Default feeds, migration, retry, cache and failure paths exercised locally. BAJUS republication clearance, a live keyed OHLC check and staging verification are outstanding. |


## Review follow-up · 2 December 2026

The local production build passed. The eight Chromium journeys covered 375 × 667 and 1366 × 900, Bangla and English, and light and dark themes. Entering 2.5 grams at ৳10,000 per gram opened editable ৳25,000 drafts in both Gold Asset and Zakat. Changing purity cleared the displayed personal rate until the original purity was selected again. The Bangla phone history section began at 736 px in the final tested layout, previously 1,126 px. A controlled three-hour outage expired the spot estimate in an open tab and preserved the existing FX chart canvas. Controlled historical bars and notices exercised candle gaps, moving averages, keyboard inspection, common-date comparisons and notice differences per bhori. A live local sync stored gold and silver quotes and six returned FX observations.

The frontend suite passed 952 tests. The backend suite passed 1,396 with 95 skipped. The three previously recorded DSE failures persisted. Local review scores are 9/10 for pricing safeguards and editable planning handoffs, 8.5/10 for the at-a-glance and chart experiences, and 8/10 for production readiness. Public BAJUS permissions, keyed historical bars and staging remain outstanding.


## Metal history verification · 2 December 2026

The isolated local database loaded and replayed 264 weekday observations per metal from 27 November 2025 through 1 December 2026. Each one-year chart displayed 260 USD observations and 254 BDT observations. Six series dates were omitted from each conversion because the stored USD/BDT reference had no matching observation. Chromium verified gold and silver tooltips, reference labels and normalized comparisons at desktop and phone widths in English and Bangla. For 1 December, the published reference values were USD 3,643.10 and USD 43.658 per troy ounce. The same-date USD/BDT reference of 124.75 gave displayed values of BDT 454,476.73 and BDT 5,446.34 per troy ounce. Real authenticated candles require a Gold-API account key. Repository precedence was verified with a rolled-back database transaction.

## Global Markets 2.0 release review · 2 December 2026

The Wealth workspace now leads with a purity-specific Bangladesh gold valuation, followed by the market selectors, chart and Market Lens. The brief, local/global comparison, calendar, Investment Time Machine, Jewellery Studio and Gold & Dollar Lab follow the chart. Public chart preferences last for the browser tab. The hypothetical investment amount and personal valuations are excluded from the preference store. Money Snapshot and Zakat receive an editable draft on deliberate navigation.

### Operator checklist

- Apply Alembic through `e9r0s1t2u3v4` before restarting the API and scheduler. This revision records each observed official board document, rate, detection time and pending flag separately from verification. An unchanged board preserves its original detection time. A network failure preserves the last detection. A new detection never authorizes publication or supplies a verified calculator rate.
- Keep the existing server-side Gold-API credential and the two shared history reservations per 15 minutes. Slider changes, calendar exploration and chart interactions read stored data or run local arithmetic.
- Confirm publication rights and supported board access for public BAJUS display. Manually reviewed historical notices and current verified prices have different meanings. If a current local price is missing, the hero may use the explicitly named international equivalent. Stale local and international inputs are ineligible for their corresponding valuation bases. Traditional gold requires a published local rate or an explicit custom rate.
- Historical international units use troy ounces. The chart can display grams and bhori, with the same conversion applied to OHLC, observed ranges and averages. Local charts display BDT per bhori. Calendar cells measure the first-to-last observed price in each covered month. Peak drawdown uses the sequence of observation values. Month filters omit full-period technical signals.
- Time Machine compares the same starting and ending dates for the selected markets. The series are gold, silver and USD/BDT. Metal and FX paths exclude fees and dealing spreads. Longer date presets require actual coverage.
- The scenario lab multiplies the international metal value by both percentage factors. Purchase extras and resale deductions in Jewellery Studio are user-supplied. Wealth handoffs always carry the metal valuation and its provenance.

### Local review and acceptance

| Stage | Finding and refinement | Verified outcome |
|---|---|---|
| Pricing and freshness | The old hero and manual BAJUS selection could expose an unverified rate. Gate both on the board verification state and retain a dated notice disclosure. | The pending-board fixture survives a later 403. A simulated three-hour outage expires the spot valuation while the existing FX chart stays on screen. |
| Layout and chart | The first phone review placed the plot around 1,000 px down. Shorten the hero, disclose secondary settings and align Market Lens beside the desktop plot. A separate element-bounds check found a clipped phone axis despite the page overflow check passing. | At 320 px the final chart spans x=21–299. At 390 px the production plot begins at 773 px in English and 801 px in Bangla. At 1280 px it starts at 610 and 613 px. On the smallest Bangla layout the plot requires scrolling. |
| Discovery | Replaced embedded-browser fullscreen with a modal chart. Scoped calendar returns to real dates and exposed keyboard-accessible measurement controls. | Real charts used 264 stored observations per metal. Verified calendar selection, genuine candlesticks, moving averages, comparison, history failure/retry, Escape and focus restoration. |
| Personal tools | Aligned DSEX to the overlapping window and reused Wealth's FDR calculation. Added ana and explicit extra-cost and resale inputs. | DSEX had nine qualifying records. In the tested shared interval an 8% FDR scenario scaled ৳100,000 to ৳100,761.96. Gold +10% and USD/BDT +5% produced +15.5%. Sixteen ana at ৳10,000/g opened editable ৳116,640 drafts at both destinations. |
| Regression | Reviewed the real standalone production build using the QA API and separate PostgreSQL database. | 955 frontend tests passed with two workers. Two earlier default-concurrency runs timed out in the English Tax Planner test. All 33 focused backend tests passed. Responsive acceptance covered eight widths from 320 through 1440, both languages and both themes, including chart bounds, loaded images, browser errors and both handoffs. |

Local design review scores are 9/10 for organization, usefulness and interactivity, and 8.5/10 for visual design, mobile, architecture and performance/accessibility. Financial calculations and gating score 9/10 in local testing. Overall experience scores 8.5/10. Local BAJUS history is too sparse for a premium-history study, the narrow phone view needs scrolling, and production latency, physical assistive technology and staging operations remain unmeasured. Optional alerts, external sharing and long-horizon historical local premiums remain gated by coverage and permissions.

## Global Markets 2.1 · 3 December 2026

### Sources and calculations

- A stored local notice remains visible with its effective date. A current BAJUS valuation also requires a successful board check within 24 hours, no pending revision and no verification error. After the official board linked the December 2 revision, all four published prices were checked against its PDF and imported into the isolated QA database. Effective 17:15 Dhaka, the VAT-inclusive 22K price was ৳17,370 per gram. The normal importer and board verifier produced four records. No dated price belongs in frontend configuration. [Reviewed notice](https://www.bajus.org/storage/files/shares/Gold%20Price/2-Dec-2026%20V2.pdf)
- The gold and currency view joins completed gold/USD and USD/BDT observations on exact dates. All three indices start at 100 on the first shared day. The BDT index multiplies the two factors. The breakdown separates the gold move, FX move and interaction. The scenario handoff carries the observed changes and dates into a hypothetical calculation at today's available metal value.
- The independent broad dollar comparison uses the Federal Reserve Board H.10 nominal index (DTWEXBGS). Its daily dates have a publication lag. The scheduler claims one refresh per day through the existing database reservation and reconciles a trailing 420-day window. Failed downloads preserve stored data. No extra Gold-API calls or FRED key are required. The rolling Pearson coefficient uses the last 30 or 90 paired returns ending at the selected observation within the displayed period. It requires one more price than returns, eligible gaps of at most four calendar days, and nonzero variance in both series. [Series and source attribution](https://fred.stlouisfed.org/series/DTWEXBGS)
- Calendar returns use the previous month's last observation where available. Best and lowest months require both endpoints within four calendar days of month-end and an ended calendar month. Partial months retain their observed coverage. Local cells count dated revisions. Historical premiums use actual notice prices and same-date BDT metal references adjusted for purity. Daily references can differ from intraday publication prices.
- Investment Time Machine opens with the shared-date comparison. Jewellery Studio itemizes additional tax and workmanship on purchase, or a quoted deduction on resale. Both Wealth drafts carry the underlying metal valuation.

### Local review checkpoints

| Area | Review finding and verified change | Rating |
| --- | --- | --- |
| Hero and market strip | Replaced the previous cutout with the supplied tiger artwork. Desktop WebP is 74,300 bytes and the compact crop is 31,802 bytes. Local and international prices share purity and weight, with verification beside the notice. | 9/10 |
| Chart and historical relationships | Real gold and FX history reproduced the BDT return and the Lab scenario. A rapid second chart click initially failed. Reading the chart's time scale on click capture fixed selection and reset. The broad dollar view matched 247 dates on the inspected one-year window. | 9/10 |
| Discovery and Wealth | Historical month selection, inline investment results, optional benchmarks, itemized valuation and editable drafts were exercised. Sixteen ana at ৳10,000/g transferred ৳116,640 to both destination forms. | 9/10 |
| Mobile and accessibility | Ran 320, 360, 390, 430, 768, 1024, 1280 and 1440 CSS pixels in EN/BN and light/dark. Checked chart bounds, image loads, keyboard chart inspection and modal focus restoration. Narrow Bangla layouts still require scrolling to reach the plot. Physical screen-reader and low-end phone measurements are outstanding. | 8.5/10 |

### Reading prices and historical scenarios

- The hero shows the published BAJUS rate and international metal value for the selected purity per bhori. Local vs Global Gold explains the price difference and the VAT treatment recorded on the notice. Traditional gold has no fixed purity for a spot equivalent.
- The briefing uses the latest comparable metal and USD/BDT changes with their individual comparison dates. A stale quote cannot supply an observation for this strip.
- Compare Markets measures percentage change from the first shared date. Gold vs Dollar starts each line at 100. The date slider controls the readout, the currency contribution breakdown and the changes passed to the Lab. For gold and FX percentage changes G and F, the BDT return is G + F + G × F / 100. The three contributions are displayed in percentage points.
- Time Machine compares historical international gold, silver and USD/BDT in taka on shared dates. It is not the local jewellery rate. Presets appear only when every series covers that span. Each bar is today's value, and the marker is the starting amount.
- Jewellery Studio offers the metal value as an editable draft in Snapshot and Zakat. Workmanship, additional tax and resale deductions belong to the selected jewellery scenario.

### Release procedure

Use the existing deployment configuration for the database, Redis, public API URL, optional Gold-API key and BAJUS rights flag. This refinement uses the existing Global Markets tables. In an authorized Compose environment:

1. Build the release images with `docker compose build backend-api frontend`.
2. Run the existing migrations with `docker compose run --rm backend-migrate`.
3. Restart the application services with `docker compose up -d backend-api backend-scheduler frontend`.
4. Check the overview, broad-dollar comparison and authenticated sync health. On a new database the broad index appears after the first successful scheduled download. Import reviewed BAJUS notices separately via the existing operator procedure.

## Global Markets 2.2

The hero compares the selected local purity with world gold in taka. It links to the reviewed circular and keeps both input dates on the Friday fallback. Displayed per-bhori prices use whole taka. Valuation details and handoffs retain precision. The local comparison identifies VAT treatment and excludes workmanship and stones from the world estimate.

Market Insights uses plotted closes for line extrema and a dated day's high and low for candles. The editorial sentence and return chips use the same 7/30/90/365-day series. The BAJUS chart gives its earliest notice date. Silver can show its latest completed change in taka when its live change is unavailable. The chart groups date measurement and condenses source and coverage information. Gold & Dollar shows gold's return followed by the currency contribution on the changed gold value. Both add to the compounded BDT return.

Reviewed BAJUS imports accept an optional `metal` of `gold` (default) or `silver`. Each notice requires all four purities, the official PDF, effective date, BDT/gram unit and VAT treatment. The overview adds `silver_rates` using the same publication flag and verification expiry as gold. There is no automatic historical import. From the backend directory, run `python -m app.jobs.global_markets import-bajus-csv reviewed.csv` for reviewed notices. CSV headers are `metal,effective,source_url,unit,vat,22k,21k,18k,traditional`. The whole file is validated before writes. Each notice is one transaction and the batch can be retried.

The `global_markets_jewellery_presets` application configuration accepts a list with `kind` (making, exchange or buyback), `percent`, `as_of` and an official HTTPS `source_url`. The overview exposes the latest eligible entry per kind in `jewellery_presets` when publication is enabled. Leave the array empty until a dated policy and publication permission are confirmed. Local silver rates are used by the Zakat nisab and are not shown on this page. Buy and Sell show dated policy shortcuts when a reviewed preset is configured. The making-charge amount follows the metal value until manually edited. The BAJUS chart lists up to ten recent 22K entries, expanded from 768 px and collapsed on smaller displays. Market Insights compares the selected closing date with the highest close over 52 weeks only when all weeks have stored prices. The hero carries the leading recent development, and the personal valuation tools precede Investment Time Machine.

My Gold Value includes a collapsed world-gold scenario that shares the entered metal weight and purity. The scenario starts from the international metal estimate in BDT. Historical scenarios open it and prefill both price changes. Net worth and Zakat drafts continue to use the base metal valuation. Selecting a calendar month anchors the return chips to that month’s last stored price; missing comparison prices stay blank.

## Global Markets 2.3

The hero identifies verified BAJUS notices and keeps the weekend estimate status short. Local vs global and Data sources retain the dated references. The BAJUS selector shows the latest change per bhori and disables periods with duplicate notice coverage. Investment results display whole taka. Chart settings expand beneath the timeframe controls, and the valuation form uses the full Wealth workspace width on desktop.

The workspace shows current prices, then My Gold Value, then chart analysis and Time Machine. Phone layouts fold Market Insights statistics under the summary. Time Machine compares only gold, silver and US dollars. Provider links sit beside chart dates, and the BAJUS notice and VAT disclosures remain with their prices.

### Bangladesh gold history imports

The 2007–2026 and July–December 2026 research archives may be imported as third-party reference history, not as verified BAJUS notices. From the backend directory, run `python -m app.jobs.global_markets import-gold-history-csv docs/research/bajus-history/jul-dec-2026-candidates.csv` followed by the same command with `archive-candidates.csv`. Import the newer source first so it wins overlapping dates. The importer validates dates, positive rates and source hosts, skips missing values and entries with ambiguous same-day ordering, and can be retried without creating duplicates. It stores source URLs and reference quality in the existing price table. Official notices take precedence for the same date; reference entries cannot become the current verified quote or a valuation rate. Rates may contain source errors or gaps and have unspecified VAT treatment. Import is manual; check source rights before public distribution.
