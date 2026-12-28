# Market Data Caching

End-to-end reference for how market intelligence is cached on the backend (optional Redis) and in the browser (TanStack Query + IndexedDB). Use this doc when debugging stale UI, adding endpoints, or changing sync cadence.

Related module docs: [market_universe.md](market_universe.md), [market_dashboard.md](market_dashboard.md), [market_pulse.md](market_pulse.md), [market_data.md](market_data.md), [deployment_architecture.md](deployment_architecture.md).

---

## Design principles

1. **PostgreSQL is the source of truth.** Caches are performance layers only.
2. **Generation-driven freshness on the backend.** Every complete publication gets an immutable `market_sync_id`; the canonical universe is stored under that id. TTL is cleanup, not current identity.
3. **Published-generation freshness in the browser.** `MarketCacheSyncCoordinator` polls `/market/freshness` and, when `market_sync_id` changes (with `last_synced_at` as a rolling-deploy fallback), clears **market-related IndexedDB entries** then invalidates TanStack market queries. Between syncs, generation-aware validation rejects mismatched market entries per URL.
4. **Locked background rebuild, explicit universe miss.** After sync, `spawn_rebuild_market_read_cache()` warms overview → sectors → movers → finished Pulse → universe. A universe miss starts a coalesced rebuild and returns 503; it never computes the exchange-wide universe inline or serves an older generation as current.
5. **Redis is optional for specialized reads, required for canonical universe serving.** If Redis is unavailable, normal trader-facing HTTP requests degrade explicitly instead of starting uncontrolled full-universe calculations.
6. **Browser fetches the API directly.** Next.js does not proxy or server-cache market JSON for client-side hooks; all client caching happens in the browser.

**Exception (dashboard core SSR):** the Next.js server may prefetch **freshness + overview + sectors + movers** for `/` using `SERVER_API_BASE_URL` with `cache: "no-store"`. See [Dashboard core SSR (selective)](#dashboard-core-ssr-selective) below.

**Exception (market pulse core SSR):** the Next.js server may prefetch **freshness + anonymous pulse summary** for `/market-pulse` using the same server-only fetch path. See [Market Pulse core SSR (selective)](#market-pulse-core-ssr-selective) below.

---

## Architecture overview

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ Browser                                                                 │
│                                                                         │
│  MarketCacheSyncCoordinator (app/providers.tsx)                         │
│    → polls GET /market/freshness every ~2 min                           │
│    → on market_sync_id change → market-cache-coordinator                │
│         → clear market IndexedDB entries                                │
│         → then invalidate TanStack market query roots                   │
│                                                                         │
│  UI → TanStack Query (in-memory)                                        │
│         ↓ queryFn                                                       │
│       backendApiGetMarket | backendApiGetFresh | backendApiGet          │
│         ↓                                                               │
│       IndexedDB (market schema v3, URL-keyed)                           │
│         → generation + schema validation vs freshness                   │
│         → stale entry: delete URL only + invalidate related TanStack    │
│         → miss ──→ fetch → FastAPI                                      │
└─────────────────────────────────────────────────────────────────────────┘
                                    ↓
┌─────────────────────────────────────────────────────────────────────────┐
│ FastAPI (backend-api)                                                   │
│                                                                         │
│  Router → Service → Redis GET (universe miss → 503 + background warm)  │
│                         ↓ miss                                          │
│                    Repository → PostgreSQL                              │
│                         ↓                                               │
│                    SET Redis EX=<ttl> (best-effort)                     │
└─────────────────────────────────────────────────────────────────────────┘
                                    ↑
┌─────────────────────────────────────────────────────────────────────────┐
│ backend-scheduler                                                       │
│                                                                         │
│  durable queue runner / backfill → sync_market_snapshot → write DB       │
│                                              → spawn rebuild (async)    │
│                                                 overview → sectors      │
│                                                 → movers → universe     │
└─────────────────────────────────────────────────────────────────────────┘
```

Three **independent** client-side layers (do not conflate), plus one **coordinator**:

| Layer | Where | Typical TTL | Driven by |
|-------|--------|-------------|-----------|
| **Redis** | Backend services | `dashboard_cache_ttl_seconds` (default 600s) | Sync interval + invalidation |
| **TanStack Query** | React hooks | Same as backend TTL during OPEN/PRE_OPEN | `GET /market/freshness` |
| **IndexedDB** | `backend-api-client.ts` | From `dashboard_cache_ttl_seconds` when freshness loaded; fallback 5–10 min | Freshness hook + build-time env; **market schema v3** + generation validation |
| **Sync coordinator** | `market-cache-coordinator.ts` | N/A (event-driven) | `last_synced_at` change on `/market/freshness` poll; targeted per-URL bust on generation mismatch |

**Coordinator invalidates TanStack roots:** `dashboard`, `market-universe-rows`, `market-pulse-summary`, `market-pulse-briefing`, `signals`, `stock-workspace`, `stock-sector-context`, and `portfolio`. Scanner, Signals and Stock Explorer consume `market-universe-rows` — no separate calculation keys.

---

## Backend (Redis)

### Infrastructure

| Piece | Location | Notes |
|-------|----------|-------|
| Client | `app/core/redis_client.py` | `OptionalRedisClient`; failures logged, never fatal |
| Key registry + invalidation | `app/core/market_cache.py` | Single hub for exchange-wide keys |
| TTL setting | `Settings.market_dashboard_cache_ttl_seconds` | `max(60, min(600, market_sync_interval_seconds))` |

Storage format: `SET key JSON EX=<ttl_seconds>` (not `SETEX` by name, same effect).

### Cache hierarchy

```text
universe:scored:{exchange}:{market_sync_id}:{strategy_version}:{threshold_version}:{input_schema_version}:{decision_taxonomy_version}
dashboard:{section}:{exchange}:{decision_taxonomy_version}
pulse:{response|summary}:{exchange}:{date}:{market_sync_id}:{versions...}
                                                       ← presentation
pulse:finished-{response|summary}:{...same...}:{quote_sync_id}:{quote_state}:{market_status}:{dhaka_date}
                                                       ← complete anonymous answer
stock-workspace:{section}:{ex}:{sym}:live-{trade_date}:generation-{market_sync_id}:decision-{decision_date}:{versions...}
                                                      ← per-symbol page aggregate
```

**Stock workspace freshness (important):**

* **Cross-day/version:** `latest_trade_date`, `decision_session_date`,
  `strategy_version`, `threshold_version`, `input_schema_version`, and
  `decision_taxonomy_version` in the key prevent reuse after
  the session or any approved calculation-contract change.
* **Same-day intraday:** a successful snapshot publish creates a new `market_sync_id`; it is part of workspace, dashboard, and Pulse cache identity. There is no per-symbol fan-out and older keys expire normally.
* Frontend stock-detail ISR / TanStack staleTime should follow that TTL (default 600s), not a shorter unrelated interval that fights IndexedDB.

**Dashboard vs universe (split)**

| Layer | Data source | Decision engine? | Used by |
|-------|-------------|------------------|---------|
| Lightweight market snapshot | `daily_prices` latest row + summaries | No | Dashboard pulse, movers, heatmap, alerts, sentiment |
| Scored universe | `list_market_price_windows` 500×90 | Yes | Scanner, signals, watchlist, stock workspace — **not dashboard** |

### Registered exchange-wide keys (10 total)

| Pattern | Sections |
|---------|----------|
| `dashboard:*:{exchange}` | `overview`, `movers`, `sectors`, `market-alerts`, `stocks-in-focus`, `heatmap`, `market-sentiment` |
| `pulse:*:{exchange}` | `response`, `summary`, `finished-response`, `finished-summary` |
| `universe:*:{exchange}` | `scored` |

### Request flow (compute-on-miss)

```text
GET /dashboard/movers
  → MarketDashboardService._get_cached()
  → Redis GET dashboard:movers:DSE
  → hit: return JSON
  → miss: compute from DB / universe → SET EX ttl → return
```

Universe rows:

1. Resolve the current immutable published generation once.
2. Read only that generation's fully versioned key.
3. Validate session, source revision, engine versions, row identities and payload lineage.
4. On a miss or rejection, start the coalesced rebuild and return HTTP 503.
5. Never label or serve an older generation as current, and never run the expensive calculation in an HTTP request.

Live generation payloads expire after 24 hours; finalized payloads use a 30-day safety horizon. Exact generation validation runs on every read, so retained older keys are never current and expire naturally.

Cache rejection logs use the `universe_cache_rejected` event and include the Redis key/TTL plus cached and expected session, state, sync ID, and source timestamp. Dashboard sections continue to compute from the lightweight snapshot only (no `get_scored_universe`).

### Background rebuild (`rebuild_market_read_cache`)

| Step | Key | Target latency |
|------|-----|----------------|
| 1 | `dashboard:overview` | ~2s (pulse-critical) |
| 2 | `dashboard:sectors` | ~1s (leaders widget) |
| 3 | `dashboard:movers` | ~1s (SSR movers panels) |
| 4 | `pulse:finished-*` (replace) | ~6s; readers then answer in under 1s |
| 5 | `universe:scored` | ~15s (trader surfaces only) |
| 6 | `pulse:finished-*` (only if missing) | no-op unless step 5 published a new generation |

Spawned fire-and-forget after `sync_market_snapshot` commit via `spawn_rebuild_market_read_cache()` in `app/jobs/market_cache_spawn.py`. A Redis owner-token lock per exchange (`market:rebuild-lock:{exchange}`, TTL 180s) prevents overlapping workers. Local requests coalesce into at most one follow-up. The universe step resolves one generation context, fences publication before and after the Redis write, and loops to the newest generation when obsolete work is discarded.

### Finished Pulse answer

`pulse:response` / `pulse:summary` hold computed content only. Serving from them
still loads and validates the scored universe and reassesses every current entry,
which took several seconds and pushed the page past its 5s SSR limit. The
`pulse:finished-*` keys hold the answer exactly as it was served.

- **Who:** anonymous requests only (no `display_name`, no `previous_snapshot`).
- **Read:** resolve the decision generation, its publication record and the quote
  generation (`MarketUniverseService.resolve_serving_identity`), then one Redis
  GET. No universe load.
- **Not used** while the required decision generation is unpublished (the daily
  "updating" window) or withdrawn. Those requests take the full path.
- **Written** only when the answer is `CURRENT` and carries the same decision
  generation, quote generation and market status as its key.
- **TTL:** two snapshot intervals (or the closed-market TTL), cut short at the
  earliest future entry deadline (`recheck_at`, `watch_valid_until`); 300s for a
  degraded empty state.
  An answer is not stored if such a deadline passed while it was being built.
- **One build at a time:** on a miss, one request takes a short Redis lock
  (`pulse:finished-build:*`), builds once and stores both sections. Others wait
  for it, follow a newer snapshot if one was published meanwhile, and build their
  own answer after 10s so a stuck build cannot block readers.
- **Warmed** by both rebuild paths under `price-basis-v2`, the contract the site
  requests. A warm failure is logged and does not fail the rebuild.
- **Checked every 5 minutes** by `app/jobs/pulse_cache_scheduler.py` in the
  scheduler process (minutes 3, 8, 13, ... so it stays clear of the snapshots). It
  builds only when an answer is missing: after midnight, a market status change,
  expiry, or a cleared cache.
- Matches `pulse:*:{exchange}:*`, so existing Pulse invalidation removes it.

### When caches are refreshed

| Trigger | Location | Notes |
|---------|----------|-------|
| Price ingest (default) | `MarketDataService.ingest_daily_prices()` | `spawn_rebuild_market_read_cache` when `invalidate_market_cache=True` |
| Intraday snapshot | `sync_market_snapshot()` | Ingest with `invalidate_market_cache=False`, then spawn full rebuild |
| Single price create | `MarketDataService.create_daily_price()` | Spawn rebuild |
| Daily news sync | `run_daily_market_sync()` | Spawn rebuild after news |
| Historical backfill | `backfill_daily_prices()` | Spawn rebuild once at end |
| Indicator batch job | `compute_daily_indicators()` | Spawn universe-only rebuild |
| Signal batch job | `generate_daily_signals()` | Spawn universe-only rebuild |

`invalidate_market_caches_for_exchange()` remains for admin/manual use but is no longer the default sync path.

When a new finalized-session Pulse aggregate is persisted, only `pulse:*:{exchange}:*` keys are invalidated. PostgreSQL remains the history source of truth; browser Pulse entries continue to age out under the existing market TTL and refresh on the next freshness generation.

### Published market session and freshness metadata (not cached in Redis)

`market_data_generations` is a compact PostgreSQL publication manifest. `daily_prices` remains the raw source of truth, while the manifest declares the one completed exchange-wide dataset that readers may expose. `GET /market/freshness` reads it and exposes:

- `trade_date`, `market_sync_id`, `data_state`, `last_synced_at`, `next_sync_at`, `market_status`
- `dashboard_cache_ttl_seconds` — shared contract for backend Redis TTL and frontend TanStack `staleTime`

The snapshot job writes daily prices, DSEX enrichment, and the `LIVE` manifest in one transaction. Pre-open/weekend/holiday use the latest finalized publication; OPEN uses the latest LIVE publication; post-close exposes that same id as FINALIZATION_PENDING until verified finalization promotes it to FINALIZED. Failed syncs roll back and retain the prior id. `data_state` changes do not create a new calculation identity.

Freshness and universe readers both call the shared `resolve_published_market_generation()` resolver. This keeps PRE_OPEN, OPEN, POST_CLOSE, weekend, and holiday selection semantics identical across the two APIs.

---

## Frontend (browser)

### No Next.js server cache (client path)

Market section data loads in the browser. API calls use `NEXT_PUBLIC_API_BASE_URL`. Client hooks do not use App Router `revalidate`, `fetchCache`, or server-side proxy cache for market JSON.

### Dashboard core SSR (selective)

The `/` route server-prefetches a **narrow core slice** before hydration:

| Aspect | Behavior |
|--------|----------|
| Endpoints | `GET /market/freshness` + `GET /dashboard/overview` + `GET /dashboard/sectors` + `GET /dashboard/movers` |
| Server URL | `SERVER_API_BASE_URL` (required in production), e.g. `http://backend-api:8000/api/v1` |
| Fetch mode | `cache: "no-store"` — **no** Next.js Data Cache / ISR for market JSON |
| Timeout | Default 5000ms (`DASHBOARD_CORE_LOADER_TIMEOUT_MS`); partial seed or client-only fallback on slow backend |
| Redis | Still authoritative — internal server fetches hit the same Redis-backed FastAPI routes |
| TanStack seed | `HydrationBoundary` + `initialDataUpdatedAt: fetchedAt` for overview, freshness, sectors, and movers |
| Identity guard | On hydrate, if SSR `last_synced_at` ≠ client freshness/overview → clear market IndexedDB + `syncMarketClientCachesOnBackendUpdate` |
| Cloudflare | Unchanged — HTML, RSC, and API responses bypassed; only `/_next/static/*` cached |

Secondary dashboard sections (heatmap, signals, alerts, sentiment) continue to use **`NEXT_PUBLIC_API_BASE_URL`** via `backendApiGetMarket()` / IndexedDB after hydration.

**Do not** add `export const revalidate` on dashboard routes for market data.

### Market Pulse core SSR (selective)

The `/market-pulse` route server-prefetches a **narrow core slice** before hydration:

| Aspect | Behavior |
|--------|----------|
| Endpoints | `GET /market/freshness` + anonymous `GET /market/pulse/summary` + anonymous `GET /market/pulse/briefing` (no `display_name`, no `previous_snapshot`) |
| Server URL | `SERVER_API_BASE_URL` (required in production), e.g. `http://backend-api:8000/api/v1` |
| Fetch mode | `cache: "no-store"` — **no** Next.js Data Cache / ISR for market JSON |
| Timeout | `PULSE_CORE_LOADER_TIMEOUT_MS`, default **5000ms** (aligned with dashboard core SSR) |
| Redis | Anonymous summary uses the fully versioned `pulse:summary:{exchange}:{strategy_version}:{threshold_version}:{input_schema_version}:{pulse_score_version}:{decision_taxonomy_version}` key; personalized requests bypass shared Redis reads and writes |
| TanStack seed | `HydrationBoundary` + `PULSE_ANONYMOUS_SUMMARY_QUERY_KEY` + `PULSE_ANONYMOUS_BRIEFING_QUERY_KEY` + freshness |
| Generation guard | Seed summary only when `summary.last_synced_at === freshness.last_synced_at`; seed briefing only when reconciled summary is present |
| Identity guard | On hydrate, if SSR `last_synced_at` ≠ client freshness → clear market IndexedDB + `syncMarketClientCachesOnBackendUpdate` |
| Client-only | Personalized briefing (`display_name`), `display_name` greeting, `previous_snapshot` since-last-visit personalization |
| Snapshot writes | Write `localStorage` only when resolved summary generation matches `freshness.last_synced_at`; personalized failures preserve prior snapshot |
| Cloudflare | Unchanged |

**Do not** add `export const revalidate` on market pulse routes for market data.

#### What the Pulse page shows while data changes

| Situation | Page |
|-----------|------|
| New price snapshot, same decision | Keeps the last answer until the new one arrives. The entry boundary hides entry timing, because it was judged on the older price |
| New decision, or a withdrawn one | Never keeps the old answer; shows the loading state |
| Refresh fails, same decision | Keeps the last answer with a notice |
| Freshness not known yet | Loading state, not "unavailable" |
| Summary and freshness disagree | `useMarketPulse` asks once more for whichever was read earlier |
| Dropped connection or 5xx | One retry after 1.5s (`shouldRetryPulse`); a 503 keeps the 20s warm-up retry |

The page sends one shared request per section. It adds a personal request only when
the browser remembers an older decision to compare (`previous_snapshot`). It no
longer sends `display_name`, which only changed a greeting the page does not show.

### API client helpers

Defined in `frontend/lib/api/backend-api-client.ts`:

| Helper | IndexedDB | Use for |
|--------|-----------|---------|
| `backendApiGetMarket()` | Yes, short TTL (`marketCacheMinutes`) | Dashboard, universe, pulse, signals, stock workspace |
| `backendApiGetFresh()` | No | `/market/freshness` and other always-live GETs |
| `backendApiGet()` | Yes, long TTL (`cacheHours`) | Non-market data (e.g. stock search) |

**Convention:** market modules use `*-api.ts` files that call `backendApiGetMarket` or `backendApiGetFresh`. Plain `backendApiGet` is for non-market GETs only.

IndexedDB details:

- Database: `smart-stock-api-cache`, store `responses`
- Key: full request URL including query string
- Market entries: `scope: "market"` + `marketSchemaVersion: 3` (entries with another schema version are ignored automatically)
- Clear all: `clearBackendApiCache()` or `invalidateMarketClientCaches(queryClient)` via `market-cache-coordinator.ts`
- Clear market only: `clearMarketBackendApiCache()` or `syncMarketClientCachesOnBackendUpdate(queryClient)`

### Browser generation hardening

Centralized in `backend-api-client.ts` + `market-cache-coordinator.ts` — **feature hooks must not delete IndexedDB entries directly**.

| Step | Behavior |
|------|----------|
| Freshness observed | `setMarketFreshnessGeneration(market_sync_id ?? last_synced_at)` from `useMarketCacheSyncCoordinator` |
| IndexedDB read (`backendApiGetMarket`) | Validate `marketSchemaVersion === 3`; when freshness is known, compare top-level or nested `meta.market_sync_id` (timestamp fallback during rolling deploys) |
| Schema or generation miss | Delete **only that URL's** IndexedDB entry → deferred `notifyStaleMarketCacheEntry(url)` with `refetchType: "none"` (avoids refetch deadlock inside the active `queryFn`) → fall through to network (never return the stale payload) |
| Generation-aware TanStack reconcile | On freshness load/update, invalidate in-memory queries whose cached data carries a mismatched generation |
| Full sync (`market_sync_id` advances) | `clearMarketBackendApiCache()` + invalidate all `MARKET_TANSTACK_QUERY_ROOTS` |

**Generation metadata:** universe and portfolio responses expose `meta.market_sync_id`; stock workspace and decision support expose top-level `market_sync_id`; dashboard and Pulse retain generation stamps. Query keys for universe, stock workspace and portfolio include the current freshness generation.

**Shared modules:**

| File | Role |
|------|------|
| `lib/market/market-generation.ts` | `responseMatchesMarketFreshness`, `hasMarketGenerationField` |
| `lib/market/market-indexeddb-cache.ts` | `MARKET_INDEXEDDB_SCHEMA_VERSION`, `evaluateMarketIndexedDbEntry` |
| `lib/market/market-cache-url-registry.ts` | API URL → TanStack root mapping for targeted invalidation |
| `lib/market/market-freshness-registry.ts` | Latest observed `last_synced_at` for IndexedDB reads |
| `lib/market/market-cache-notifications.ts` | Stale-entry handler registration (avoids API ↔ coordinator cycles) |

### Market cache coordinator

Central service: `frontend/lib/market/market-cache-coordinator.ts`

| Function | Role |
|----------|------|
| `handleStaleMarketIndexedDbEntry(url, queryClient?)` | Delete one IndexedDB URL + invalidate related TanStack root(s) |
| `reconcileGenerationAwareMarketQueries(queryClient, lastSyncedAt)` | Invalidate generation-stamped TanStack queries that disagree with freshness |
| `syncMarketClientCachesOnBackendUpdate(queryClient)` | Clear **market** IndexedDB entries, then invalidate TanStack market query roots (auto-sync + SSR identity guard). Callers reporting the same generation share one run; a newer generation starts its own |
| `invalidateMarketClientCaches(queryClient)` | Clear **all** IndexedDB + invalidate TanStack market query roots (manual refresh) |
| `refreshMarketClientCaches(queryClient)` | Above + invalidate `market-freshness` (manual refresh path) |

Mounted app-wide via `MarketCacheSyncCoordinator` in `frontend/app/providers.tsx` (uses `useMarketCacheSyncCoordinator`).

**Sync detection:** compare previous vs current `last_synced_at` from `useMarketDataFreshness` (2 min poll, always network via `backendApiGetFresh`). Skip invalidation on first observed value (initial mount only).

**Do not** duplicate sync detection or cache busting in feature hooks or pages — extend the coordinator when adding new market TanStack roots.

### TanStack Query

Global defaults in `frontend/app/providers.tsx`:

- `staleTime` / `gcTime`: `cacheHours` (default 2h) for hooks that do not override

Market hooks override via `frontend/lib/market/market-cache-policy.ts`:

- `staleTime`: `freshness.dashboard_cache_ttl_seconds × 1000` (fallback 10 min)
- `refetchInterval`: same as `staleTime` when `market_status` is `OPEN` or `PRE_OPEN`; otherwise `false`

Freshness hook (`use-market-data-freshness.ts`):

- `staleTime`: 60s
- `refetchInterval`: 2 min (disabled on Market Pulse page hook instance only; app coordinator always polls)

### Manual refresh

**UI:** `MarketDataFreshnessBar` includes a refresh button (disabled during `PRE_OPEN` / `HOLIDAY`).

**Programmatic:** `useMarketCacheRefresh()` → `refreshMarketClientCaches(queryClient)`.

Feature hooks delegate `refetch()` to the same coordinator (no duplicated invalidation logic):

- `useMarketDashboard`
- `useMarketPulse`
- `useMarketUniverse` (and enriched universe via delegation)

`refresh-market-client-caches.ts` re-exports coordinator functions for backward compatibility.

### Configuration (build-time)

| Env var | Default | Purpose |
|---------|---------|---------|
| `NEXT_PUBLIC_MARKET_CACHE_MINUTES` | `10` (clamped 5–10) | IndexedDB TTL for market GETs |
| `NEXT_PUBLIC_MARKET_CACHE_HOURS` | `2` | IndexedDB TTL for non-market GETs; TanStack global default |

Production: rebuild the frontend Docker image after changing `NEXT_PUBLIC_*` values.

---

## TTL alignment (defaults)

With `market_snapshot_interval_minutes=15`:

| Layer | Value | Notes |
|-------|-------|-------|
| Scheduler sync | 15 min | `backend-scheduler` |
| Backend Redis TTL | 600s (10 min) | Capped at 600 even if sync interval grows |
| TanStack market hooks | 600s during OPEN | From `/market/freshness` |
| IndexedDB market GETs | 10 min | Env clamp 5–10; independent of freshness API |
| IndexedDB `/market/freshness` | None | Always network |
| TanStack freshness hook | 60s stale, 2 min poll | In-memory only; drives sync coordinator |
| Sync coordinator reaction | ≤2 min after sync | `last_synced_at` change → market IndexedDB clear, then TanStack invalidation |

Primary freshness drivers: **backend Redis invalidation on data write** and **browser coordinator on `last_synced_at` change**. IndexedDB/TanStack TTL alone are safety nets.

---

## End-to-end sample journey

Scenario: trader opens the dashboard during market hours; a scheduled snapshot runs while they are viewing the page.

**Assumptions:** `REDIS_URL` set, `market_snapshot_interval_minutes=15`, session `OPEN`, defaults above.

### T=0 — User opens `/`

```text
1. useMarketDataFreshness mounts
   → backendApiGetFresh("/market/freshness")     [network, no IndexedDB]
   → TanStack caches freshness 60s

2. useMarketDashboard reads freshness.dashboard_cache_ttl_seconds (=600)
   → sets staleTime/refetchInterval = 600_000 ms for section hooks

3. useDashboardOverview queryFn runs
   → backendApiGetMarket("/dashboard/overview")
   → IndexedDB miss → fetch GET /dashboard/overview
   → Backend: Redis miss → compute from DB → SET dashboard:overview:DSE EX=600
   → Response written to IndexedDB (10 min TTL) and TanStack

4. Parallel section hooks (movers, sectors, …) follow the same pattern
   → Sections that use universe may hit universe:scored:DSE in Redis on backend
```

### T=5 min — TanStack still fresh

```text
User navigates within dashboard
→ TanStack serves in-memory data (staleTime not elapsed)
→ No network, IndexedDB not consulted
```

### T=10 min: Dashboard entries become stale

With a 15-minute snapshot cadence, expiry permits a new read when needed.
Mounted price sections refresh on the reported snapshot cadence. A new
publication detected earlier changes query keys immediately. News checks at
most one minute apart while the page is active, including after close.
Overview and News bypass IndexedDB. The app-level coordinator applies the
server TTL to the persistent market cache. Without a published ID, Dashboard
reads compute directly and do not populate unversioned Redis keys.

### T=15 min — Scheduler runs sync_market_snapshot

```text
backend-scheduler:
  1. Fetch AmarStock LatestPrice + index API
  2. In one transaction, upsert daily_prices, enrich DSEX, and validate coverage
  3. Commit and publish one market_data_generations row only when the snapshot is complete
  4. spawn_rebuild_market_read_cache(DSE)   [fire-and-forget; scheduler returns immediately]
     → rebuild overview (~2s) → sectors (~1s) → movers (~1s) → finished Pulse (~6s) → universe:scored (~15s)
     → publishes generation-specific keys; older generation keys expire

PostgreSQL contains the complete published snapshot and its new `market_sync_id`.
Redis keys update progressively (overview first), with every write fenced to that id.
```

### T=15 min + ≤2 min — Coordinator detects sync (freshness poll)

```text
MarketCacheSyncCoordinator observes new market_sync_id
→ clearMarketBackendApiCache()
→ invalidateMarketTanStackQueries(queryClient)
   → invalidateQueries dashboard, market-universe-rows, market-pulse-*, signals, stock-workspace, portfolio

Active TanStack queries refetch immediately
→ backendApiGetMarket → network (market IndexedDB cleared on sync)
→ Backend: dashboard overview likely Redis hit after rebuild step 1
→ UI updates with new prices (no page reload)
```

### T=15 min — Explorer / scanner / signals same session

```text
useMarketUniverse → invalidated with market-universe-rows
→ backendApiGetMarket("/market/universe-rows")
→ Backend: current generation key hit after rebuild step 4
→ Before that key exists, explicit warming/503; no older decision is shown as current
```

An HTTP 503 from this endpoint is treated as a cache-warm signal: universe consumers wait 20 seconds and retry once, while showing “Market view is warming up.” Other failures are not retried by the universe-specific policy.

---

## Journey: manual admin backfill

```text
1. Operator: python -m app.jobs.backfill_daily_prices --from 2026-06-01 --to 2026-06-05

2. For each date:
   → ingest_daily_prices(invalidate_market_cache=False)   [no Redis churn per day]

3. After loop:
   → spawn_rebuild_market_read_cache(DSE) once

4. Browser users:
   → Coordinator detects new last_synced_at on next freshness poll (≤2 min)
   → clear market IndexedDB + TanStack market queries invalidated automatically
   → Or user clicks refresh on MarketDataFreshnessBar / calls useMarketCacheRefresh() for full IndexedDB wipe
```

---

## Journey: manual refresh (UI or programmatic)

```text
User clicks refresh on MarketDataFreshnessBar (or feature hook refetch()):

1. useMarketCacheRefresh() → refreshMarketClientCaches(queryClient)
   → IndexedDB store cleared entirely
   → invalidateQueries: dashboard, market-universe-rows, market-pulse-*, signals
   → invalidateQueries: market-freshness

2. Active TanStack queries refetch
   → Each queryFn → backendApiGetMarket → network → backend
   → Redis hit or compute-on-miss from current DB

Disabled during PRE_OPEN / HOLIDAY (refresh button only; programmatic refetch still available from hooks).
```

---

## Adding a new market endpoint

### Backend

1. If the response depends on exchange-wide prices, indicators, or signals, assume Redis foundation/presentation caches apply.
2. Add a cache key only if the endpoint is expensive and called frequently; register the key in `market_cache.py` and delete it in `invalidate_market_caches()`.
3. Do not add parallel price-window loops; extend `market_universe` if needed ([market_universe.md](market_universe.md)).

### Frontend

1. Add the fetch function in the appropriate `frontend/lib/api/market-*-api.ts` file.
2. Use `backendApiGetMarket` for trader/market intelligence GETs.
3. Use `backendApiGetFresh` only when the response must never be persisted (like freshness).
4. Wrap in a hook with `staleTime` / `refetchInterval` from `getMarketStaleTimeMs` / `getMarketRefetchIntervalMs`.
5. If the hook introduces a new TanStack root for exchange-wide market data, register it in `MARKET_TANSTACK_QUERY_ROOTS` inside `market-cache-coordinator.ts` and, when the response carries `last_synced_at`, add the root to `GENERATION_AWARE_MARKET_QUERY_ROOTS` and extend `resolveMarketTanStackRootsForUrl`.
6. For manual refresh, use `useMarketCacheRefresh()` — do not call `clearBackendApiCache()`, `deleteCachedApiResponse`, or ad-hoc `invalidateQueries` from feature code.

---

## Operational notes

| Topic | Guidance |
|-------|----------|
| Deploy backend env change | Restart `backend-api` + `backend-scheduler` |
| Deploy frontend cache env | `docker compose build frontend` (build-time `NEXT_PUBLIC_*`) |
| Redis down | Canonical trader intelligence returns explicit unavailable/updating; no HTTP full-universe fallback |
| Pre-deploy browser IndexedDB | Legacy market entries (schema &lt; v3) ignored automatically; generation mismatches delete per URL; full market clear on next `market_sync_id` advance or manual refresh |
| Optional legacy Redis cleanup | After schema-changing deploy, delete only affected keys (e.g. `pulse:summary:*` missing `last_synced_at`) via `redis-cli` — **never** `FLUSHDB` / `FLUSHALL`; PostgreSQL remains source of truth |
| Stock workspace staleness | Generation-specific key and query identity prevent same-day reuse after publication |
| Pulse `previous_snapshot` param | Backend skips Redis read/write for that request (change-detection path) |

---

## Key files

### Backend

| File | Role |
|------|------|
| `app/core/market_cache.py` | Key patterns, `invalidate_market_caches_for_exchange()` |
| `app/core/redis_client.py` | Optional Redis client |
| `app/core/core_config.py` | TTL formula, `REDIS_URL` |
| `app/modules/market_data/market_data_service.py` | Price ingest/create invalidation |
| `app/jobs/ingestion/ingest_daily_market_prices.py` | Snapshot, daily sync, backfill orchestration |
| `app/modules/market_universe/market_universe_service.py` | Foundation cache |
| `app/modules/market_dashboard/market_dashboard_service.py` | Dashboard presentation cache |
| `app/modules/market_pulse/market_pulse_service.py` | Pulse presentation cache |
| `app/modules/stock_details/stock_details_workspace_service.py` | Per-symbol workspace cache |

### Frontend

| File | Role |
|------|------|
| `lib/api/backend-api-client.ts` | IndexedDB + generation validation + `Get` / `GetMarket` / `GetFresh` |
| `lib/frontend-config.ts` | Cache TTL env |
| `lib/market/market-generation.ts` | Generation stamp helpers (`last_synced_at` vs freshness) |
| `lib/market/market-indexeddb-cache.ts` | Market IndexedDB schema version + read verdict |
| `lib/market/market-cache-url-registry.ts` | API URL → TanStack root mapping |
| `lib/market/market-freshness-registry.ts` | Latest observed freshness generation for IndexedDB reads |
| `lib/market/market-cache-coordinator.ts` | Market IndexedDB clear + TanStack invalidation on sync; per-URL stale bust; `MARKET_TANSTACK_QUERY_ROOTS` |
| `hooks/market/use-market-cache-coordinator.ts` | `useMarketCacheSyncCoordinator`, `useMarketCacheRefresh` |
| `components/market/market-cache-sync-coordinator.tsx` | App-level sync listener (mounted in providers) |
| `components/layout/market-data-freshness-bar.tsx` | Freshness chip + manual refresh button |
| `lib/market/market-cache-policy.ts` | TanStack stale/refetch from freshness |
| `lib/market/refresh-market-client-caches.ts` | Re-exports coordinator (backward compat) |
| `hooks/market/use-market-data-freshness.ts` | Freshness polling |
| `app/providers.tsx` | TanStack global defaults + `MarketCacheSyncCoordinator` |
| `lib/api/market-dashboard-api.ts` | Dashboard GET wrappers |
| `lib/api/server-market-api.ts` | Server-only `no-store` market fetch + `getServerApiBaseUrl()` |
| `lib/api/dashboard-server.ts` | `loadDashboardCore()` for dashboard SSR |
| `lib/api/pulse-server.ts` | `loadMarketPulseCore()` for market pulse SSR |
| `features/market-dashboard/dashboard-page-shell.tsx` | Async shell for `/` (legacy `/dashboard` redirects to `/`) |
| `features/market-pulse/market-pulse-page-shell.tsx` | Async shell for `/market-pulse` |
| `features/market-dashboard/components/dashboard-query-hydration.tsx` | TanStack `HydrationBoundary` for dashboard SSR seeds |
| `features/market-pulse/components/pulse-query-hydration.tsx` | TanStack `HydrationBoundary` for pulse SSR seeds |
| `lib/market/build-dashboard-dehydrated-state.ts` | Server-side TanStack dehydrate for freshness, overview, sectors, and movers |
| `lib/market/build-pulse-dehydrated-state.ts` | Server-side TanStack dehydrate for freshness and reconciled anonymous pulse summary |
| `lib/market/pulse-generation.ts` | Re-exports from `market-generation.ts` (pulse SSR compatibility) |
| `lib/market/pulse-query-keys.ts` | Shared pulse TanStack query key builders |
| `features/market-dashboard/components/dashboard-ssr-hydration-guard.tsx` | One-shot TanStack invalidation on SSR freshness/overview mismatch |
| `features/market-pulse/components/pulse-ssr-hydration-guard.tsx` | One-shot TanStack invalidation on SSR freshness mismatch |
| `lib/api/market-universe-api.ts` | Universe GET wrapper |
| `lib/api/market-pulse-api.ts` | Pulse GET wrappers |
| `lib/api/market-data-api.ts` | Freshness + legacy market GET wrappers |

---

## Tests

| Test file | Covers |
|-----------|--------|
| `lib/market/market-indexeddb-generation.test.ts` | Nested/top-level generation validation, schema v3, per-URL stale bust, TanStack reconcile |
| `lib/market/market-cache-coordinator.test.ts` | Market URL classification, sync vs manual IndexedDB clear scope |
| `app/tests/test_dashboard_cache_ttl.py` | TTL clamp formula |
| `app/tests/test_market_universe_contract.py` | Key naming, invalidation deletes all 10 keys |
| `app/tests/test_market_snapshot_workflow.py` | Snapshot orchestration |
| `app/tests/test_backfill_daily_prices.py` | Backfill insert-only behavior |

### PR31 presentation compatibility

Dashboard overview keys carry the narrow `index-v2` contract suffix. The response
includes `index_snapshot_version: 2`; browser overview persistence rejects older
shapes. Other section keys and immutable decision payloads are unchanged. A same-
response, same-index/date summary with missing movement also normalizes older
snapshot DTOs to null before rendering, including SSR. Missing movement stays
unknown without waiting for sentiment; measured zero remains zero. Day OHLC is
omitted because two closing prices do not measure the session's open or extremes.

Overview composition checks the delivered `market_sync_id` of sentiment, movers,
sectors, heatmap and alerts. Explicit mismatches are withheld until ordinary
section refetch or freshness reconciliation restores matching identities. Legacy
missing IDs retain date compatibility. Company-event dates and canonical signal
decision dates remain independently owned; their calendar dates need not equal
the quote session. Pulse presentation cache revision `market-generation-v2`
refreshes the unified leadership wording without changing strategy versions.

Pulse coverage adds optional read-time `quote_session_date` from the projected
quote generation. The visible hero uses this date (legacy fallback: delivered
row quote dates) to explain an earlier quote session while the market is open.
The analysis date remains separate: yesterday's finalized decision with today's
quote does not imply that today's prices are missing. Null new fields are omitted
on legacy serialization; no historical publication is rewritten.

Dashboard composition also retains the delivered overview's quote-session date
and sync timestamp separately from DSEX. A lagging index remains visible with its
own date; turnover/volume and comparison history retain their activity date. A
newer same-index summary can supply activity even when its close is null; missing
fields remain missing instead of borrowing older values. Typed participation uses
that same-session volume while an older index move stays unavailable. Measured
zero remains a real observation.
Current measured breadth and typed interpretation use the overview quote session,
and an older index cannot imply that today's stock quotes are missing. The hero
uses the overview's own sync time; only a date-compatible, identity-compatible
legacy response can borrow freshness time. The exchange's current market status
remains independent. Without overview metadata, the established index/summary
date fallback remains available. Older activity is not called intraday merely
because today's quote session is open.

Pulse leadership descriptions, state, summary and sector-card visibility follow
the measured positive-sector list. Known all-flat/all-declining sectors have no
positive leader; absent sector measurements are unavailable. A legacy `N/A`
placeholder is not a measured leader. No strategy or ranking thresholds change.

Pulse story adds optional `headline_code` and `sector_count` presentation facts.
The existing minimum of three measured constituents applies symmetrically before
counting expanding or declining sectors; existing move thresholds are unchanged.
The count is emitted only when the selected headline reports measured sectors,
and may exceed the three-row sector preview. Both locales format these facts.
Legacy stories without them retain delivered stock direction without parsing an
English headline or assuming one sector. Known breadth with insufficient sector
coverage remains distinct from missing breadth and from a known empty positive
sector side. Null new fields are omitted from legacy serialization.

Pulse sector arithmetic uses the same-session `UniverseSessionRead.change_percent`
decimal when present (persisted price percentages use `Numeric(10,4)`), carried
privately to presentation rows. Older/missing stored percentages retain the
delivered technical value's decimal spelling; no epsilon or four-decimal
quantization is applied to those values or their means. This does not reconstruct
precision absent from a legacy float. Exact rational sums/means determine sector
sign, ordering and strict `> +0.20%` / `< -0.15%` counts. All sector story, flow,
leadership and summary outputs share those means and the existing three-measured-
constituent minimum. Float conversion is confined to display. Genuine nonzero
sector means below0.01% display a signed bound (`+<0.01%` / `-<0.01%`) in flow and
leader labels; unrelated stock labels and all public DTO types stay unchanged.

The targeted Redis Pulse response/summary revision is `market-generation-v4`.
Persisted full-Pulse/briefing browser keys carry local `#pulse-sector-exact-v4`;
HTTP URLs, summaries, other cache populations and normal cache hits are unchanged.
Old entries need no global flush. Deploy the corrected backend before the client
cache revision so the new local key is populated from the corrected authority.

For absent stored percentages, the technical builder now also captures an exact
ratio before float subtraction/division. Stored percentage wins; otherwise stored
monetary change wins over close difference. A nonzero explicit previous close
wins over the prior valid historical row; historical fallback follows the same
raw or verified-adjusted analytical close basis as the existing builder. Ratio
division is rational, including repeating results. `price_change_percent_ratio`
is optional technical/canonical metadata with string `numerator`/`denominator`,
and survives JSON/cache reconstruction without denominator approximation.

Existing numeric technical fields retain their versioned engine/replay behavior;
this additive precision basis does not change recommendations. Pulse comparisons
and formatted change labels prefer the exact ratio. Null metadata is omitted, so
old immutable publication bytes/hash remain valid and are never rewritten. An
old canonical row with no stored percentage or exact ratio cannot manufacture an
exact basis from rounded fields: stock breadth remains available, sector means
are withheld (including mixed old/new constituents), and a localized note explains
the missing exact source basis. Legacy standalone percentages remain readable.
