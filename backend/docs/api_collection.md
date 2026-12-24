# Smart Stock API Collection

## Global Markets

All four GET endpoints use the standard `ApiResponse` envelope. Prices with decimal precision are JSON strings in the overview. Chart coordinates and percentages are numbers. Dates use ISO 8601. The examples project representative fields with `jq`. Current responses depend on local ingestion and exposure settings. [Calculations and operator guide](global_markets.md)

### GET /api/v1/global-markets/overview

Public aggregate of enabled benchmarks, last observation, freshness, native movement and short history. The four purity rows contain the official price, spot equivalent and difference where available. Unavailable amounts are null. A disabled BAJUS feed yields null official records. The overview cache lasts up to 60 seconds and expires before the earliest active validity deadline. When a comparable previous observation exists, `change_from_date` identifies the same-provider baseline for `change_pct`. A zero is an observed unchanged price and null means comparison is unavailable. Quotes expose `valid_until`, optional `last_close` and `close_date`, and local notices may expose `change_per_gram` from the preceding recorded notice.

```sh
curl -s "$API/api/v1/global-markets/overview" | jq '.data | {bhori_grams, bajus_public, first_market: (.assets[0] | {slug, currency, unit})}'
```

```json
{"bhori_grams":"11.664","bajus_public":false,"first_market":{"slug":"gold","currency":"USD","unit":"troy_oz"}}
```

### GET /api/v1/global-markets/history/{slug}

Public price series for `period=1w|1m|3m|6m|ytd|1y|all` (default `1m`). An optional `currency=USD|BDT` selects a supported display currency. Values default to the native unit. Each point includes its date, time, observation quality, optional official notice URL, price, and nullable OHLC, volume and observation-count SMA20/50/200. `indicators` includes its as-of date, calendar returns, range, RSI, volatility, trend, swing levels and pattern. For example, before any completed gold observations exist:

```sh
curl -s "$API/api/v1/global-markets/history/gold?period=1m&currency=BDT" | jq '.data | {asset,period,currency,points,carry_in,fx_missing}'
```

```json
{"asset":"gold","period":"1m","currency":"BDT","points":[],"carry_in":null,"fx_missing":0}
```

For a published BAJUS series use `bajus-22k`, `bajus-21k`, `bajus-18k` or `bajus-traditional`. `carry_in` is an actual earlier effective event. Unknown and disabled instruments return 404. Unsupported currency combinations and invalid parameters return 422.

Gold and silver points marked `reference` come from Frankfurter's blended daily metal rates. They carry a value and null OHLC/volume fields. A keyed Gold-API OHLC bar takes precedence for its date. The spot quote and its movement continue to use Gold-API data.

### GET /api/v1/global-markets/comparison/dsex

Public read-only DSEX price index observations from the preceding 365 calendar days. Each row has a date and positive index value. Only finalized DSE summaries with an OK quality flag and no suspicious prices qualify. The comparison uses shared dates across selected series. DSEX excludes dividends. Enabling this comparison can shorten both ends of the interval.

For BAJUS, the overview exposes `notice_pending`, `detected_notice_url` and `detected_notice_at` separately from the imported source and verification time. A later failed board check leaves the detected identity intact. Detected amounts remain internal until reviewed.

### GET /api/v1/global-markets/comparison/broad-dollar

Returns stored Federal Reserve Board H.10 nominal broad dollar index observations (DTWEXBGS) in ascending date order. Each entry in `data` has an ISO `date` and numeric index `value` (January 2006 = 100). Missing publication dates are omitted. An empty list means the scheduler has not stored a successful download. The endpoint reads the database and never contacts FRED. [Series and attribution](https://fred.stlouisfed.org/series/DTWEXBGS)

### GET /api/v1/global-markets/health

Admin authentication is required. The response lists each enabled feed, observation count, separate daily/sample/notice counts, latest OHLC day, source-date coverage, last attempt, last success, freshness, error and retry time. Example from a fresh installation:

```sh
curl -s -H "Authorization: Bearer $ADMIN_TOKEN" "$API/api/v1/global-markets/health" | jq '.data[0] | {asset,observations,freshness,last_error}'
```

```json
{"asset":"gold","observations":0,"freshness":"unavailable","last_error":null}
```

## Health

### GET /api/v1/health

**Description**
Liveness probe. Returns OK without checking external dependencies.

**Response**

```json
{
  "success": true,
  "message": "API is healthy",
  "data": { "status": "ok" }
}
```

---

### GET /api/v1/health/ready

**Description**
Readiness probe. Executes `SELECT 1` against PostgreSQL. Use for Docker health checks and uptime monitoring.

**Response**

```json
{
  "success": true,
  "message": "API is ready",
  "data": { "status": "ready" }
}
```

**Notes**

* Returns HTTP 500 if the database is unreachable.

---

## System

### GET /api/v1/system

**Description**
Returns the deployed backend release metadata (version, git commit, build time). Public, no authentication required.

**Response**

```json
{
  "success": true,
  "message": "System version",
  "data": {
    "version": "2026.06.18.3",
    "git_sha": "7e2a9d1",
    "build_time": "2026-06-18T16:30:00Z"
  }
}
```

**Notes**

* Values are baked into the backend image at `docker compose build` via `APP_VERSION`, `GIT_SHA`, and `BUILD_TIME`.
* `git_sha` is always a 7-character short SHA in public responses (never the full commit hash).
* For the frontend build, use `GET https://stockwealthbd.com/build-info.json` (same JSON shape, no API wrapper).
* Deploy scripts set metadata automatically; see `deploy/README.md`.

---

## Stocks

### GET /api/v1/stocks

**Description**
List stock master records for dropdowns, dashboards, watchlists, and other stock lookup flows.
Supports pagination plus filtering by exchange, active status, and partial symbol/name search.

**Path Params**

None

**Query Params**

* limit: number, default 50, min 1, max 500
* offset: number, default 0, min 0
* exchange: optional enum, one of `DSE`, `CSE`
* is_active: optional boolean
* search: optional string, min 1, max 120, partial match on symbol or name

**Response**

```json
{
  "success": true,
  "message": "Stocks retrieved",
  "data": [
    {
      "symbol": "GP",
      "name": "Grameenphone Ltd.",
      "exchange": "DSE",
      "sector": "Telecommunication",
      "category": "A",
      "isin": "BD0001GP0001",
      "listing_date": "2009-11-16",
      "lot_size": 1,
      "paid_up_capital": "13503000000.0000",
      "market_cap": "385000000000.0000",
      "is_active": true,
      "id": "8f8e3b52-2a27-4df8-8e76-c9eb6f61c123",
      "created_at": "2026-05-01T00:00:00Z",
      "updated_at": "2026-05-01T00:00:00Z"
    }
  ]
}
```

**Notes**

* Results are ordered by exchange, symbol, and id for stable pagination.
* `search` is intended for lightweight lookup and autocomplete; use exact lookup when exchange and symbol are known.

---

### GET /api/v1/stocks/search

**Description**
Search stock master records by partial symbol or company name.
Useful for autocomplete and user-facing search fields.
Results are ranked: exact symbol, symbol prefix, name prefix, then contains.
Quote fields are omitted by default so autocomplete stays fast; pass `include_quotes=true` only when the caller needs latest close on every match.

**Path Params**

None

**Query Params**

* q: required string, min 1, max 120
* limit: number, default 50, min 1, max 500
* offset: number, default 0, min 0
* exchange: optional enum, one of `DSE`, `CSE`
* is_active: optional boolean
* include_quotes: optional boolean, default `false` — when true, attaches `latest_price`, `latest_trade_date`, and `data_quality_flag`

**Response**

```json
{
  "success": true,
  "message": "Stocks matched",
  "data": [
    {
      "symbol": "GP",
      "name": "Grameenphone Ltd.",
      "exchange": "DSE",
      "sector": "Telecommunication",
      "category": "A",
      "isin": "BD0001GP0001",
      "listing_date": "2009-11-16",
      "lot_size": 1,
      "paid_up_capital": "13503000000.0000",
      "market_cap": "385000000000.0000",
      "is_active": true,
      "id": "8f8e3b52-2a27-4df8-8e76-c9eb6f61c123",
      "created_at": "2026-05-01T00:00:00Z",
      "updated_at": "2026-05-01T00:00:00Z",
      "latest_price": "262.5000",
      "latest_trade_date": "2026-08-06",
      "data_quality_flag": "OK"
    }
  ]
}
```

**Notes**

* Default responses keep quote fields null for speed (single master-table query).
* With `include_quotes=true`, quote fields are null when no daily price row exists; enrichment uses the newest `daily_prices` row per matched stock and does not recompute trading decisions.
* Prefer lean search for typeahead, then fetch `GET /stocks/{stock_id}/prices?limit=1` when a single selection needs a preview quote.

---

### GET /api/v1/stocks/active-symbols

**Description**
Return a lean index of active stock symbols for sitemap and SEO URL generation.
Does not include prices, fundamentals, or full `StockRead` payloads.

**Path Params**

None

**Query Params**

* exchange: optional enum, one of `DSE`, `CSE`

**Response**

```json
{
  "success": true,
  "message": "Active stock symbols retrieved",
  "data": [
    { "exchange": "DSE", "symbol": "GP" },
    { "exchange": "DSE", "symbol": "BATBC" }
  ]
}
```

**Notes**

* Only `is_active=true` stocks are returned.
* Ordered by exchange, symbol for stable output.
* Public; used by `frontend/app/sitemap.ts` at build/request time.

---

### GET /api/v1/stocks/lookup/{exchange}/{symbol}

**Description**
Fetch a stock by its natural market identifier: exchange plus symbol.
Use this when integrating market-data ingestion, signals, watchlists, or portfolio flows.

**Path Params**

* exchange: enum, one of `DSE`, `CSE`
* symbol: string, min 1, max 32

**Query Params**

None

**Response**

```json
{
  "success": true,
  "message": "Stock retrieved",
  "data": {
    "symbol": "GP",
    "name": "Grameenphone Ltd.",
    "exchange": "DSE",
    "sector": "Telecommunication",
    "category": "A",
    "isin": "BD0001GP0001",
    "listing_date": "2009-11-16",
    "lot_size": 1,
    "paid_up_capital": "13503000000.0000",
    "market_cap": "385000000000.0000",
    "is_active": true,
    "id": "8f8e3b52-2a27-4df8-8e76-c9eb6f61c123",
    "created_at": "2026-05-01T00:00:00Z",
    "updated_at": "2026-05-01T00:00:00Z"
  }
}
```

**Notes**

* Returns `404 NOT_FOUND` when no stock exists for the exchange and symbol.
* Symbol lookup is case-insensitive in the repository and creation normalizes symbols to uppercase.

---

### PATCH /api/v1/stocks/{stock_id}/details-fetch/toggle

**Description**
Toggle whether a stock is eligible for future stock-details ingestion. This is a
control-plane endpoint only; it does not run ingestion while the details source is
temporarily removed.

**Path Params**

* stock_id: UUID

**Response**

```json
{
  "success": true,
  "message": "Stock details sync enabled",
  "data": {
    "symbol": "EBL",
    "name": "Eastern Bank PLC",
    "exchange": "DSE",
    "is_active": true,
    "should_fetch_details": true,
    "id": "8f8e3b52-2a27-4df8-8e76-c9eb6f61c123",
    "created_at": "2026-05-01T00:00:00Z",
    "updated_at": "2026-05-03T00:00:00Z"
  }
}
```

---

### GET /api/v1/stocks/{stock_id}

**Description**
Fetch a stock master record by id.

**Path Params**

* stock_id: UUID

**Query Params**

None

**Response**

```json
{
  "success": true,
  "message": "Stock retrieved",
  "data": {
    "symbol": "GP",
    "name": "Grameenphone Ltd.",
    "exchange": "DSE",
    "sector": "Telecommunication",
    "category": "A",
    "isin": "BD0001GP0001",
    "listing_date": "2009-11-16",
    "lot_size": 1,
    "paid_up_capital": "13503000000.0000",
    "market_cap": "385000000000.0000",
    "is_active": true,
    "id": "8f8e3b52-2a27-4df8-8e76-c9eb6f61c123",
    "created_at": "2026-05-01T00:00:00Z",
    "updated_at": "2026-05-01T00:00:00Z"
  }
}
```

**Notes**

* Returns `404 NOT_FOUND` when the id does not exist.

---

### POST /api/v1/stocks

**Description**
Create a stock master record.
The service checks the natural key first and returns the existing stock when the same symbol and exchange already exist.

**Path Params**

None

**Query Params**

None

**Body**

```json
{
  "symbol": "gp",
  "name": "Grameenphone Ltd.",
  "exchange": "DSE",
  "sector": "Telecommunication",
  "category": "A",
  "isin": "bd0001gp0001",
  "listing_date": "2009-11-16",
  "lot_size": 1,
  "paid_up_capital": "13503000000.0000",
  "market_cap": "385000000000.0000",
  "is_active": true
}
```

**Response**

```json
{
  "success": true,
  "message": "Stock created",
  "data": {
    "symbol": "GP",
    "name": "Grameenphone Ltd.",
    "exchange": "DSE",
    "sector": "Telecommunication",
    "category": "A",
    "isin": "BD0001GP0001",
    "listing_date": "2009-11-16",
    "lot_size": 1,
    "paid_up_capital": "13503000000.0000",
    "market_cap": "385000000000.0000",
    "is_active": true,
    "id": "8f8e3b52-2a27-4df8-8e76-c9eb6f61c123",
    "created_at": "2026-05-01T00:00:00Z",
    "updated_at": "2026-05-01T00:00:00Z"
  }
}
```

**Notes**

* `symbol` and `isin` are normalized to uppercase.
* Empty optional text fields are stored as null.
* Duplicate symbol plus exchange returns the existing record with message `Stock already exists`.

---

### PATCH /api/v1/stocks/{stock_id}/active/toggle

**Description**
Toggle a stock between active and inactive without deleting the master record.
Inactive stocks can be hidden from dropdowns while preserving links to historical prices, indicators, and signals.

**Path Params**

* stock_id: UUID

**Query Params**

None

**Body**

None

**Response**

```json
{
  "success": true,
  "message": "Stock deactivated",
  "data": {
    "symbol": "GP",
    "name": "Grameenphone Ltd.",
    "exchange": "DSE",
    "sector": "Telecommunication",
    "category": "A",
    "isin": "BD0001GP0001",
    "listing_date": "2009-11-16",
    "lot_size": 1,
    "paid_up_capital": "13503000000.0000",
    "market_cap": "385000000000.0000",
    "is_active": false,
    "id": "8f8e3b52-2a27-4df8-8e76-c9eb6f61c123",
    "created_at": "2026-05-01T00:00:00Z",
    "updated_at": "2026-05-01T00:05:00Z"
  }
}
```

**Notes**

* Returns `404 NOT_FOUND` when the id does not exist.
* The repository updates the boolean value atomically by setting it to the opposite of the current value.

---

## Market Data

### GET /api/v1/market/freshness

**Description**
Return snapshot timing and session metadata so the frontend can show last/next update, delay disclaimer, and market status without hardcoding Dhaka session bounds.

**Query Params**

* exchange: optional enum, one of `DSE`, `CSE` (default `DSE`)

**Response**

```json
{
  "success": true,
  "message": "Market freshness retrieved",
  "data": {
    "exchange": "DSE",
    "trade_date": "2026-06-11",
    "last_synced_at": "2026-06-11T14:45:00+06:00",
    "decision_session_date": "2026-06-10",
    "live_data_as_of": "2026-06-11T14:45:00+06:00",
    "is_live_session": true,
    "next_sync_at": "2026-06-11T15:00:00+06:00",
    "snapshot_interval_minutes": 15,
    "market_sync_interval_seconds": 900,
    "dashboard_cache_ttl_seconds": 600,
    "expected_delay_minutes": 15,
    "market_open_time": "10:00",
    "market_close_time": "15:00",
    "market_status": "OPEN",
    "freshness_label": "Snapshot prices; updates about every 15 minutes"
  }
}
```

**Notes**

* `last_synced_at` is `max(daily_prices.updated_at)` for the latest trade date with rows.
* `decision_session_date` is the latest explicitly finalized DSEX session and is the only date used by canonical decisions, regime, caches, snapshots, and replay.
* `live_data_as_of` is populated when a newer provisional row exists; `is_live_session=true` means that live row is intentionally excluded from canonical EOD analysis.
* `next_sync_at` is present only when `market_status` is `PRE_OPEN` or `OPEN`; otherwise `null`.
* `expected_delay_minutes` matches `snapshot_interval_minutes` by default (max staleness between scheduled snapshots).
* `market_sync_interval_seconds` is `snapshot_interval_minutes * 60`.
* `dashboard_cache_ttl_seconds` is `max(60, min(600, market_sync_interval_seconds))` — shared TTL for dashboard Redis cache and frontend TanStack Query `staleTime`.
* `market_status`: `PRE_OPEN` | `OPEN` | `POST_CLOSE` | `HOLIDAY`.
* Snapshot prices remain visible during the session, but are explicitly provisional until the after-close daily path finalizes the DSEX session.

---

## Market Dashboard

Trader `/dashboard` section endpoints. Optional Redis cache — see [market_dashboard.md](market_dashboard.md).

### GET /api/v1/dashboard/overview

**Description**
Return DSEX index snapshot, recent market summaries, listed stock count, and session trade date for the dashboard pulse header.

**Query Params**

* exchange: optional enum, one of `DSE`, `CSE` (default `DSE`)

**Response**

```json
{
  "success": true,
  "message": "Dashboard overview retrieved",
  "data": {
    "exchange": "DSE",
    "session_trade_date": "2026-06-17",
    "listed_stock_count": 398,
    "dsex_index": { "...": "DsexIndexSnapshotRead — same shape as GET /market/index/dsex" },
    "summaries": [{ "...": "DailyMarketSummaryRead[] — recent rows for turnover/volume context" }]
  }
}
```

**Notes**

* Cached in Redis when `REDIS_URL` is set; TTL matches `dashboard_cache_ttl_seconds`.
* Invalidated on successful `sync_market_snapshot`.

---

### GET /api/v1/dashboard/movers

**Description**
Return session-eligible gainers, losers, turnover leaders, and volume leaders from latest daily prices.

**Query Params**

* exchange: optional enum, one of `DSE`, `CSE` (default `DSE`)

**Response**

```json
{
  "success": true,
  "message": "Dashboard movers retrieved",
  "data": {
    "session_trade_date": "2026-06-17",
    "gainers": [],
    "losers": [],
    "turnover_leaders": [],
    "volume_leaders": []
  }
}
```

**Notes**

* Eligibility mirrors `market_mover_rules.is_eligible_session_mover`.
* Default limit per list: 10 (`DASHBOARD_MARKET_MOVERS_LIMIT`).

---

### GET /api/v1/dashboard/sectors

**Description**
Return session sector leaders and top gainer for the dashboard pulse leaders widget.

**Query Params**

* exchange: optional enum (default `DSE`)

**Response**

```json
{
  "success": true,
  "message": "Dashboard sectors retrieved",
  "data": {
    "session_trade_date": "2026-06-17",
    "sectors": [{ "name": "Bank", "change_percent": "1.25", "stock_count": 12 }],
    "top_gainer": { "symbol": "BRACBANK", "name": "BRAC Bank", "change_percent": "4.50" }
  }
}
```

---

### GET /api/v1/dashboard/market-alerts

**Description**
Return timeline-style market alerts (data quality, top decision highlight, scan summary).

---

### GET /api/v1/dashboard/stocks-in-focus

**Description**
Return ranked actionable signals from bounded price windows and the trader decision engine.

**Notes**

* Universe limit: 500 stocks × 90-day window.
* Feed limit: 8 (`DASHBOARD_SIGNAL_FEED_LIMIT`).

---

### GET /api/v1/dashboard/heatmap

**Description**
Return institutional heatmap tiles (latest daily prices, sorted by size/liquidity).

---

### GET /api/v1/dashboard/market-sentiment

**Description**
Return market mood, deterministic insight blocks, signal count, and turnover context.

---

### GET /api/v1/market/universe-rows

**Description**
Return the shared `ScoredUniverseRow` list for Explorer, Scanner, Signals, and
Watchlist. Serves from Redis
`universe:scored:{exchange}:{strategy_version}:{threshold_version}:{input_schema_version}:{decision_taxonomy_version}`
on cache hit. This is the
preferred list endpoint — do not use `GET /market/price-windows` on trader UI
paths.

Each row has an additive `eligibility` object: status/reason codes, exchange
session identity, valid/traded coverage, quality counts, robust-turnover
provenance, and corporate-action resolution. Existing row fields remain
readable. The compact decision keeps its legacy fields and adds directional
evidence strength, data reliability, trading risk, contextual holder/non-holder
actions, authoritative constraints, and an explicit primary reason. Pulse focus
ranking uses only `ELIGIBLE` rows. Each decision also carries an additive
`canonical` object with strategy/threshold/taxonomy, session dates,
`shared_decision_id`, content-derived `data_revision`, `event_revision`, and
`input_hash`, explicit replay limitations, result semantics, and the canonical
primary reason.
Each row also carries an additive `scanner` object. Its versioned condition
matches include factual reasons and deterministic server ranks, so Scanner does
not duplicate liquidity or technical thresholds in the browser.

**Query Params**

* exchange: optional enum (default `DSE`)

**Response**

```json
{
  "success": true,
  "message": "Universe rows retrieved",
  "data": {
    "meta": {
      "exchange": "DSE",
      "listed_stock_count": 392,
      "session_trade_date": "2026-06-17",
      "decision_session_date": "2026-06-17",
      "live_data_as_of": "2026-06-18T06:30:00Z",
      "is_live_session": true,
      "strategy_version": "trading-intelligence-v2",
      "threshold_version": "trading-thresholds-v3",
      "input_schema_version": "trading-input-v2",
      "decision_taxonomy_version": "v2",
      "source_last_synced_at": "2026-06-17T15:01:00Z",
      "payload_revision": "a25f...9d10",
      "scanner_version": "scanner-conditions-v1"
    },
    "rows": []
  }
}
```

`session_trade_date` remains a compatibility alias for `decision_session_date`.
The canonical source revision is bound to that completed date; live sync metadata
is reported separately and cannot invalidate or rewrite the completed decision.

---

### GET /api/v1/market/pulse

**Description**
Return the curated Market Pulse briefing: hero attention summary, focus stocks, conditional insight, change timeline, and market alerts. Pulse Score, focus labels, triggers, and ranking are computed server-side from current-session `ELIGIBLE` market-universe rows. The response includes additive candidate coverage and score-version metadata. Monitor candidates are disjoint from focus.

**Related tiered endpoints**

* `GET /api/v1/market/pulse/summary` — hero, focus stocks, alerts (cached in a key versioned by strategy, thresholds, input schema, Pulse score, and decision taxonomy)
* `GET /api/v1/market/pulse/briefing` — narrative briefing blocks only

**Query Params**

* exchange: optional enum, one of `DSE`, `CSE` (default `DSE`)
* display_name: optional string, max 160 chars — used for greeting personalization
* previous_snapshot: optional URL-encoded JSON string — prior client snapshot for change detection. Additive `score_version` and `decision_taxonomy_version` identify comparable Pulse values/actions; absent or older versions are accepted but do not drive deltas.

**Response**

```json
{
  "success": true,
  "message": "Market pulse retrieved",
  "data": {
    "hero": {
      "greeting": "Good morning, Junayed",
      "attention_headline": "5 stocks deserve attention today.",
      "attention_subline": "2 entered focus recently.",
      "last_updated_label": "10:35 AM",
      "relative_updated_label": "Updated 8 minutes ago",
      "session_label": "OPEN",
      "focus_count": 5,
      "recent_focus_count": 2
    },
    "since_last_visit": {
      "visible": true,
      "new_changes_count": 3,
      "new_focus_count": 2,
      "new_alerts_count": 1,
      "summary_label": "3 new changes · 2 new focus stocks · 1 new market alert"
    },
    "focus_stocks": [],
    "monitor_candidates": [],
    "today_insight": null,
    "changes": [],
    "alerts": [],
    "empty_state": "none",
    "empty_message": null,
    "data_quality_note": null,
    "coverage": {
      "score_version": "pulse-attention-v2",
      "decision_taxonomy_version": "v2",
      "session_trade_date": "2026-06-17",
      "universe_candidate_count": 392,
      "eligible_candidate_count": 284,
      "excluded_candidate_count": 108
    }
  }
}
```

**Notes**

* Focus labels: `Potential Buy Setup`, `Momentum Building`, `Volume Breakout`, `Watch Closely`, `Signal Upgrade`. `New BUY Setup` is accepted only as a legacy value.
* `briefing.opportunity_score.history` contains up to five contiguous, finalized comparable session scores in oldest-to-current order. `previous_session` and `trend_label` require two points; `weekly_average` requires five. These fields remain empty/null until matching server-side snapshots are available.
* `briefing.money_flow` retains its compatibility field names, declares `semantics: "SECTOR_PRICE_CHANGE"`, and contains observed sector price leaders/laggards only. A missing positive or negative side is returned as an empty array.
* See `backend/docs/market_pulse.md` for Pulse Score methodology and module architecture.

---

### GET /api/v1/market/latest-prices

**Description**
Return the latest available daily OHLCV row for each active stock, optionally filtered by exchange. This endpoint is intended for frontend dashboard, scanner, signal center, and stock explorer workflows so the UI does not need to fan out into one price request per stock.

**Query Params**

* limit: number, default 50, min 1, max 500
* offset: number, default 0, min 0
* exchange: optional enum, one of `DSE`, `CSE`

**Response**

```json
{
  "success": true,
  "message": "Latest market prices retrieved",
  "data": [
    {
      "stock": {
        "symbol": "RENATA",
        "name": "Renata PLC",
        "exchange": "DSE",
        "sector": "Pharmaceuticals",
        "category": "A",
        "isin": null,
        "listing_date": "1979-01-01",
        "lot_size": null,
        "paid_up_capital": "1146.9600",
        "market_cap": "14583.7620",
        "is_active": true,
        "should_fetch_details": false,
        "id": "d469bea4-3089-47ef-9d1e-9a32c4409e96",
        "created_at": "2026-05-03T11:50:53.916Z",
        "updated_at": "2026-05-04T19:46:27.143Z"
      },
      "price": {
        "stock_id": "d469bea4-3089-47ef-9d1e-9a32c4409e96",
        "trade_date": "2026-05-10",
        "open_price": "22.8000",
        "high_price": "24.3000",
        "low_price": "22.8000",
        "close_price": "24.2000",
        "adjusted_close_price": null,
        "previous_close_price": "22.8000",
        "price_change": "1.4000",
        "price_change_percent": "6.1404",
        "day_range": "1.5000",
        "day_range_percent": "6.5789",
        "vwap": "23.5400",
        "volume": 368700,
        "trade_count": 0,
        "turnover": "8679180.0000",
        "source": "AMARSTOCK_API",
        "data_quality_flag": "OK",
        "id": "30e7d280-0b42-44c2-8f42-a8c9b0ff5c91",
        "created_at": "2026-05-10T15:00:00Z",
        "updated_at": "2026-05-10T15:00:00Z"
      }
    }
  ]
}
```

**Notes**

* Only active stocks with at least one `daily_prices` row are returned.
* Results are ordered by exchange, symbol, and id for stable pagination.
* Use `GET /api/v1/stocks/{stock_id}/prices` for full historical chart windows.

---

### GET /api/v1/market/price-windows

**Description**
Return each active stock with a recent daily OHLCV window, optionally filtered by exchange. This supports market-wide scanners, signals, and dashboard analytics that need RSI, moving averages, volume averages, and trend context without issuing one historical price request per stock.

**Query Params**

* limit: number, default 50, min 1, max 500
* offset: number, default 0, min 0
* exchange: optional enum, one of `DSE`, `CSE`
* price_window_limit: number, default 90, min 1, max 260

**Response**

```json
{
  "success": true,
  "message": "Market price windows retrieved",
  "data": [
    {
      "stock": {
        "symbol": "RENATA",
        "name": "Renata PLC",
        "exchange": "DSE",
        "sector": "Pharmaceuticals",
        "category": "A",
        "isin": null,
        "listing_date": "1979-01-01",
        "lot_size": null,
        "paid_up_capital": "1146.9600",
        "market_cap": "14583.7620",
        "is_active": true,
        "should_fetch_details": false,
        "id": "d469bea4-3089-47ef-9d1e-9a32c4409e96",
        "created_at": "2026-05-03T11:50:53.916Z",
        "updated_at": "2026-05-04T19:46:27.143Z"
      },
      "prices": [
        {
          "stock_id": "d469bea4-3089-47ef-9d1e-9a32c4409e96",
          "trade_date": "2026-05-10",
          "open_price": "22.8000",
          "high_price": "24.3000",
          "low_price": "22.8000",
          "close_price": "24.2000",
          "adjusted_close_price": null,
          "previous_close_price": "22.8000",
          "price_change": "1.4000",
          "price_change_percent": "6.1404",
          "day_range": "1.5000",
          "day_range_percent": "6.5789",
          "vwap": "23.5400",
          "volume": 368700,
          "trade_count": 0,
          "turnover": "8679180.0000",
          "source": "AMARSTOCK_API",
          "data_quality_flag": "OK",
          "id": "30e7d280-0b42-44c2-8f42-a8c9b0ff5c91",
          "created_at": "2026-05-10T15:00:00Z",
          "updated_at": "2026-05-10T15:00:00Z"
        }
      ],
      "trader_decision": {
        "recommendation": "BUY",
        "confidence": 71,
        "confidence_semantics": "HEURISTIC_EVIDENCE",
        "reason": "Uptrend with favorable opportunity and acceptable reward potential.",
        "opportunity_score": 68,
        "risk_label": "LOW"
      }
    }
  ]
}
```

**Notes**

* Only active stocks with available `daily_prices` rows are returned.
* Prices inside each stock window are newest first.
* `trader_decision` is projected from the current canonical universe. This endpoint does not run a separate decision calculation.
* The frontend can sort ascending before chart or indicator derivation.

---

### GET /api/v1/stocks/{stock_id}/prices

**Description**
List daily OHLCV rows for a stock. Supports pagination plus optional filters for trade-date range, source, and data quality.

**Path Params**

* stock_id: UUID

**Query Params**

* limit: number, default 50, min 1, max 500
* offset: number, default 0, min 0
* start_date: optional date, `YYYY-MM-DD`
* end_date: optional date, `YYYY-MM-DD`
* data_quality_flag: optional enum, one of `OK`, `PARTIAL`, `SUSPICIOUS`
* source: optional string, min 1, max 80

**Response**

```json
{
  "success": true,
  "message": "Daily prices retrieved",
  "data": [
    {
      "stock_id": "8f8e3b52-2a27-4df8-8e76-c9eb6f61c123",
      "trade_date": "2026-04-30",
      "open_price": "285.0000",
      "high_price": "292.0000",
      "low_price": "283.5000",
      "close_price": "290.0000",
      "adjusted_close_price": null,
      "previous_close_price": "284.0000",
      "price_change": "6.0000",
      "price_change_percent": "2.1127",
      "day_range": "8.5000",
      "day_range_percent": "2.9982",
      "vwap": "289.5000",
      "volume": 125000,
      "trade_count": 745,
      "turnover": "36187500.0000",
      "source": "DSE",
      "data_quality_flag": "OK",
      "id": "30e7d280-0b42-44c2-8f42-a8c9b0ff5c91",
      "created_at": "2026-05-01T00:00:00Z",
      "updated_at": "2026-05-01T00:00:00Z"
    }
  ]
}
```

**Notes**

* Returns `404 NOT_FOUND` when the stock id does not exist.
* Results are ordered by newest trade date first, then id for stable pagination.

---

### POST /api/v1/stocks/{stock_id}/prices

**Description**
Create one daily OHLCV row for a stock. Requires `ADMIN` or `SUPER_ADMIN` bearer authentication. The service computes price change, percentage change, day range, turnover fallback, and VWAP before persistence, advances canonical generation identity, and schedules the shared rebuild.

**Path Params**

* stock_id: UUID

**Query Params**

None

**Body**

```json
{
  "stock_id": "8f8e3b52-2a27-4df8-8e76-c9eb6f61c123",
  "trade_date": "2026-04-30",
  "open_price": "285.0000",
  "high_price": "292.0000",
  "low_price": "283.5000",
  "close_price": "290.0000",
  "adjusted_close_price": null,
  "previous_close_price": "284.0000",
  "volume": 125000,
  "trade_count": 745,
  "turnover": "36187500.0000",
  "turnover_provenance": "REPORTED",
  "source": "DSE",
  "data_quality_flag": "OK"
}
```

**Response**

```json
{
  "success": true,
  "message": "Daily price created",
  "data": {
    "stock_id": "8f8e3b52-2a27-4df8-8e76-c9eb6f61c123",
    "trade_date": "2026-04-30",
    "open_price": "285.0000",
    "high_price": "292.0000",
    "low_price": "283.5000",
    "close_price": "290.0000",
    "adjusted_close_price": null,
    "previous_close_price": "284.0000",
    "price_change": "6.0000",
    "price_change_percent": "2.1127",
    "day_range": "8.5000",
    "day_range_percent": "2.9982",
    "vwap": "289.5000",
    "volume": 125000,
    "trade_count": 745,
    "turnover": "36187500.0000",
    "turnover_provenance": "REPORTED",
    "source": "DSE",
    "data_quality_flag": "OK",
    "id": "30e7d280-0b42-44c2-8f42-a8c9b0ff5c91",
    "created_at": "2026-05-01T00:00:00Z",
    "updated_at": "2026-05-01T00:00:00Z"
  }
}
```

**Notes**

* Duplicate `stock_id + trade_date` returns the existing row with message `Daily price already exists` and republishes decision-input identity so a prior failed invalidation can be retried safely.
* Missing previous close is allowed, but the stored row is marked `PARTIAL` when no earlier close can be found.

---

### POST /api/v1/market-data/ingestion/daily-prices

**Description**
Run daily price ingestion for a trade date using the **DSE day-end archive** source (`DseMarketDataSource`). Requires `ADMIN` or `SUPER_ADMIN` bearer authentication. Suitable for historical backfill when `trade_date` is a past session day. A successful decision-input change publishes a new generation revision before the canonical rebuild.

**Path Params**

None

**Query Params**

* trade_date: required date, `YYYY-MM-DD`
* exchange: optional enum, one of `DSE`, `CSE`, default `DSE`

**Body**

None

**CLI equivalent**

* `python -m app.jobs.backfill_daily_prices --date YYYY-MM-DD` (insert-only by default)
* `python -m app.jobs.backfill_daily_prices --from YYYY-MM-DD --to YYYY-MM-DD`

**Response**

```json
{
  "success": true,
  "message": "Daily prices ingested",
  "data": {
    "exchange": "DSE",
    "trade_date": "2026-04-30",
    "source": "AMARSTOCK",
    "fetched_count": 392,
    "created_count": 388,
    "skipped_existing_count": 0,
    "skipped_unknown_symbol_count": 2,
    "suspicious_count": 0,
    "post_news_upserted": 120,
    "post_news_skipped": 3,
    "post_latest_price_trade_fields_patched": 350,
    "post_latest_price_trade_rows_missing": 10,
    "post_news_error": null,
    "post_latest_price_patch_error": null
  }
}
```

**Notes**

* Requires an authenticated `ADMIN` or `SUPER_ADMIN` user.
* `suspicious_count` reflects validation-source close mismatches when validation runs.
* `post_*` fields summarize additive AmarStock News and LatestPrice trade-stat steps; error fields are set when the subsection fails after primary ingestion already committed.
* Advanced retry, logging policy, and anomaly detection are intentionally not included yet.

---

### GET /api/v1/market/summaries

**Description**
List daily exchange or index-level market summaries for dashboard overview screens.

**Path Params**

None

**Query Params**

* limit: number, default 50, min 1, max 500
* offset: number, default 0, min 0
* exchange: optional enum, one of `DSE`, `CSE`

**Response**

```json
{
  "success": true,
  "message": "Daily market summaries retrieved",
  "data": [
    {
      "exchange": "DSE",
      "trade_date": "2026-04-30",
      "index_name": "DSEX",
      "index_close": "5430.2500",
      "index_change": "22.1500",
      "index_change_percent": "0.4096",
      "total_volume": 125000000,
      "total_turnover": "4850000000.0000",
      "total_trades": 158000,
      "advancing_issues": 172,
      "declining_issues": 121,
      "unchanged_issues": 79,
      "market_cap": "7100000000000.0000",
      "source": "DSE",
      "data_quality_flag": "OK",
      "id": "89d580f2-b703-4f7c-a2af-7d3d48c76b0f",
      "created_at": "2026-05-01T00:00:00Z",
      "updated_at": "2026-05-01T00:00:00Z"
    }
  ]
}
```

---

### POST /api/v1/market/summaries

**Description**
Create one daily market summary row. Requires `ADMIN` or `SUPER_ADMIN` bearer authentication. Duplicate exchange, trade date, and index name returns the existing summary. The mutation advances decision-input generation identity because summaries feed regime calculation.

**Path Params**

None

**Query Params**

None

**Body**

```json
{
  "exchange": "DSE",
  "trade_date": "2026-04-30",
  "index_name": "DSEX",
  "index_close": "5430.2500",
  "index_change": "22.1500",
  "index_change_percent": "0.4096",
  "total_volume": 125000000,
  "total_turnover": "4850000000.0000",
  "total_trades": 158000,
  "advancing_issues": 172,
  "declining_issues": 121,
  "unchanged_issues": 79,
  "market_cap": "7100000000000.0000",
  "source": "DSE",
  "data_quality_flag": "OK"
}
```

**Response**

```json
{
  "success": true,
  "message": "Daily market summary created",
  "data": {
    "exchange": "DSE",
    "trade_date": "2026-04-30",
    "index_name": "DSEX",
    "index_close": "5430.2500",
    "index_change": "22.1500",
    "index_change_percent": "0.4096",
    "total_volume": 125000000,
    "total_turnover": "4850000000.0000",
    "total_trades": 158000,
    "advancing_issues": 172,
    "declining_issues": 121,
    "unchanged_issues": 79,
    "market_cap": "7100000000000.0000",
    "source": "DSE",
    "data_quality_flag": "OK",
    "id": "89d580f2-b703-4f7c-a2af-7d3d48c76b0f",
    "created_at": "2026-05-01T00:00:00Z",
    "updated_at": "2026-05-01T00:00:00Z"
  }
}
```

---

### POST /api/v1/stock-details/sync

**Description**
Run API-only AmarStock stock details ingestion for eligible active stocks. Requires `ADMIN` or `SUPER_ADMIN` bearer authentication. Historical OHLCV or relevant event changes advance canonical generation identity; profile-only presentation updates do not. Request body **`scope`** defaults to `full`. Use `stocks` for stocks-table-only fill-empty work.

**Body**

```json
{
  "exchange": "DSE",
  "symbols": ["EBL"],
  "limit": 20,
  "offset": 0,
  "historical_window_days": 180,
  "force": false,
  "trigger_type": "MANUAL",
  "scope": "full"
}
```

**Response**

```json
{
  "success": true,
  "message": "Stock details synced",
  "data": {
    "exchange": "DSE",
    "scope": "full",
    "source": "AMARSTOCK_API",
    "requested_count": 1,
    "selected_count": 1,
    "synced_count": 1,
    "partial_count": 0,
    "failed_count": 0,
    "skipped_count": 0,
    "stock_profile_count": 1,
    "daily_price_count": 90,
    "metric_count": 25,
    "valuation_count": 1,
    "shareholding_count": 1,
    "event_count": 2,
    "latest_price_profile_fill_count": 1,
    "latest_price_shareholding_count": 1,
    "latest_price_valuation_count": 1
  }
}
```

---

### GET /api/v1/stock-details/{exchange}/{symbol}/workspace

**Description**
Page aggregate / read model for the public stock details page (`StockWorkspaceRead`): `StockRead`, OHLCV window (chart series), full `decision_support`, fundamentals, valuation context, dividend intelligence, and backend-resolved `display_metrics` (live P/E, P/B, earnings yield, scaled market cap). This is **not** the Stock Entity itself — it is a composed projection over the Stock domain.

Cached in Redis with versioned key `stock-workspace:core:{exchange}:{symbol}:live-{latest_trade_date}:generation-{market_sync_id}:decision-{decision_session_date}:{strategy_version}:{threshold_version}:{input_schema_version}:{decision_taxonomy_version}`. The workspace price boundary and canonical decision use the same generation; a mid-request generation change returns updating/503 rather than mixed data.

**Lazy section endpoints**

* `GET .../workspace/patterns` — patterns + breakout (`stock-workspace:patterns:...`)
* `GET .../workspace/events` — ownership, valuation, timeline (`stock-workspace:events:...`)
* `GET .../sector-context` — sector comparative context (separate key)

**Path Params**

* exchange: `DSE` or `CSE`
* symbol: stock ticker, for example `ACMEPL`

**Response**

```json
{
  "success": true,
  "message": "Stock workspace retrieved",
  "data": {
    "stock": {},
    "prices": [],
    "latest_trade_date": "2026-06-17",
    "decision_support": {},
    "fundamentals_snapshot": {
      "metrics": [
        {
          "metric_code": "EPS",
          "label": "EPS",
          "value": 4.5,
          "as_of_date": "2024-12-31",
          "fiscal_year": 2024
        }
      ],
      "latest_fiscal_year": 2024,
      "latest_as_of_date": "2024-12-31"
    },
    "display_metrics": {
      "current_price": 120.0,
      "pe_ratio": 14.4,
      "pb_ratio": 1.44,
      "earnings_yield": 6.94,
      "market_cap": 7920.0,
      "marked_to_latest_price": true,
      "pe_helper": "Marked to latest price",
      "as_of_trade_date": "2026-06-17"
    }
  }
}
```

---

### GET /api/v1/stock-details/{exchange}/{symbol}/decision-support

**Description**
Return trader decision-support for one stock symbol. The current action, `shared_decision_id`, `input_hash`, decision date and strategy identity are selected from the canonical universe row for `market_sync_id`. Patterns, explanations, ownership, valuation and events are detail-only enrichment and cannot redefine the current action.

No AI/LLM is used. All scores, recommendations, warnings, pattern detections, and trade-plan levels are formula-based.

The response adds `canonical_decision` and `technical_snapshot`. The canonical
object contains the same identity and core action fields exposed by universe
rows for the same stock/session/version; existing `decision`, `opportunity`,
`risk`, and trade-plan fields remain compatible.

**Path Params**

* exchange: `DSE` or `CSE`
* symbol: stock ticker, for example `ACMEPL`

**Response**

```json
{
  "success": true,
  "message": "Stock decision support retrieved",
  "data": {
    "stock_id": "8f8e3b52-2a27-4df8-8e76-c9eb6f61c123",
    "symbol": "ACMEPL",
    "exchange": "DSE",
    "decision_session_date": "2026-06-17",
    "live_data_as_of": "2026-06-18T06:30:00Z",
    "is_live_session": true,
    "decision": {
      "recommendation": "BUY",
      "internal_action": "BUY",
      "display_action": "POTENTIAL_BUY",
      "decision_taxonomy_version": "v2",
      "confidence": 68,
      "confidence_semantics": "HEURISTIC_EVIDENCE",
      "evidence_strength": 68,
      "evidence_strength_semantics": "HEURISTIC_DIRECTIONAL_EVIDENCE",
      "stance": "CONSTRUCTIVE",
      "non_holder_action": "BUY",
      "holder_action": "HOLD",
      "entry_condition": "Enter only after a completed close above 126.50 with confirming volume.",
      "primary_reason_code": "near_resistance",
      "primary_reason": "The setup is constructive near resistance; wait for a confirmed price break.",
      "canonical": {
        "strategy_version": "trading-intelligence-v2",
        "threshold_version": "trading-thresholds-v3",
        "action_taxonomy": "TRADER_DECISION_V2",
        "decision_taxonomy_version": "v2",
        "internal_action": "BUY",
        "display_action": "POTENTIAL_BUY",
        "as_of_date": "2026-06-17",
        "previous_session_date": "2026-06-16",
        "shared_decision_id": "d6b5cf4f-37f7-5740-9918-a47ca49176fb",
        "input_schema_version": "trading-input-v2",
        "data_revision": "8c23...a440",
        "event_revision": "2f41...7d19",
        "input_hash": "9ab1...fe03",
        "replay_status": "IDENTIFIED_WITH_LIMITATIONS",
        "replay_limitations": [
          "RAW_INPUT_ROWS_NOT_ARCHIVED_IN_DECISION_SNAPSHOT",
          "EFFECTIVE_DATED_STATUS_CATEGORY_CIRCUIT_HISTORY_INCOMPLETE"
        ],
        "opportunity_quality": "STRONG",
        "entry_readiness": "CONDITIONAL",
        "entry_timing": "BREAKOUT",
        "entry_condition": "Enter only after a completed close above 126.50 with confirming volume.",
        "blocker_codes": [],
        "regime_score": 64,
        "regime_label": "BULLISH",
        "regime_phase": "HEALTHY",
        "regime_confidence": 100
      },
      "constraints": [
        {
          "code": "near_resistance",
          "title": "Near resistance",
          "kind": "DOWNGRADE",
          "reason": "Price is near resistance without a current break event.",
          "is_critical": false
        }
      ],
      "reasoning": [
        "Trend context: uptrend.",
        "Directional evidence: bullish (bullish 74, bearish 26).",
        "The setup is constructive near resistance; wait for a confirmed price break."
      ]
    },
    "opportunity": {
      "score": 58,
      "quality": "STRONG",
      "components": [
        {
          "key": "trend",
          "label": "Trend",
          "score": 82,
          "weight": 0.28,
          "explanation": "Price is in an uptrend above moving averages."
        }
      ]
    },
    "risk": {
      "score": 25,
      "label": "LOW",
      "score_semantics": "LEGACY_COMPOSITE_RISK",
      "components": []
    },
    "directional_evidence": {
      "direction": "BULLISH",
      "bullish_score": 74,
      "bearish_score": 26,
      "coverage_percent": 100,
      "score_semantics": "HEURISTIC_DIRECTIONAL_EVIDENCE",
      "components": []
    },
    "data_reliability": {
      "score": 85,
      "label": "HIGH",
      "reason_codes": ["raw_unadjusted_analytical_series"],
      "explanation": "Deterministic input reliability reflects freshness, history coverage, source quality, row validity, and corporate-action resolution.",
      "score_semantics": "DETERMINISTIC_INPUT_RELIABILITY"
    },
    "trading_risk": {
      "score": 27,
      "label": "LOW",
      "components": [],
      "score_semantics": "HEURISTIC_TRADING_RISK"
    },
    "price_position": {
      "current_price": 26.1,
      "distance_to_support_percent": 15.5,
      "distance_to_resistance_percent": 1.5,
      "above_sma20_percent": 8.8,
      "above_ema20_percent": 8.2
    },
    "trade_plan": {
      "entry_zone_low": 25.84,
      "entry_zone_high": 26.23,
      "stop_loss": 24.5,
      "target_low": 29.0,
      "target_high": 30.0,
      "risk_reward_ratio": 1.42,
      "explanation": "Entry, structural stop, and target references form a valid conditional scenario.",
      "status": "VALID_ENTRY_PLAN",
      "reasons": [],
      "entry_readiness": "CONDITIONAL",
      "entry_timing": "BREAKOUT",
      "preferred_entry_zone_low": 25.84,
      "preferred_entry_zone_high": 26.23,
      "invalidation_price": 24.5,
      "condition_text": "Enter only after a completed-session close confirms the trigger with acceptable participation.",
      "expiry_sessions": 10,
      "trigger_price": 25.84,
      "confirmation_rule": "Completed-session close above trigger with volume at or above its baseline.",
      "management_mode": "ATR_PROJECTION",
      "trailing_rule": null,
      "reassessment_sessions": null,
      "partial_profit_price": null
    },
    "liquidity": {
      "label": "STRONG",
      "average_volume": 4600000,
      "latest_volume_ratio": 1.8,
      "volume_consistency_score": 85,
      "average_turnover": 120000000,
      "median_turnover": 118000000,
      "turnover_observation_count": 20,
      "turnover_provenance": "REPORTED",
      "traded_session_ratio": 0.96,
      "explanation": "Median traded-session turnover is deep for the observed window."
    },
    "eligibility": {
      "status": "ELIGIBLE",
      "reason_codes": [],
      "exchange_session_date": "2026-06-02",
      "latest_trade_date": "2026-06-02",
      "missed_session_count": 0,
      "valid_ohlcv_row_count": 90,
      "invalid_ohlcv_row_count": 0,
      "traded_session_count": 88,
      "zero_volume_session_count": 2,
      "traded_session_ratio": 0.9778,
      "quality_ok_count": 50,
      "quality_partial_count": 0,
      "quality_suspicious_count": 0,
      "median_turnover": 118000000,
      "turnover_observation_count": 20,
      "turnover_provenance": "REPORTED",
      "analytical_price_basis": "RAW_UNADJUSTED",
      "corporate_action_status": "NONE"
    },
    "warnings": [
      {
        "code": "near_resistance",
        "title": "Near resistance",
        "message": "Price is close to recent resistance; upside may need a breakout.",
        "severity": "WARNING"
      }
    ],
    "data_freshness": {
      "latest_trade_date": "2026-06-02",
      "ohlcv_row_count": 112,
      "is_stale": false,
      "is_sparse": false,
      "missing_fields": [],
      "data_quality": "OK",
      "source_summary": "Computed from stored daily_prices and stock master profile."
    },
    "support": 22.6,
    "resistance": 26.5,
    "trend": "UPTREND",
    "patterns": [],
    "primary_pattern": null,
    "breakout": {
      "probability": 43,
      "evidence_score": 43,
      "score_semantics": "HEURISTIC_BREAKOUT_EVIDENCE",
      "factors": [],
      "breakout_level": 26.5,
      "confirmation_level": 26.77,
      "projected_target": 27.83,
      "explanation": "Breakout evidence score combines volume, trend, resistance proximity, and confirmed pattern context."
    },
    "ownership": null,
    "valuation": null,
    "events": []
  }
}
```

**Notes**

* Returns `404` when the stock is not found or when no OHLCV rows exist for deterministic evaluation.
* `confidence`, pattern `confidence`, and breakout `probability` remain readable compatibility fields. Current consumers use the additive semantics fields plus `pattern_match_score` / `evidence_score`; none of these point scores is a calibrated probability.
* `confidence` is now the compatibility alias of `evidence_strength`. Data reliability, liquidity/tradability, and trading risk are separate fields and do not share that score.
* `stance`, `non_holder_action`, and `holder_action` remove the former HOLD/WAIT/SELL ambiguity without removing `recommendation`.
* `constraints` are computed before the action. `primary_reason` is stored separately and is the source of compact-list `reason`.
* Phase 2 adds typed `opportunity_quality`, `entry_readiness`, `entry_timing`, and ordered `blocker_codes`. Phase 3 adds `internal_action`, `display_action`, `entry_condition`, and `decision_taxonomy_version=v2`; public consumers render the display action while legacy recommendation values remain readable.
* A fresh internal `BUY` requires strong completed-session quality plus `trade_plan.status=VALID_ENTRY_PLAN` and a meaningful condition/invalidation. `WATCH_ONLY` and `UNAVAILABLE` plans cannot be bypassed by a breakout or regime flag.
* Missing/invalid overhead resistance remains target-less. Only the narrow completed-breakout continuation policy may be valid there, using `TRAILING` management and no claimed fixed risk/reward; other cases stay `WATCH_ONLY`.
* Frontend consumers should treat this endpoint as optional enrichment. If it fails, the existing chart, technical summary, fundamentals, and insight sidebar should continue to render from stock lookup and daily prices.
* Formula weights and thresholds are documented in `backend/docs/stock_decision_support.md`.

---

### GET /api/v1/stock-details/sync-jobs/{job_id}

**Description**
Return one stock details sync job with status, attempts, error, source URL, and parser/API diagnostics stored in metadata.

---

## Signals

### GET /api/v1/signals/decisions/latest

**Description**
Return the latest shared trader decision per active stock. This is the preferred list endpoint for signal center, scanner, and dashboard action feeds. It uses the same engine as `trader_decision` on price windows and the stock workspace decision rail.

**Query Params**

* limit: number, default 50, min 1, max 500
* offset: number, default 0, min 0
* exchange: optional enum, one of `DSE`, `CSE`
* price_window_limit: number, default 90, min 1, max 260

**Response**

```json
{
  "success": true,
  "message": "Latest trader decisions retrieved",
  "data": [
    {
      "stock": {
        "symbol": "RENATA",
        "name": "Renata PLC",
        "exchange": "DSE",
        "id": "d469bea4-3089-47ef-9d1e-9a32c4409e96"
      },
      "decision": {
        "recommendation": "BUY",
        "internal_action": "BUY",
        "display_action": "POTENTIAL_BUY",
        "decision_taxonomy_version": "v2",
        "confidence": 71,
        "confidence_semantics": "HEURISTIC_EVIDENCE",
        "evidence_strength": 71,
        "stance": "BULLISH",
        "non_holder_action": "BUY",
        "holder_action": "HOLD",
        "entry_timing": "BREAKOUT",
        "entry_condition": "Enter only after a completed close above the trigger with confirming volume.",
        "primary_reason_code": "bullish_setup_valid_entry",
        "primary_reason": "Uptrend and directional evidence align with a valid entry plan.",
        "reason": "Uptrend and directional evidence align with a valid entry plan.",
        "opportunity_score": 68,
        "risk_label": "LOW",
        "data_reliability": {
          "score": 85,
          "label": "HIGH",
          "reason_codes": ["raw_unadjusted_price_series"],
          "explanation": "The series is usable, with raw-price limitations disclosed.",
          "score_semantics": "DETERMINISTIC_INPUT_RELIABILITY"
        },
        "trading_risk": {
          "score": 27,
          "label": "LOW",
          "components": [],
          "score_semantics": "HEURISTIC_TRADING_RISK"
        },
        "constraints": []
      },
      "latest_trade_date": "2026-05-10"
    }
  ]
}
```

**Notes**

* `recommendation` remains the internal `BUY` / `HOLD` / `WAIT` / `SELL` compatibility field. Trader-facing screens use `display_action`: `POTENTIAL_BUY`, `WAIT`, or `SELL`.
* Compatibility confidence/evidence strength is returned on a `0..100` integer scale and is not calibrated probability.
* See `backend/docs/signals.md` and `backend/docs/stock_decision_support.md`.

---

### GET /api/v1/signals/latest

**Description**
Return the latest active persisted trading signal per stock from the
`trading_signals` table. Terminal UI does not use this endpoint for action
badges; prefer `GET /signals/decisions/latest` or `trader_decision` on universe
rows. Legacy records remain readable, and canonical identity fields are
additive/nullable.

**Query Params**

* limit: number, default 50, min 1, max 500
* offset: number, default 0, min 0

**Response**

```json
{
  "success": true,
  "message": "Latest active signals retrieved",
  "data": [
    {
      "stock_id": "8f8e3b52-2a27-4df8-8e76-c9eb6f61c123",
      "trade_date": "2026-05-10",
      "signal_type": "BUY",
      "confidence": "0.7200",
      "momentum_score": "0.6800",
      "trend_score": "0.7000",
      "volume_score": "0.8200",
      "risk_score": "0.2500",
      "reason": "Volume confirms positive trend continuation.",
      "strategy_name": "deterministic-v1",
      "strategy_version": "trading-intelligence-v2",
      "threshold_version": "trading-thresholds-v3",
      "action_taxonomy": "TRADER_RECOMMENDATION_V1",
      "canonical_recommendation": "BUY",
      "signal_as_of": "2026-05-10",
      "calculated_at": "2026-05-10T15:00:00Z",
      "shared_decision_id": "d6b5cf4f-37f7-5740-9918-a47ca49176fb",
      "components": {},
      "metadata": {},
      "is_active": true,
      "id": "30e7d280-0b42-44c2-8f42-a8c9b0ff5c91",
      "created_at": "2026-05-10T15:00:00Z",
      "updated_at": "2026-05-10T15:00:00Z"
    }
  ]
}
```

**Notes**

* Only active signal rows are considered.
* At most one signal is returned per stock.
* Ordering is stable by newest trade date, stock id, strategy name, and signal id.
* Persisted rows never override the canonical action.
* A prior row is comparable only when all identity fields are present, versions
  and action taxonomy match, and `signal_as_of` is the canonical
  `previous_session_date`; unversioned legacy rows are not comparable.

---

## Watchlist

All watchlist routes require authentication (`get_current_user`). One implicit watchlist per user; table `user_watchlist`.

### GET /api/v1/watchlist/items

**Description**
List the authenticated user's watchlist rows with optional market enrichment.

**Query Params**

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `holding_only` | boolean | `false` | When `true`, only rows with `is_holding = true` |
| `limit` | int | `50` | Page size (1–500) |
| `offset` | int | `0` | Page offset |

**Response**

```json
{
  "success": true,
  "message": "Watchlist items retrieved",
  "data": [
    {
      "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      "user_id": "f1e2d3c4-b5a6-9780-1234-567890abcdef",
      "stock_id": "30e7d280-0b42-44c2-8f42-a8c9b0ff5c91",
      "stock_symbol": "GP",
      "is_holding": true,
      "quantity": "2000.0000",
      "buy_price": "250.0000",
      "note": "Waiting for breakout.",
      "created_at": "2026-01-18T10:00:00Z",
      "updated_at": "2026-06-04T10:00:00Z",
      "unrealized_gain_percent": "4.80",
      "has_note": true,
      "watching_days": 47,
      "watching_label": "Watching for 47 days",
      "current_price": "262.0000",
      "decision_source": "CANONICAL_UNIVERSE",
      "contextual_action": "HOLD",
      "trader_decision": {
        "recommendation": "BUY",
        "internal_action": "BUY",
        "display_action": "POTENTIAL_BUY",
        "decision_taxonomy_version": "v2",
        "confidence": 72,
        "confidence_semantics": "HEURISTIC_EVIDENCE",
        "reason": "Momentum and trend align with acceptable risk.",
        "opportunity_score": 68,
        "risk_label": "MEDIUM",
        "entry_timing": "BREAKOUT",
        "entry_condition": "Enter only after a completed close above the trigger with confirming volume."
      }
    }
  ]
}
```

**Notes**

* Ordering: `is_holding DESC`, then `created_at DESC`.
* `unrealized_gain_percent` is computed server-side from latest close and `buy_price`.
* Market enrichment is projected from the canonical universe row. Holding rows
  receive the holder display mapping (`HOLD`, `WAIT`, or `SELL`); non-holding
  rows receive the generic public `display_action` (`POTENTIAL_BUY`, `WAIT`, or
  `SELL`). The shared cached row remains user-independent.
* If the universe cache is unavailable, decision/technical fields are omitted,
  `decision_source` is `UNAVAILABLE`, and `contextual_action` fails closed to
  `WAIT`; the watchlist does not recompute a parallel result.

### GET /api/v1/watchlist/summary

**Description**
Return total watchlisted count and total holdings count.

**Response**

```json
{
  "success": true,
  "message": "Watchlist summary retrieved",
  "data": {
    "total_watchlisted": 12,
    "total_holdings": 3
  }
}
```

### POST /api/v1/watchlist/items

**Description**
Add a stock to the watchlist. Returns the existing row if already present.

**Body**

```json
{
  "stock_id": "30e7d280-0b42-44c2-8f42-a8c9b0ff5c91"
}
```

### PATCH /api/v1/watchlist/items/{stock_id}

**Description**
Update holding flag, current quantity, average buy price, and/or personal note.
Used by the portfolio **Add holding** modal to create or update one consolidated current position per stock (no lots / transactions).

**Body**

```json
{
  "is_holding": true,
  "quantity": 2000,
  "buy_price": 250,
  "note": "Accumulate below 245."
}
```

**Notes**

* Setting `is_holding` to `false` clears quantity and average buy price.
* Quantity and average buy price require `is_holding = true`.
* Re-saving an existing holding updates the same watchlist row; it does not create a duplicate.
* After success, clients should invalidate the `watchlist` and `portfolio` TanStack query roots.

### DELETE /api/v1/watchlist/items/{stock_id}

**Description**
Remove a stock from the watchlist.

### POST /api/v1/watchlist/items/{stock_id}/toggle

**Description**
Primary star-toggle endpoint. Removes the row if it exists; otherwise adds it. No client-side state check required.

**Response**

```json
{
  "success": true,
  "message": "Stock added to watchlist",
  "data": {
    "added": true,
    "is_watchlisted": true,
    "item": {
      "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      "stock_id": "30e7d280-0b42-44c2-8f42-a8c9b0ff5c91",
      "stock_symbol": "GP",
      "is_holding": false,
      "has_note": false,
      "watching_label": "Added today"
    }
  }
}
```

When removed, `item` is `null` and `added` is `false`.

---

## Portfolio

All portfolio routes require authentication. The module exposes one current-position workspace per user and does not persist portfolio aggregates or history.

### GET /api/v1/portfolio/workspace

**Description**

Returns the authenticated user's holdings-first current-position intelligence workspace. It combines the user's existing watchlist rows with the already-published canonical scored universe, latest-positive fallback prices, stock metadata, and relevant current events. The request never recomputes trading decisions.

The Watchlist to Review cards consume each suggestion's `display_quote`, the same price/change/date/status projection used by Explorer, Scanner and Stock Details. `meta.decision_session_date` and `meta.decision_status` separately describe the finalized decision used to select those suggestions. The portfolio's holding valuation fields retain their existing accounting basis.

**Query Params**

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `exchange` | `DSE` or `CSE` | `DSE` | Limits holdings and non-held candidates to one exchange |

**Response shape**

```json
{
  "success": true,
  "message": "Portfolio workspace retrieved",
  "data": {
    "meta": {
      "exchange": "DSE",
      "published_market_date": "2026-07-20",
      "live_data_as_of": null,
      "data_state": "FINALIZED",
      "is_provisional": false,
      "total_watchlisted": 8,
      "holding_count": 3,
      "valued_holding_count": 2,
      "costed_holding_count": 2
    },
    "pulse": {
      "known_current_value": "350000.00",
      "current_value_is_complete": false,
      "known_invested_amount": "320000.00",
      "invested_amount_is_complete": false,
      "known_unrealized_gain_amount": "30000.00",
      "known_unrealized_gain_percent": "9.38",
      "unrealized_gain_is_complete": false,
      "estimated_daily_change_amount": "4200.00",
      "estimated_daily_change_percent": "1.22",
      "daily_change_is_complete": false,
      "holding_count": 3,
      "valued_holding_count": 2
    },
    "attention": [],
    "holdings": [],
    "watchlist_items": [
      {
        "stock_id": "uuid",
        "is_holding": true,
        "quantity": "100.0000",
        "average_buy_price": "250.0000"
      }
    ],
    "shape": {
      "position_exposure": [],
      "sector_exposure": [],
      "action_groups": [],
      "largest_holding": null,
      "strongest_position": null,
      "weakest_position": null,
      "best_daily_contributor": null,
      "worst_daily_contributor": null
    },
    "watchlist_to_review": []
  }
}
```

`holdings` remains the calculated holding-only collection. `watchlist_items` is
the authenticated user's complete current watchlist and is intended for the
unified portfolio table: each item includes `is_holding`, current market and
decision fields, and holding calculations when applicable. Watchlist-only rows
do not gain portfolio amounts until they are marked as holdings.

**Notes**

* Quantities, prices, money, and percentages are Decimal strings.
* `average_buy_price` maps the watchlist's existing `buy_price` into portfolio terminology.
* Each holding contains one localized-client semantic `what_next_code`, price-quality state, current calculations, canonical holder action/trend/risk, and drawer evidence.
* Missing inputs reduce the relevant coverage flags instead of hiding a holding or presenting unknown totals as complete.
* Non-held suggestions are limited to five rows with a meaningful canonical action, scanner, event, or caution reason.
* Response header is `Cache-Control: private, no-store` and the payload must never enter a shared cache.

See `backend/docs/portfolio.md` for calculation, completeness, privacy, and scope rules.

### GET /api/v1/portfolio/news-timeline

Returns announcement history for the authenticated user's owned shares on the selected exchange. The server resolves `user_watchlist.is_holding`, reads `market_events`, selects the latest eligible notice revision, and deduplicates, searches, and filters before paginating. Watchlist-only rows are excluded. The shared query also supports single-stock and market scopes for future adapters.

| Param | Default | Description |
|-------|---------|-------------|
| `exchange` | `DSE` | Exchange for holdings and notices |
| `range` | `recent` | `recent` (30 calendar days), `90d`, or `all` |
| `tag` | omitted | Comma-separated categories matched with OR: `q1`, `q2`, `q3`, `dividend`, `agm`, `record_date`, `meetings`, `trading`, `rating`, `nav`, or `other`. `record_date` matches explicitly titled Record Date notices and notices with a verified scheduled record date. A quarter selection searches all available dates. Omit to show the standard feed. |
| `q` | omitted | Up to 80 characters, matched case-insensitively against ticker, headline, and stored notice text |
| `ticker` | omitted | Exact symbol from the user's owned shares. Combines with date, category, and text search. |
| `cursor` | omitted | Opaque `next_cursor` from the prior page for the same scope, date window, and filters. Start from the first page if the cursor is rejected with 422. |
| `limit` | `12` | Page size from 1–30 |

The response includes `status` (`AVAILABLE` or `NO_HOLDINGS`), `range_start`, `range_end`, `items`, and a nullable `next_cursor`. Results are newest first. Routine NAV updates are available through `tag=nav`. Each item contains `id`, stock and source identifiers, `title`, the nullable stored `body`, `category`, and nullable `quarter`. Dates use the Bangladesh calendar. `date_basis` distinguishes `PUBLICATION` from `RECORDED_DATE`. `published_at` is null unless supported by a verified source timestamp. `scheduled_events` contains any explicit event dates extracted from that notice, including multiple event types per notice. `source_url` is nullable and the page links to the exchange archive when the source has no direct link. Responses use `Cache-Control: private, no-store`.

### GET /api/v1/portfolio/upcoming-events

Returns announced events for owned shares from today through 13 calendar days ahead in Asia/Dhaka, ordered by date, ticker, and kind. Event dates come from typed corporate actions, dividends, or explicit dates parsed from canonical notices. Parsed events are projected on demand and can carry a notice ID, recorded or published date basis, original text, and source link. The response reports `latest_recorded_date` and differentiates an empty available schedule, no holdings, and unavailable coverage. Known events can still be returned with unavailable coverage when the bulletin is stale. Responses use `Cache-Control: private, no-store`.

---

## Preferences

All preference routes require authentication (`Authorization: Bearer <access_token>`).
The current API intentionally exposes only the canonical onboarding key
`dashboard_sidebar_guide`; it is not a generic user-preference endpoint.

### GET /api/v1/preferences/dashboard-sidebar-guide

**Description**
Return the authenticated user's saved dashboard sidebar guide state. A user who
has not yet completed or dismissed the guide receives `state: null`.

**Response**

```json
{
  "success": true,
  "message": "Dashboard sidebar guide preference retrieved",
  "data": {
    "key": "dashboard_sidebar_guide",
    "state": null,
    "updated_at": null
  }
}
```

### PUT /api/v1/preferences/dashboard-sidebar-guide

**Description**
Create or replace the authenticated user's dashboard sidebar guide state.

**Body**

```json
{
  "state": "COMPLETED"
}
```

`state` must be `COMPLETED` or `DISMISSED`.

**Response**

```json
{
  "success": true,
  "message": "Dashboard sidebar guide preference saved",
  "data": {
    "key": "dashboard_sidebar_guide",
    "state": "COMPLETED",
    "updated_at": "2026-07-10T02:50:00Z"
  }
}
```

### GET /api/v1/preferences/dashboard-mobile-guide

**Description**
Return the authenticated user's saved mobile dashboard introduction state. A user who
has not yet completed or dismissed the intro receives `state: null`.

**Response**

```json
{
  "success": true,
  "message": "Dashboard mobile guide preference retrieved",
  "data": {
    "key": "dashboard_mobile_intro",
    "state": null,
    "updated_at": null
  }
}
```

### PUT /api/v1/preferences/dashboard-mobile-guide

**Description**
Create or replace the authenticated user's mobile dashboard introduction state.

**Body**

```json
{
  "state": "COMPLETED"
}
```

`state` must be `COMPLETED` or `DISMISSED`.

**Response**

```json
{
  "success": true,
  "message": "Dashboard mobile guide preference saved",
  "data": {
    "key": "dashboard_mobile_intro",
    "state": "COMPLETED",
    "updated_at": "2026-07-10T02:50:00Z"
  }
}
```

---

## Authentication

Authentication routes live under `/api/v1/auth`. Middleware parses Bearer JWTs into `request.state.user`; only routes that depend on `get_current_user` require authentication (including all `/api/v1/watchlist/*` routes).

### POST /api/v1/auth/register

**Description**
Create an unverified password account and send an email verification link.

**Body**

```json
{
  "email": "trader@example.com",
  "password": "strong-password",
  "display_name": "Trader",
  "mobile_number": "+15551234567",
  "gender": "prefer_not_to_say",
  "address": "123 Market Street",
  "profile_pic_url": "https://example.com/avatar.png"
}
```

Optional profile fields: `mobile_number`, `gender` (`male` | `female` | `other` | `prefer_not_to_say`), `address`, `profile_pic_url`.

**Response**

```json
{
  "success": true,
  "message": "Registration created",
  "data": {
    "detail": "Registration created. Please verify your email before logging in."
  }
}
```

### POST /api/v1/auth/verify-email

**Description**
Consume an email verification token and set `email_verified_at`.

**Body**

```json
{ "token": "verification-token" }
```

### POST /api/v1/auth/resend-verification

**Description**
Request another verification email. The response is generic to avoid account enumeration.

**Body**

```json
{ "email": "trader@example.com" }
```

### POST /api/v1/auth/login

**Description**
Authenticate a verified password account.

**Body**

```json
{
  "email": "trader@example.com",
  "password": "strong-password"
}
```

**Response**

```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "access_token": "jwt",
    "refresh_token": "opaque-refresh-token",
    "token_type": "bearer",
    "expires_in": 900
  }
}
```

### POST /api/v1/auth/refresh

**Description**
Rotate a refresh token and issue a new access token.

**Body**

```json
{ "refresh_token": "opaque-refresh-token" }
```

### POST /api/v1/auth/logout

**Description**
Revoke the supplied refresh token. No access token is required.

**Body**

```json
{ "refresh_token": "opaque-refresh-token" }
```

### GET /api/v1/auth/me

**Description**
Return the current authenticated user. Requires `Authorization: Bearer <access_token>`.

**Response**

```json
{
  "success": true,
  "message": "Current user retrieved",
  "data": {
    "id": "4a2e2f2a-89b2-48d3-a7cf-87df113c41b6",
    "email": "trader@example.com",
    "display_name": "Trader",
    "mobile_number": "+15551234567",
    "gender": "prefer_not_to_say",
    "address": "123 Market Street",
    "profile_pic_url": "https://example.com/avatar.png",
    "is_active": true,
    "has_password": true,
    "email_verified_at": "2026-06-04T12:00:00Z",
    "created_at": "2026-06-04T12:00:00Z",
    "updated_at": "2026-06-04T12:00:00Z"
  }
}
```

### PATCH /api/v1/auth/me

**Description**
Update optional profile fields for the authenticated user. Requires `Authorization: Bearer <access_token>`.

**Body**

```json
{
  "display_name": "Trader Pro",
  "mobile_number": "+15551234567",
  "gender": "other",
  "address": "456 Exchange Avenue",
  "profile_pic_url": "https://example.com/new-avatar.png"
}
```

All fields are optional. Send only the fields you want to change.

### PATCH /api/v1/auth/change-password

**Description**
Change the authenticated user's password and revoke existing refresh tokens. Requires an existing password (`has_password: true` on `/auth/me`).

**Body**

```json
{
  "current_password": "old-password",
  "new_password": "new-strong-password"
}
```

### PATCH /api/v1/auth/set-password

**Description**
Set a password for OAuth-only accounts that do not yet have one (`has_password: false` on `/auth/me`). Revokes existing refresh tokens. After success, the user can sign in with email/password or their linked social provider.

**Body**

```json
{
  "new_password": "new-strong-password"
}
```

### POST /api/v1/auth/google

**Description**
Verify a Google ID token with `google-auth`, create or link the user, mark email verified, and return the standard token pair.

**Body**

```json
{ "id_token": "google-id-token" }
```

### POST /api/v1/auth/facebook

**Description**
Optional provider endpoint. When Facebook app settings are configured, validates a Meta access token and returns the standard token pair.

**Body**

```json
{ "access_token": "facebook-access-token" }
```

---

## Admin Panel

All admin routes require `ADMIN` or `SUPER_ADMIN`. High-impact routes require `SUPER_ADMIN`.

### GET /api/v1/admin/dashboard

**Description**
Returns a no-store operational overview. Market health comes from the newest LIVE market
generation, newest finalized DSEX summary, and stock-details sync records—not generic job
execution timestamps. Price-quality and missing-price counts are scoped to the newest published
market date.

**Response**

```json
{
  "success": true,
  "message": "Admin dashboard retrieved",
  "data": {
    "users": {
      "total_users": 120,
      "active_users": 116,
      "inactive_users": 4,
      "deleted_users": 2,
      "admin_users": 3,
      "super_admin_users": 1
    },
    "scheduler": {
      "liveness": {
        "component_name": "backend-scheduler",
        "state": "ONLINE",
        "reason": "The persisted heartbeat is within the two-minute liveness window.",
        "last_heartbeat_at": "2026-08-06T10:29:30+06:00",
        "heartbeat_age_seconds": 30
      },
      "configuration": {
        "market_snapshot_scheduler_enabled": true,
        "daily_market_sync_scheduler_enabled": true,
        "stock_details_sync_scheduler_enabled": true,
        "queue_poll_seconds": 10,
        "stock_details_sync_time": "15:35",
        "stock_details_sync_batch_size": 50
      },
      "next_runs": {
        "market_snapshot_at": "2026-08-06T10:45:00+06:00",
        "daily_market_sync_at": "2026-08-06T15:15:00+06:00",
        "stock_details_sync_at": "2026-08-06T15:35:00+06:00"
      }
    },
    "data_health": {
      "market_data_health": {
        "state": "CURRENT",
        "reason": "Snapshot and finalized DSEX data cover the latest known session.",
        "last_successful_at": "2026-08-06T10:25:00+06:00"
      },
      "market_snapshot_health": {
        "state": "CURRENT",
        "reason": "The latest LIVE generation is within two snapshot intervals.",
        "last_successful_at": "2026-08-06T10:25:00+06:00"
      },
      "market_session_health": {
        "state": "CURRENT",
        "reason": "The latest DSEX session is finalized for the published market date.",
        "last_successful_at": "2026-08-06T15:18:00+06:00"
      },
      "latest_market_generation": {
        "trade_date": "2026-08-06",
        "sync_id": "dse-20260806-1025",
        "source": "AMARSTOCK_MARKET_MSGPACK",
        "source_last_synced_at": "2026-08-06T10:25:00+06:00",
        "published_at": "2026-08-06T10:25:04+06:00",
        "fetched_count": 400,
        "accepted_count": 392,
        "suspicious_count": 2
      },
      "latest_market_session": {
        "trade_date": "2026-08-06",
        "source": "AMARSTOCK_INDEX_API",
        "updated_at": "2026-08-06T15:18:00+06:00",
        "is_finalized": true
      },
      "stock_details": {
        "health": {
          "state": "DELAYED",
          "reason": "12 eligible stocks are due for stock-details sync.",
          "last_successful_at": "2026-08-04T14:05:00+06:00"
        },
        "latest_status": "PARTIAL",
        "latest_source": "AMARSTOCK_API",
        "due_count": 12,
        "completed_count": 280,
        "failed_count": 3
      },
      "failed_jobs_count": 1,
      "suspicious_prices_count": 2,
      "expected_no_trade_count": 9,
      "active_stocks_without_latest_price": 7,
      "latest_price_trade_date": "2026-08-06"
    },
    "email_campaign_health": {
      "queued_count": 0,
      "running_count": 0,
      "failed_count": 0,
      "last_sent_at": null
    },
    "recent_job_executions": []
  }
}
```

**Notes**

- Requires `ADMIN` or `SUPER_ADMIN`.
- Health states are `CURRENT`, `DELAYED`, `STALE`, or `MISSING` and describe data only.
- Expected no-trade/zero-OHLC placeholders are not missing-price rows.
- Scheduler liveness is separate: `ONLINE` at heartbeat age ≤120 seconds, `OFFLINE` when older,
  and `UNKNOWN` when absent. Enabled configuration alone never implies liveness.

### GET /api/v1/admin/users

List/search users. Query params: `search`, `is_active`, `role`, `include_deleted`, `limit`, `offset`.

### GET /api/v1/admin/users/{user_id}

Get one user.

### GET /api/v1/admin/users/{user_id}/sessions

List `user_sessions` login/session history for a user.

### PATCH /api/v1/admin/users/{user_id}/active

Activate/deactivate a user.

### PATCH /api/v1/admin/users/{user_id}/role

Update role (`SUPER_ADMIN` only).

### DELETE /api/v1/admin/users/{user_id}

Soft delete user (`deleted_at`, `deleted_by_user_id`) (`SUPER_ADMIN` only).

### POST /api/v1/admin/users/{user_id}/revoke-sessions

Revoke refresh tokens and mark user sessions revoked.

### GET /api/v1/admin/configuration

List safe runtime operational settings with environment/database source metadata.

### PUT /api/v1/admin/configuration/{setting_key}

Update one safe runtime setting (`SUPER_ADMIN` only).

### GET /api/v1/admin/tax-planner/config

Get active tax planner configuration for admin editing (`ADMIN` read).

### PUT /api/v1/admin/tax-planner/config

Replace scalar tax configuration: display metadata, thresholds, rebate, and minimum tax amounts (`SUPER_ADMIN`).

### PUT /api/v1/admin/tax-planner/slabs

Replace progressive tax slabs (`SUPER_ADMIN`). Validates exactly one allowance slab and unique sort order.

### GET /api/v1/admin/tax-planner/investment-categories

List global investment categories (`ADMIN` read).

### PUT /api/v1/admin/tax-planner/investment-categories

Bulk replace category labels, sort order, and enabled flags (`SUPER_ADMIN`).

### GET /api/v1/admin/jobs/executions

List `system_job_executions`. Optional filters:

- `job_type`
- `status` (includes `PENDING`, `RUNNING`, and terminal `SKIPPED`)
- `trigger_source`
- `date_from` / `date_to` (`YYYY-MM-DD`, interpreted in Asia/Dhaka)
- `limit` / `offset`

### GET /api/v1/admin/jobs/executions/{execution_id}

Get one execution record.

### POST /api/v1/admin/jobs/trigger

**Description**
Enqueue one durable operational job (`SUPER_ADMIN` only). Returns HTTP `202` immediately with a
`PENDING` execution. The admin UI offers Market Snapshot, Daily Close/News/Finalization, and Stock
Details Batch (20). If equivalent work is already `PENDING` or `RUNNING`, the existing execution
is returned with `deduplicated=true`.

**Body**

```json
{
  "job_type": "STOCK_DETAILS_SYNC",
  "metadata": {
    "exchange": "DSE",
    "limit": 20,
    "scope": "full"
  }
}
```

**Response**

HTTP `202 Accepted`

```json
{
  "success": true,
  "message": "Job queued",
  "data": {
    "execution": {
      "id": "68ec3e1b-52f6-4f48-9f95-8cb79fb92b70",
      "job_type": "STOCK_DETAILS_SYNC",
      "job_name": "Stock Details Batch (20)",
      "dedupe_key": "stock_details_sync:93ab...",
      "status": "PENDING",
      "trigger_source": "MANUAL",
      "triggered_by_user_id": "f3e82970-8cf7-42a7-9631-b310b7168fa8",
      "started_at": null,
      "completed_at": null,
      "duration_ms": null,
      "attempt_count": 0,
      "error_message": null,
      "metadata_json": {
        "exchange": "DSE",
        "limit": 20,
        "offset": 0,
        "force": false,
        "scope": "full"
      },
      "created_at": "2026-08-06T10:30:00Z",
      "updated_at": "2026-08-06T10:30:00Z"
    },
    "deduplicated": false
  }
}
```

**Notes**

- The queue runner writes terminal output under `execution.metadata_json.result`.
- A source-session mismatch becomes terminal `SKIPPED`; its result contains
  `session_skipped=true` and `session_skip_reason`.
- Failed rows include sanitized `error_message` and structured `metadata_json.error`.
- Read routes remain `ADMIN`/`SUPER_ADMIN`; trigger remains `SUPER_ADMIN`.

### GET /api/v1/admin/email-campaigns

List email campaigns.

### POST /api/v1/admin/email-campaigns

Create a draft campaign.

### POST /api/v1/admin/email-campaigns/{campaign_id}/queue

Snapshot recipients into `email_campaign_recipients` and mark campaign `QUEUED`.

### GET /api/v1/admin/email-campaigns/{campaign_id}/recipients

List snapshotted campaign recipients and delivery status.

---

## Wealth Workspace

### POST /api/v1/wealth/tools/{tool_slug}/calculate

**Description**
Public educational scenario calculation for wealth tools. No persistence.

**Path Params**

* tool_slug: one of `fdr`, `dps`, `compound-growth`, `investment-evaluation`, `emi`, `cagr`, `retirement`

**Body**

```json
{
  "inputs": {
    "principal": 500000,
    "years": 3,
    "profit_distribution_type": "maturity",
    "account_identifier": "optional-reference"
  },
  "assumptions": {
    "country_code": "BD",
    "inflation_rate": 8
  }
}
```

### POST /api/v1/wealth/tools/zakat/calculate

**Description**
Public. Nisab from the saved local 22K rate, and the Zakat due. No persistence.

**Body**

All amounts are optional and zero or more. `basis` is `silver` (default) or `gold`. `price_per_bhori` replaces the saved rate. Gold can be a value (`gold`), a weight (`gold_bhori`, `gold_ana` below 16, `gold_purity` of `22k`, `21k`, `18k` or `traditional`), or both.

```json
{
  "cash": 500000,
  "gold": 0,
  "investments": 0,
  "receivables": 0,
  "liabilities": 0,
  "basis": "silver"
}
```

Returns `status` (`due`, `not_due`, `price_needed`), `wealth`, `nisab_gap` (wealth minus nisab), `zakat_amount`, `gold_only` and `nisab` with the price used, `saved_price_status` (`fresh`, `stale`, `missing`), its date and its source. `gold` has the rate for the chosen purity and the value of the weighed gold.

### GET /api/v1/wealth/sanchayapatra/rates

**Description**
Public. The rates for today, their state (`current`, `expired`, `outdated`, `missing`), source notice, limits, buyers and one example per certificate.

### POST /api/v1/wealth/sanchayapatra/calculate

**Description**
Public. Income, tax, early cash-in and maturity amounts for one certificate. Leave out `purchase_date` to buy today.

**Body**

```json
{
  "certificate_type": "family-savings",
  "principal": 500000,
  "purchase_date": "2026-08-10",
  "joint": false,
  "held_total": 0,
  "held_same": 0
}
```

**Errors**: `SANCHAYAPATRA_RATE_UNKNOWN`, `SANCHAYAPATRA_RATES_UNAVAILABLE`, `SANCHAYAPATRA_DATE_IN_FUTURE`, `SANCHAYAPATRA_NOT_OFFERED`

### /api/v1/admin/sanchayapatra

Super admin only: `revisions`, `revisions/{id}`, `drafts`, and per draft `preview`, `discard`, `publish`. See [wealth.md](wealth.md#sanchayapatra-rates).

### GET /api/v1/wealth/tax-planner/config

**Description**
Public Tax Planner configuration for the active fiscal year plus global investment categories. Replaces hardcoded frontend rebate/category constants.

**Query Params**

* fiscal_year (optional): e.g. `2025-2026`
* country_code (optional, default `BD`)

**Response Data**

Returns active tax rules: `tax_year_label`, `display_name`, `investment_rebate`, enabled `investment_categories`, `location_tiers`, and `minimum_tax` summary.

### POST /api/v1/wealth/tax-planner/calculate

**Description**
Public stateless Bangladesh Tax Planner estimate. This is for planning only and does not persist scenarios, prepare returns, generate NBR forms, or model full minimum-tax filing edge cases.

**Body**

```json
{
  "mode": "QUICK",
  "profile": {
    "resident_individual": true,
    "gender": "PREFER_NOT_TO_SAY",
    "age": null,
    "senior_citizen": false,
    "person_with_disability": false,
    "freedom_fighter": false,
    "location_code": null
  },
  "income": {
    "annual_salary": 1200000,
    "other_yearly_income": 100000
  },
  "investments": {
    "tax_saving_investments": 150000,
    "simulation_additional_investment": 0
  }
}
```

**Response Data**

Returns raw values for frontend presentation:

```json
{
  "tax_year_label": "2025-2026",
  "mode": "QUICK",
  "total_income": 1300000,
  "tax_free_allowance": 375000,
  "taxable_income": 925000,
  "gross_tax": 135000,
  "rebate": 22500,
  "final_tax": 112500,
  "minimum_tax_applied": 0,
  "minimum_tax_rule_code": null,
  "current_eligible_investment": 150000,
  "maximum_eligible_investment": 260000,
  "remaining_eligible_investment": 110000,
  "potential_additional_tax_saving": 16500,
  "slab_breakdown": [],
  "insights": [],
  "assumptions_used": {},
  "disclaimer": "Estimated for planning purposes only. This tool is not a substitute for professional tax advice or official NBR tax filing."
}
```

### POST /api/v1/wealth/comparisons/{comparison_slug}/evaluate

**Description**
Public comparison evaluation between two financial scenarios.

**Path Params**

* comparison_slug: one of `dps-vs-fdr`, `fdr-vs-stocks`, `save-vs-spend`, `loan-prepayment-vs-investing`, `inflation-impact`

### GET /api/v1/wealth/seasonal-context

**Description**
Public lightweight seasonal context for the wealth workspace landing page.

### GET /api/v1/wealth/snapshot

**Description**
Protected endpoint returning the authenticated user's Money Snapshot.

### PATCH /api/v1/wealth/snapshot

**Description**
Protected partial update for gradual Money Snapshot collection.
Asset and liability items may include optional `metadata` for projection context such as rates, dates, certificate type, payout style, account/certificate identifier, periodic profit, and notes. `SANCHAYAPATRA` is a supported asset category and remains separate from `DEPOSIT`; DPS and FDR can both be represented as `DEPOSIT` with `metadata.deposit_type`.

### GET /api/v1/wealth/dashboard

**Description**
Protected dashboard summary with net worth, clarity score, insights, goals, and saved scenarios.

### POST /api/v1/wealth/scenarios

**Description**
Protected endpoint for saving calculator or comparison scenarios.


## Trading intelligence Phase 1 additive contract (November 4, 2026)

Existing routes, authorization, filters, pagination and request parameters remain unchanged. The response envelope remains `{ "success": true, "message": "...", "data": ... }`. See `trading_intelligence_phase1.md` for publication and prospective-capture behavior.

| Existing surface | Additive response fields / meaning |
| --- | --- |
| `GET /market/freshness` | `decision_generation_id`, `decision_status`, `decision_session_date` identify the complete published decision; `market_sync_id` identifies the separately published quote generation. |
| `GET /market/universe-rows` | `meta.decision_generation_id`, `meta.quote_generation_id`, `meta.decision_status`; each row may expose `display_quote`, `shortlist`, and `previous_finalized_decision`. `meta.payload_revision` hashes the complete returned rows. |
| `GET /signals/decisions/latest` | Each item carries `decision_generation_id`, `decision_status`, and backend `shortlist` ranks alongside its existing canonical decision. |
| `GET /stock-details/{exchange}/{symbol}/workspace` | `decision_generation_id`, `quote_generation_id`, `decision_status`; `display_metrics` owns coherent price/change/date/observation status. `decision_support` carries the same decision identity/status. |
| `GET /stock-details/{exchange}/{symbol}/decision-support` | `decision_generation_id`, `decision_status`; canonical evidence semantics and trading risk remain shared with the universe. |
| Pulse full / summary / briefing | Independent `decision_generation_id` and `decision_status`; briefing additionally declares `decision_session_date`. Focus cards add `entry_readiness`, `controlling_reason_code`, `controlling_reason`, `decision_session_date`, `watch_level`, `actionable_trigger`. |

`decision_status` is CURRENT, UPDATING, or (freshness without a valid publication) UNAVAILABLE. An updating result retains the old generation and its original date. Decision endpoints without a validated publication return their existing unavailable error rather than a fabricated decision. An invalidated prior result is never an actionable fallback. Quote and decision identities may intentionally differ.

Canonical `evidence_status` is UNAVAILABLE for noneligible data, MIXED for usable balanced evidence, or BULLISH/BEARISH for directional heuristic evidence. Numeric legacy confidence/evidence fields are retained for compatibility; they are not probabilities or default ranks.

Example additive `display_quote` object (zero-volume placeholder on January 2, last valid quote January 1; synthetic fixture):

```json
{
  "current_price": 100.0,
  "price_change": null,
  "price_change_percent": 2.5,
  "as_of_trade_date": "2026-01-01",
  "observation_session_date": "2026-01-02",
  "observation_status": "NO_TRADE"
}
```

Example `shortlist` object (ranks are 1-based within the published universe):

```json
{
  "version": "entry-shortlist-v1",
  "entry_rank": 1,
  "holder_exit_rank": 4,
  "risk_rank": 2,
  "volume_rank": 3
}
```

Eligibility/technical projections additionally expose expected/observed/missing session counts and calendar/event coverage status where owned by the DTO. Consumers must validate decision identity, quote identity where exposed, and independent Pulse briefing identity against freshness before accepting cached/SSR data. IndexedDB schema 4 invalidates earlier browser records. No new public write endpoint is introduced.


### Price comparison capability (Phase 1 follow-up)

GET `/api/v1/market/universe-rows`, `/api/v1/market/pulse`,
`/api/v1/market/pulse/summary`, `/api/v1/market/pulse/briefing`,
`/api/v1/signals/decisions/latest`, `/api/v1/stock-details/{exchange}/{symbol}/decision-support`,
`/api/v1/stock-details/{exchange}/{symbol}/workspace`, and portfolio/watchlist
canonical reads accept `entry_contract=legacy|price-basis-v2` (default `legacy`).
Unknown capability values return 422. All response envelopes remain unchanged.

Example request: `GET /api/v1/market/universe-rows?exchange=DSE&entry_contract=price-basis-v2`.
The following excerpt shows additive fields within `data.rows[0]`:

```json
{
  "display_quote": {
    "current_price": 100.0, "volume": 1000, "data_quality": "OK", "session_date_verified": true,
    "as_of_trade_date": "2026-11-12", "observation_session_date": "2026-11-12",
    "observation_status": "PROVISIONAL", "source_observed_at": null,
    "batch_fetched_at": "2026-11-12T11:00:00+06:00", "max_age_seconds": 1800
  },
  "entry_applicability": {
    "status": "APPLICABLE", "reason_code": "ENTRY_TERMS_MET",
    "controlling_blocker": null, "assessed_at": "2026-11-12T11:01:00+06:00",
    "quote_session_date": "2026-11-12", "source_observed_at": null,
    "batch_fetched_at": "2026-11-12T11:00:00+06:00",
    "publication_observed_at": "2026-11-11T15:20:00+06:00",
    "recheck_at": "2026-11-12T11:30:00+06:00", "price_basis": "SNAPSHOT"
  },
  "measured_facts": {
    "rsi": 58.0, "trend": "UPTREND", "opportunity_score": 67,
    "trigger_price": 99.0, "resistance": 105.0, "volume_ratio": 1.6,
    "volume_baseline": "PRIOR_20_SESSION_MEDIAN", "volume_sample_count": 20
  }
}
```

`CURRENT` needs valid source timing. `SNAPSHOT` means actual batch retrieval
time, and positive cumulative session volume only proves some trading that day.
It additionally requires independently verified instrument/session provenance. The
current undated bulk AmarStock snapshot has no such evidence: its receipt-only
rows stay UNVERIFIED/QUOTE_UNUSABLE even when /Info correctly names today, and
cross-day replay cannot authorize SNAPSHOT. The example above illustrates the
verified-session contract, exercised by controlled fixtures. Source admission
must supply genuine evidence before this flag can be emitted; clients cannot
supply it to GET endpoints.

Its positive and price-dependent negative comparisons expire at `recheck_at`
(receipt plus budget capped at exchange close). `LAST_CLOSE` requires the
expected completed published session and a matching valid finalized traded row;
its intraday clock may be null. Invalid supplied source clocks never fall back
to retrieval time. Publication gaps with verified trading return
`UNVERIFIED / SESSION_SETTLING`; silence alone returns ordinary unavailable
assessment. Dated thesis, invalidation and expiry remain independent.

Finalized price authority uses the normal publisher's immutable price-version
membership in the existing source journal (`market_price_publications`,
`PRICE_VERSION_MEMBERSHIP_V1`). The publisher captures the exact visible rows
and their cutoff together; LIVE-to-FINAL promotion retains those members.
Decision-only revisions inherit the selected parent's price members and cutoff,
so they cannot certify an unpublished raw correction. Both historical path lows
and closing quotes use this same evidence. A changed mutable row stays unavailable
until a real price publication includes it. Older manifests without this capture
cannot gain authority from transaction-start timestamps; genuine same-session
source-backed historical trades remain independent evidence. Exchange session
dates include authenticated journal history across the exchange, regardless of
which stocks or candidate actions an endpoint requests. Per-stock lows and path
completeness remain instrument scoped. No public response fields were added.

Pulse `actionable_trigger` is true only for `APPLICABLE` with explicitly
`CURRENT` basis. Missing/unknown bases fail closed. `measured_facts` is also
available on Pulse focus/monitor rows and Stock Details decision support. Facts
are nullable and belong to the same canonical generation; volume uses the
existing preceding-20-session traded-volume median, excluding the current bar.
No strategy baseline or ranking changed.

Capability is request scoped. Pulse/workspace server keys include it; canonical
immutable generation caches are shared because current overlays are never
stored there. Clients opting in must include the query parameter in HTTP/SSR,
query and IndexedDB identities, fence deadlines for negative comparisons too,
and handle timestamp-free closes before enabling the capability generally.

### GET /api/v1/dashboard/sectors — eligible published leadership

The named price leader and equal-weight sector returns use Pulse's exact
same-session `ELIGIBLE` canonical cohort. Dashboard reads a compact generation-keyed leader projection, built from the
durable winner at publication. A cold compact-cache miss hydrates the existing
result once. Warm reads check cheap publication/withdrawal metadata and the
market manifest without loading/hashing the full universe or history. Response fields:
`leader_population=CANONICAL_ELIGIBLE_SAME_SESSION`, `decision_session_date`,
`decision_generation_id`, `excluded_sector_count`, and
`leadership_status=MEASURED|NO_ADVANCING_SECTOR|UNAVAILABLE`. A sector needs at
least three constituents and exact change evidence for all of them. An incomplete
sector is excluded while complete sectors remain usable. The separate broad
market breadth and weighted heatmap keep their existing cohorts.
The compact response retains the current `market_sync_id`. Both quote and
decision publication identities are checked before/after reading the projection;
a publication transition retries once, then withholds the response rather than
stamping a different decision as matching. Warm reads still avoid full-row
hydration, which is needed only for a cold compact-cache miss.
The web consumer joins this section to both the quote `market_sync_id` and current
`decision_generation_id`/status, including SSR seeds and persisted cache reads.
An old sector body is withheld after a same-quote correction or withdrawal.

Pulse briefing state exposes `excluded_sector_count`; its momentum dimension is
labelled `Stocks in uptrend` with numeric `numerator`/`denominator`. Strong
breadth with few established uptrends is described as a broad bounce with limited
trend confirmation. Missing 52-week DSEX bounds and range position are `null`,
including when local history is too short and no authoritative range is available.
## Trader practicality correction contract (v4)

The existing `GET /market/universe-rows`, `GET /signals/decisions/latest`, `GET /market-pulse`, `GET /stock-details/{exchange}/{symbol}/workspace` and decision-support projections continue to use the shared canonical engine. The correction default is `trading-intelligence-v4` / `trading-thresholds-v4`; existing v2/v3 captured publications retain their owning calculation and metadata behavior. Canonical public actions remain `POTENTIAL_BUY`, `WAIT`, `SELL`. General-page clients present delivered `non_holder_action=AVOID` as **AVOID**; holder views use delivered holder guidance. This is presentation context, not a rewrite of historical SELL counts.

Current hashed as-of metadata owns `trading-input-v4`. Restored owning v2/v3 publications keep `trading-input-v3` and their original hashes; added regime metadata is excluded from their hashed contract. Selected immutable legacy winners validate their owning pair and row digest, while generic caches still require the production identity. New nullable plan/measured-facts fields are omitted when absent in legacy wire documents.

Entry shortlist `entry-shortlist-v2-permission` places permitted setups before developing and blocked/unavailable rows. `entry-shortlist-v1` remains callable for replay and owns all of its entry/risk/volume tie comparisons. Numeric quality ordering is the separate inactive `entry-shortlist-v3-shadow-quality` hypothesis. Current quote applicability never changes frozen selection ranks.

Additive fields:

- `trade_plan.scenario_entry_timing`: original scenario type after a WAIT action removes actionable `entry_timing`. It does not restore permission.
- `trade_plan.confirmation_support`: nullable pullback support anchor used only by the inactive completed-hold candidate.
- `measured_facts.entry_timing` and `confirmation_rule`: semantic presentation facts; clients do not parse generated prose.
- `entry_applicability.price_context`: optional dated, constant-time arithmetic containing `comparison_price`, `price_session_date`, `price_basis=RECORDED`, `zone_relation`, `first_target_reward_risk`, `reward_risk_status`, and `planned_basis=ENTRY_ZONE_HIGH_TO_FIRST_TARGET_BEFORE_COSTS`. This secondary context is never entry authority. Missing/invalid geometry, reached targets and trailing targets have explicit unavailable ratio statuses.
- New finite applicability reason `COMPLETED_PULLBACK_HOLD_REQUIRED`. Existing withdrawal, permission, invalidation, expiry and evidence precedence is retained.
- Pulse focus rows now carry nullable `non_holder_action` / `holder_action` alongside their unchanged attention score and canonical recommendation.
- Portfolio rows and watchlist suggestions carry nullable `non_holder_action` for watch-only presentation and nullable `mark_authority` (`RECORDED`, `FINALIZED`, `PROVISIONAL`, `NO_TRADE`). Existing `price_status` enum values, account numbers, totals and rankable sets remain compatible. Authority requires a finite positive dated mark; unavailable numeric marks have null authority. Both account consumers share presentation: missing numbers use a dash, suspicious/suspended/non-traded restrictions remain, and freshness/authority captions are hidden by the user-approved global presentation policy. Missing additive authority does not hide known quality or change arithmetic. Known holder guidance remains authoritative for holdings.
- Decision summaries and Pulse carry optional structured `eligibility_reason_codes`: turnover/category policy differs from missing/invalid history without parsing prose.
- Stock Details and the offline audit use the same authoritative summary-to-Details projection for every shared field, including evidence status, selected explanation facts and eligibility reasons. The primary summary `reason` becomes `reasoning=[reason]`. This does not rewrite immutable universe publications or change canonical calculations.
- `canonical.regime_permission` optionally distinguishes `ORDINARY`, `CAUTION`, `RESTRICTED`, `UNKNOWN`, and `CAUTION_BLOCKED` without changing the legacy public regime enums.

A positive recorded price can accompany `display_quote.observation_status=UNAVAILABLE`: the numeric observation exists, but exact entry publication authentication is unavailable. The user-approved application presentation hides freshness dates, ages, publication-health and entry-unverified warnings globally in both locales; these API fields remain internal evidence. Display numeric prices or a missing-value dash, relevant decision dates and genuine plan/trading-risk blockers. Do not replace hidden warnings with LIVE/verified claims. `APPLICABLE && price_basis=CURRENT` remains the only current-trigger predicate. Source time, receipt time and database write time remain distinct, and query/expiry/ownership guards are unchanged.

Client read ordering trusts only aligned instrument-owned, nonfuture evidence accepted by the existing entry contract. A rejected future or foreign-owner assessment cannot advance the query's ordering watermark. Resume still requires two successful query updates (owner and freshness); it does not require a new source clock or an assessment timestamp after the resume event.

New v4 continuation plans have both `expiry_sessions=5` and separate `reassessment_sessions=5`, with targetless trailing management unchanged. Legacy immutable null-expiry plans remain unverified at read time and retain their legacy one-session modeled execution fallback.

There are no shadow activation HTTP routes or production-default settings. Explicit offline identities `trading-intelligence-v4-shadow-{market,risk,rsi,pullback,ranking,combined}` and diagnostic `trading-intelligence-v3-shadow-market` are audit-only, inactive candidates. `python -m app.scripts.audit_trader_practicality --export FILE --output DIR` restores owning captures and derives separately identified counterfactual DTOs. `--reconstructed-market` explicitly opts into a reconstructed comparison; it does not create source authentication. Metadata-only capture exports are excluded, not treated as complete.

Audit source-record, calendar and readiness contracts are documented in [Trader practicality evidence contract](trader_practicality_evidence_contract.md). `--publication-id` selects an explicit correction vintage; `--simulation-now` accepts an aware controlled clock in the documented Nov12-close/Nov15-open interval. `--expected-sessions` accepts a complete authenticated calendar object, not an arbitrary date list. Operational readiness remains NOT_READY without elapsed paired evidence and human review. The frozen research endpoints continue reading their v3 experiment; new production-v4 recording is explicitly unsupported, without hiding old receipts or maturity.

Current strict C1 requires explicit finality for every required index observation, retained in captured context/revision hashes; missing/provisional observations yield UNKNOWN. Reconstruction is diagnostic only. Prior market context and its owning publication cutoff are selected as one deterministic vintage. Offline entry evidence also requires independently bounded corporate-action/ex-dividend table coverage and then-known revisions, using the production basis-event projector. Missing/empty-unauthenticated coverage stays UNKNOWN. Operational exception proof is per candidate arm/rule; weekly human receipts reconcile actual frozen chart cases and the Sunday-start exchange weeks represented by the authenticated twenty-session window.


## Top setups to watch and News & session highlights (top-setups-v1)

`GET /market/universe-rows?exchange=DSE&entry_contract=price-basis-v2` returns an optional `rows[].top_setup` on at most five backend-selected rows. Dashboard consumes only those rows, in `top_setup.rank` order. `GET /market/pulse/summary` and `/market/pulse` project exactly the same selection after the current quote/applicability overlay. Pulse attention scores and monitor fallback do not select these cards. Clients namespace persisted requests with `setup_contract=top-setups-v1` (an additive cache identity marker). Old rows without this projection are not inferred into picks. The field is read-time only and omitted when null, preserving immutable publication digests.

`top_setup`: `version`, `rank`, `readiness` (`CONDITIONS_MET`, `AWAITING_CONFIRMATION`, `WAIT_FOR_PRICE`, `CONDITIONAL_SETUP`), dated `action`, `setup_type`, `condition`, `confirmation_rule`, `confirmation_support`, `entry_low`, `entry_high`, `trigger_price`, `invalidation`, `target`, `opportunity_score`, canonical `risk_label`/`risk_cause`, `supporting_fact`, `counterargument_code`, `holder_guidance`, `price_basis`, `price_session_date`, `source_observed_at`, `batch_fetched_at`, `assessed_at`, `observation_price`.

Qualification requires eligible canonical BUY/WAIT, constructive/strong directional setup, normal/strong liquidity, sensible finite geometry using existing R/R/stop-width bounds and a defined finite-lifetime condition. Market, HIGH-risk and execution vetoes remain authoritative. Strong pending confirmations remain watch candidates. Constructive candidates can qualify for a defined better-price scenario; expired/invalidated/target-reached and structurally unusable plans cannot qualify. Qualification is separate from entry permission. Conditions-met wording requires the delivered APPLICABLE assessment and explicit price basis; LAST_CLOSE describes that dated close only and must say to reassess the next opening price. Client expiry/owner/resume fences remain active. Per-session path termination is shared with executable plans; no wait-only plan bypasses breaches or expiry. Readiness/quality groups use existing canonical entry ordering; sector variety breaks comparisons within a group and cannot displace a stronger group. No forced quota.

Opportunity is a heuristic setup index with an existing 10% inverse legacy-composite-risk component, not a probability. Canonical trading risk separately governs permission; normal shortlist ordering does not subtract an additional numeric risk penalty. Pulse's historical attention calculation remains an activity measure outside this shortlist. C2 HIGH-risk exceptions and continuous-risk policy remain shadow-only. No risk thresholds or structural stops are relaxed by this feature.

`GET /dashboard/market-alerts?exchange=DSE` now returns dated published events plus generated highlights. `items[]` preserves `time`, `title`, `description` and adds stable `id`, `kind` (`NEWS`, `DISCLOSURE`, `HIGHLIGHT`), nullable `publication_date`, `published_at`, `effective_date`, `ingested_at`, `source`, `source_url`, safe `href`, `symbol`, `priority`, `highlight_type`. Publication dates are source dates in Asia/Dhaka; a known date is valid without an exact time. Receipt time never supplies a publication clock. The window starts on the latest known completed DSEX session and includes subsequent/current-session/non-trading-day news through now. Future publication claims are excluded. A missing independent day cannot be assumed a holiday.

The current AmarStock ingestion stores explicit publication date provenance in existing MarketEvent metadata. Unknown-date items retain a legacy compatibility storage date but metadata publication_date=null/UNKNOWN; that date never qualifies the item for this feed. Such new events remain undated in Stock Details. Legacy rows without verifiable publication metadata are excluded from the dated feed until refreshed from the source; no retrospective date claim is invented. `effective_date` is used only when independently supplied. Source date-only values and midnight placeholder clocks retain published_at=null. Non-midnight ASP timestamps retain their real source clock in UTC; future intraday publications are excluded until their actual time. Effective dates are never inferred from scrape time.

The PostgreSQL17 repository validates aware clocks and applies as-of eligibility before reserving up to20 recent material candidates and filling a publication-ordered pool of at most100 events; date-only rows remain usable, malformed/naive/future clocks cannot consume the pool. the response contains at most30 published items and3 distinct generated highlights. Repeat source/symbol/date/title ingestion collapses to latest content; source slots are grouped before upsert, older known clocks cannot replace newer ones, and up to10 previous source versions preserve distinct timed bulletins. Each delivered source version owns its ingestion receipt; an archived version absent from a later sync keeps its original receipt. Unproven historic archived receipts are null, never the parent row’s later update. Stable announcement IDs preserve refresh anchors. Current regulatory items can receive at most2 leading slots; timestamped prominence lasts at most24h, date-only prominence only on the publication's Dhaka day. Remaining published items are chronological, with unknown same-day time stably ordered. Highlights are explicitly labelled generated from session data. Safe HTTP(S) source links are preferred; stock-linked records fall back to Stock Details, otherwise no fake link is rendered.

News can change without a new price generation: the existing query lifecycle refreshes this section at most every60seconds while visible, including closed sessions, and bypasses IndexedDB/no-store fetch. Generation ownership checks remain. Price-generation highlights reuse their cache; each refresh only rereads the small announcement pool. The UI uses roughly four compact rows and stable keyed reading position. Only real overflow with more than four records may advance every seven seconds; Pause/Resume controls, hover/focus pause, manual-interaction pause and reduced-motion disable retain reading control. Three available highlights never become a fake looping news feed. English/Bangla labels preserve original published text rather than inventing translations.

### HIGH-risk/stop-width evaluation accompanying this release

A read-only replay of the immutable 12Nov2026 export (426 stocks; SHA256 `fc416d7c5b36db7304ea81aa4a66d5a01af534519c2c777cab838fcee57dc43b`) was evaluated with production-v4 and the existing shadow-risk branch. This is a historical same-input counterfactual, not a fresh live result. Production-v4 assigned72 HIGH labels, all with volatility/gap as the dominant weighted risk component. Their overlapping proposed-plan reasons included30 conservative R/R failures,11 structural stop-width failures,12 price-ordering failures and7 missing resistance targets; these are not disjoint primary-reason counts. Across264 available proposed geometries,42 exceeded the existing8% stop bound. The risk shadow assigned92 HIGH labels and applied its HIGH exception to zero stocks in this capture. Missing as-of market evidence is also present; these figures do not isolate risk as the sole rejected cause.

The narrow exception requires CategoryA, normal/strong liquidity, bullish evidence>=55, zero measured large-gap frequency, no overextension/support break and a valid plan/RR>=1.2. The capture does not demonstrate a usable accepted exception or justify activation. Keep C2 frozen in shadow; inspect isolated predicate failures and charts before proposing changes to the zero-gap or stop-width bounds. Do not widen stops to force qualification, reduce one safeguard because an opportunity score is high, or claim that smaller size eliminates gap/liquidity risk. This release changes shared watch selection/presentation and news truthfulness, not the risk permission policy.

Watch-only rows with unavailable entry assessment retain a CONDITIONAL_SETUP projection only when static qualification and authenticated plan-path checks pass; it states a dated condition without claiming current confirmation. No-trade, suspicious/suspended observations and incomplete known post-publication paths are excluded. Client freshness diagnostics remain hidden. Legacy non-selected Pulse activity may remain in monitor_candidates; it never fills the shared shortlist.

Watch readiness now shares quote, publication, path, coverage and timing checks with entry applicability, independently of its canonical action shortcut. It cannot change canonical WAIT to BUY or emit conditions-met entry permission. Without a verified comparison it can expose an allowed static condition or omit the candidate; it cannot infer a current price-wait from a historical technical close. Dashboard uses a compact mode of the same summary; full condition, counterargument, opportunity and holder guidance are available in the existing accessible information panel, while critical blockers and positive basis/date remain visible. Pulse retains its full card mode. News disclosure typing requires identifiable issuer/exchange actions rather than generic spot-market or dividend-yield commentary.

### Dashboard reference panels and version-level news projection

`GET /dashboard/market-alerts` preserves existing fields and adds nullable `metric_value` and `metric_unit` (`PERCENT` or `BDT`) for generated highlights, with their canonical `symbol`. These are measured session facts, not values parsed from headlines. Missing legacy metrics retain their original headline without an invented numeric column. PRICE_LEADER/LAGGARD wording respects the actual sign, including exact zero; a relative leader in an all-down session is not described as gaining. The cached pre-metric highlight projection is upgraded once per generation.

The read side projects each current and retained MarketEvent version into one shape before either pool limit. Source/stock/title/publication-day/normalized-UTC-clock define identity, independently of the current/archive position. Own version receipts are used consistently; unproven historic receipts are null. Known-date-only retained versions remain usable. A future parent cannot hide an earlier eligible sibling. Safe PostgreSQL17 date/aware-clock validation precedes deduplication, material selection and chronological ordering; ordering compares normalized instants rather than JSON strings. The existing metadata retains at most ten earlier versions; no additional event store is introduced.

The source classifier requires reported issuer/exchange actions; analyst recommendations, hypothetical suspension and uncertain commentary remain NEWS/NORMAL. This changes new ingestion classification, not immutable trading decisions or C2 permission. Existing stored data is not silently rewritten.

Dashboard renders aligned Stock/trigger, Entry zone (BDT), Stop (BDT) and Risk columns with a per-symbol accessible detail panel. Summary counts and descriptions follow delivered setup types/readiness: conditional Breakout plans are not labelled verified awaiting breakout. Canonical conditions, counterarguments, opportunity and holder guidance remain reachable; critical blockers and positive closing-price basis/date/next-opening caveat stay visible. Pulse's full cards are unchanged.

News & highlights retains publication/effective/source dates and explicit generated/published types. Previous/next controls select actual items even when three items fit without overflow; progress reflects that actual selection. Automatic movement remains limited to real overflow with pause/resume, hover/focus/manual-interaction pause, hidden-page/reduced-motion suppression and refresh-anchor preservation. Long headlines remain accessible through their full title/details. Both panels use existing theme tokens and responsive layouts; no live-news or conditions-met claim is inferred from missing fields.

News deliveries are serialized per existing event natural key in the local transaction before merging versions, including first inserts. A late earlier bulletin or date-only sibling is retained without replacing the newer timed parent; archive bounds keep the ten newest distinct publication versions, and an absent sibling keeps its own receipt. Repeated/corrected delivery updates that publication version rather than inventing a new publication. Malformed source URLs fall back to Stock Details (or no link) without dropping other news/highlights. Dividend materiality requires an affirmative reported action; a topic heading or an explicitly undecided/negated action is ordinary news. Ticker reading anchors are separate from explicit selected items: programmatic/end-clamped scroll does not change the selected progress/source link, while deliberate manual scrolling can select the visible item and pauses autoplay.

The ten-sibling bound is applied once by the normalized deduplicating merge, after every accepted slot in the delivery is supplied. Both Stock Details and the daily news writer acquire multi-event transaction keys in the same natural-key order. Dividend headings do not supply an issuer actor: a shareholder proposal while the board has not decided remains NEWS/NORMAL; a reported issuer/board payout decision or an unambiguous terse payout notice retains its recognized materiality. No historical classification backfill is implied.

Dashboard separates the same delivered timeline items into News (default: NEWS/DISCLOSURE) and Highlights (HIGHLIGHT; compatible typed mover). It never manufactures published news from generated metrics or untyped legacy alerts, and does not switch tabs when News is empty. Each tab owns its selection, progress/source link, pause and reading anchor; hidden feeds do not autoplay. Published rows retain their actual publication/effective/source evidence and optional full announcement. Highlights displays its session date/generated provenance once, with measured title/value and actual description. No API fields, ingestion table or publication-date fallback are added by these tabs.

**News date fallback capability:** `GET /dashboard/market-alerts?news_contract=recorded-date-v1` enables explicit recorded-date rows. Omitted/default `verified-v1` remains verified-publication-only for older clients. Backend cache variants and the new client query/URL identity are separate; browser and SSR use the same opt-in. No new endpoint/table or historical backfill is required.

News first covers the last finalized DSEX session **strictly before current Dhaka day** through today, including intervening holidays/non-trading days. If empty, use the latest eligible verified publication day (normalized versions and as-of checks precede MAX/limits). Only when no eligible verified publication exists does the opt-in permit the latest genuine news `event_date` cohort as a recorded-date fallback. These rows are generic NEWS/NORMAL with `publication_date`, `published_at`, and receipt/effective evidence null; they do not assert old issuer classifications. Absent/explicit-null unknown publication fields are eligible, but nonempty invalid/future/raw/archived evidence cannot reenter as recorded news. Corporate rows without known news-source provenance are excluded.

Additive item fields: `date_basis` = `PUBLICATION | RECORDED_DATE`; `date_label` = `TODAY | DATE | RECORDED_DATE`; `date_label_as_of` is the server's Dhaka reference day. Plain Today is granted only for a verified publication on that day. Recorded dates are visibly labelled Recorded and never silently presented as publication dates; old clients never receive them without opt-in. The client suppresses a cached Today grant after that reference day and reuses the existing minute news-query/focus lifecycle, without a new clock/refresh framework. Raw API publisher IDs remain unchanged; known names render as AmarStock. Full-card hover/focus holds cover controls and source links. Explicit Resume can restart while its own control retains focus; the next reading interaction reapplies hold. Changed source destinations replace keyed links, with removed reading focus returning to the list rather than silently retargeting Enter.
