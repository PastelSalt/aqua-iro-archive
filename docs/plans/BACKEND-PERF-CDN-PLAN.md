# Backend Performance, Maintainability & Vercel CDN Plan

**Companion Audit:** [BACKEND-PERF-CDN-AUDIT.md](./BACKEND-PERF-CDN-AUDIT.md)  
**Target Outcomes:**

1. Cut tested 25-device mobile load time from **2.84 s** to **< 1.2 s** (no artificial multi-second startup lock, minimal critical-path transfer).
2. Reduce Vercel **Static Deploy Size** from **121.95 MB** to **< 65 MB**, slash **Vercel CDN Fast Data Transfer & Edge Requests** by **60–80%**, and cut **Function Invocations & Cold-Start Weight** (`28.34 MB` -> **< 9 MB**) for sustainable Hobby-plan operation.
3. Harden DB queries, indexes, caching config, timeouts, and CI budgets for long-term maintainability.

---

## Decision Points Before Execution

Two product/architecture choices have UX or CSP trade-offs and should be confirmed before coding Phase 1/2:

1. **Splash Screen Behavior ([Splash.astro](../../src/components/chrome/Splash.astro)):**
   - **Recommended:** Keep the branded Splash visual intact _or_ show a fast **non-blocking / `< 500 ms` intro** (`STUDIO_MS = 250ms`, `MIN_MS = 400ms`, zero blocking `requestIdleCallback`/asset gate) with immediate tap/click dismissal — OR remove the automatic splash timer on first paint so `/` is interactive immediately while keeping Splash available via `Help -> Replay tour`.
2. **Japanese Fonts (`359` `.woff2` slices = `7.56 MB` + `273.6 KB` `jp.css`):**
   - **Option A (Recommended for Vercel CDN Quota):** Load `Zen Maru Gothic` (`500`, `700`) and `Shippori Mincho` (`700`) directly from `fonts.googleapis.com` / `fonts.gstatic.com` (extending CSP `style-src` + `font-src` in [vercel.json](../../vercel.json)) with `font-display: swap`. Removes **359 files (`7.56 MB`)** and **273.6 KB CSS** from Vercel CDN completely.
   - **Option B (Stay 100% self-hosted):** Keep local `/fonts/jp.css`, rename/hash it as `/fonts/jp.<hash>.css` with `max-age=31536000, immutable`, and consider dropping `Shippori Mincho` (used only on hero/farewell JP display lines) or limiting weights to trim `.woff2` Edge Requests.

---

## Phase 1 — Eliminate Startup Delay & Serverless Cold-Start Bloat

**Expected impact:** Removes the ~`2.82 s` Splash stall on mobile testers, cuts `_render.func` from **28.34 MB** to **< 9 MB (-68%)**, and stops eager background image bursts on Home.

### 1.1 Unblock First Paint in `Splash.astro` & `Base.astro`

- **Files:** [src/components/chrome/Splash.astro](../../src/components/chrome/Splash.astro), [src/layouts/Base.astro](../../src/layouts/Base.astro)
- **Changes:**
  - Reduce or remove the `STUDIO_MS` (`600 ms`) + `MIN_MS` (`1600 ms`) + `620 ms` curtain cascade so the home page is interactive quickly (e.g., compact `< 450 ms` reveal on `/`, or opt-in on `tour_replay`).
  - Do **not** render hidden splash `<img>` elements with `loading="eager"` or `1440px` `background-image` across every subpage (`/streaming`, `/messages`, `/arts`, etc.). Render Splash KV with responsive sizing (`width: 720` webp for mobile/default, or lazy-inject `background-image` only when `html.dataset.splash !== 'seen'`) and mark splash logos `loading="lazy"` except when Splash is active on `/`.

### 1.2 Strip Unused Runtime `sharp` (`19.42 MB`) & Lazy-Load `labels`/`obscenity`

- **Files:** [astro.config.ts](../../astro.config.ts), [src/server/labels.ts](../../src/server/labels.ts), [src/server/board/filter.ts](../../src/server/board/filter.ts)
- **Changes:**
  - Keep Astro's build-time `sharp` image service for prerendering, while excluding runtime `sharp` / `@img` from the `@astrojs/vercel` serverless function trace (use Astro's `passthroughImageService()` or Vercel adapter/Rollup external exclude for SSR routes since **zero** on-demand SSR routes render `astro:assets` images — verified in [prune-assets.ts:25-26](../../scripts/prune-assets.ts#L25-L26)). Verify `_render.func` drops by ~`19.42 MB` while `npm run build` still optimizes static images cleanly.
  - Lazy-construct the `obscenity` `RegExpMatcher` inside [filter.ts](../../src/server/board/filter.ts) on first `runFilter()`/`testSentence()` call instead of top-level module evaluation, so read/analytics routes don't pay regex compilation on cold start.
  - Ensure [labels.ts](../../src/server/labels.ts) caches cleanly and only parses YAML/streams when Keeper insights routes run (it is already dynamically excluded from public API routes, verify no accidental static import pulls it into `/api/hi` or `/api/messages`).

### 1.3 Stop Eager Preloading of Hidden Home Hero Outfits

- **Files:** [src/pages/index.astro](../../src/pages/index.astro#L563-L573)
- **Changes:**
  - Remove the `2.5 s` `arm()` timer that forces all 4 hidden full-body outfits (`full-01`, `full-06`, `full-07`, `3d-heart`) from `loading="lazy"` to `loading="eager"`.
  - Load alternative outfit `<Picture>` elements **only when selected** by the user (`select` change) or activated by the `8 s` rotation / Aqua Time date match (`show(n)` already eagerly flips `cur` on switch!). Saves **~280–354 KB** per mobile homepage visit.

---

## Phase 2 — Vercel CDN Bandwidth, Font & Static Asset Optimization

**Expected impact:** Reduces `.vercel/output/static` from **121.95 MB** to **< 65 MB**, eliminates repeat Edge Requests for immutable assets, and reduces page weight on `/`, `/arts`, and `/streaming`.

### 2.1 Harden CDN Cache Headers in `vercel.json`

- **File:** [vercel.json](../../vercel.json)
- **Changes:**
  - Add immutable / long-TTL CDN rules for static deploy artifacts that only change on rebuild:
    - `/data/(.*)` -> `public, max-age=86400, s-maxage=31536000, stale-while-revalidate=86400`
    - `/aqua-time.json`, `/talk.json` -> `public, max-age=3600, s-maxage=31536000, stale-while-revalidate=86400` (Vercel purges edge cache automatically on every deploy, while browser short `max-age` prevents stale client views after a push)
    - `/og/(.*)` -> `public, max-age=604800, s-maxage=31536000, stale-while-revalidate=604800`
    - `/favicon.svg`, `/apple-touch-icon.png` -> `public, max-age=604800, s-maxage=31536000`
    - `/robots.txt`, `/sitemap-(.*).xml` -> `public, max-age=3600, s-maxage=86400`
  - Upgrade `/fonts/jp.css` (if kept self-hosted) to versioned path or `s-maxage=31536000, stale-while-revalidate=604800` so Vercel Edge never revalidates daily.

### 2.2 Font Delivery Optimization (Selected Option A or B)

- **Files:** [astro.config.ts](../../astro.config.ts), [src/pages/fonts/jp.css.ts](../../src/pages/fonts/jp.css.ts), [src/layouts/Base.astro](../../src/layouts/Base.astro), [vercel.json](../../vercel.json)
- **Option A:** Move `--font-maru` (`500`, `700`) and `--font-mincho` (`700`) to Google Fonts stylesheet (`<link rel="stylesheet" href="https://fonts.googleapis.com/css2?..." media="print" data-jp-fonts />`) with `preconnect` and CSP `style-src` / `font-src` allowing `https://fonts.googleapis.com` and `https://fonts.gstatic.com`. Drops **359 `.woff2` files (`7.56 MB`)** and `273.6 KB` CSS from Vercel CDN completely.
- **Option B:** Keep local Astro Fonts, add `mincho` weight-trimming/fallback or `Cache-Control` `s-maxage=31536000`, and preload only `Fredoka`.

### 2.3 Fix Cross-Platform Asset Pruning & Image Sizes

- **Files:** [scripts/prune-assets.ts](../../scripts/prune-assets.ts), [src/pages/arts.astro](../../src/pages/arts.astro), [src/pages/index.astro](../../src/pages/index.astro)
- **Changes:**
  - Fix Windows path matching in `prune-assets.ts` (`const norm = f.replace(/\\/g, '/')` before checking `norm.includes('/_astro/')`). Immediately reclaims **40.62 MB** (`194` unreferenced original images) on Windows builds, bringing `121.95 MB` down to **~81 MB** before font/image savings!
  - In [arts.astro](../../src/pages/arts.astro#L44-L79), reuse the resolved `1600px` URLs from `sections` in `featuredLarge` via a `Map<string, string>` instead of running duplicate `getImage()` calls, and replace fixed `<Image class="gallery__banner-img" width={1200} quality={55} />` with `<Picture widths={[480, 900]} sizes="(max-width: 760px) 100vw, 1200px" formats={['avif', 'webp']} fallbackFormat="webp" quality={60} />`.
  - In [index.astro](../../src/pages/index.astro#L388-L396), render `.vn-card__art` chapter cards with `<Picture formats={['avif', 'webp']} fallbackFormat="webp" quality={68} ... />` (`kv-5th-fes` card alone currently serves `361 KB` WebP on Home).

### 2.4 Defer Idle JSON Fetches & Shrink `/streaming` HTML

- **Files:** [src/components/chrome/AquaTime.tsx](../../src/components/chrome/AquaTime.tsx), [src/components/talk/DialogueBox.tsx](../../src/components/talk/DialogueBox.tsx), [src/pages/aqua-time.json.ts](../../src/pages/aqua-time.json.ts), [src/pages/streaming.astro](../../src/pages/streaming.astro)
- **Changes:**
  - **Aqua Time (`131.1 KB`):** Instead of downloading the full `131.1 KB` 6-year archive index `4.5 s` after page load on every session just for the "On this day" toast, split a tiny prerendered `/on-this-day.json` (~`2–4 KB` keyed by `MM-DD`) or fetch `/aqua-time.json` **only when the user opens the TIME deck**. Saves `~128 KB` per first session across devices.
  - **Talk with Aqua (`33.2 KB`):** Keep the initial greeting SSR'd (already done) and fetch `/talk.json` only on `pointerenter`/`focus`/`click` on `.dialog-box` rather than unconditionally on `client:idle` across every page.
  - **`/streaming` (`511.6 KB` HTML):** Paginate/window the initial SSR list (e.g., render the most recent year or first `100` rows in HTML + Show More) while hydrating search/year filtering seamlessly from the cached `/data/stream-search.json` (`168.2 KB`), cutting initial `/streaming` HTML from `511.6 KB` to `~120 KB`.

---

## Phase 3 — Backend API, Analytics & Database Optimization

**Expected impact:** Cuts `/api/hi` serverless invocations by **50–70%**, cuts `/messages` API round trips from `N` pages + `count` to **1 cached request**, eliminates `60` correlated DB subqueries & duplicate `3×` CTE scans in Keeper, and adds missing Postgres indexes.

### 3.1 Batch Analytics Beacons & Validate Before DB

- **Files:** [src/lib/analytics.ts](../../src/lib/analytics.ts), [src/scripts/global.ts](../../src/scripts/global.ts), [src/pages/api/hi.ts](../../src/pages/api/hi.ts)
- **Changes:**
  - In `lib/analytics.ts`, coalesce the initial `page_view` with immediate CWV/startup events by waiting a short micro-window (`e.g., 2.5 s` or flush immediately on `visibilitychange` / `pagehide` / `astro:before-swap` / `queue.length >= 25`) OR keep `page_view` queued so `page_view` + `LCP`/`FCP`/`TTFB` travel in **1 batch** instead of 2–4 separate `POST /api/hi` requests per page view (preserving bounce/short-visit tracking via guaranteed `visibilitychange` + `pagehide` `sendBeacon` flushes).
  - In [api/hi.ts](../../src/pages/api/hi.ts#L72-L84), validate beacon structure/shape (`b.v`, `Array.isArray(b.e)`, at least 1 valid `EVENTS` entry) _before_ calling `await saltFor(d, localDay())` so empty/junk beacons never touch Neon.
  - In `saltFor()` / `analytics.ts`, keep caching the day's salt in memory per instance.

### 3.2 Consolidate `/api/messages` Requests, Caching & `postNote()` Ordering

- **Files:** [src/pages/api/messages/index.ts](../../src/pages/api/messages/index.ts), [src/server/board/list.ts](../../src/server/board/list.ts), [src/server/board/post.ts](../../src/server/board/post.ts), [src/components/board/BoardApp.tsx](../../src/components/board/BoardApp.tsx)
- **Changes:**
  - Read `board_cache_s` via `getSettings(db)` in `GET /api/messages` (defaulting to **`60`** instead of `10` for `DEFAULTS.board_cache_s`, with `stale-while-revalidate=300`) so `board_cache_s` actually controls CDN caching and Keeper settings work end-to-end. Also cache `/api/messages/count` with `s-maxage=60, stale-while-revalidate=300`.
  - Allow `listNotes()` up to `limit=100` (or `200`) and return `{ items, nextCursor, total, nextCrewNo, paused }` on `cursor == null` in **one** response:
    - Run `boardCounts()` **only when `cursor == null`** (saving 2 DB queries per cursor page) and combine `count(*)` + `max(crew_no)` into a single SQL statement:
      ```sql
      SELECT count(*) FILTER (WHERE status = 'visible')::int AS total, max(crew_no) AS last FROM messages;
      ```
    - `BoardApp.tsx` reads `paused` from the first `/api/messages` response, eliminating the extra `GET /api/messages/count` request on `/messages`.
  - Reduce `seed` range for `sort=random` from `1..50` to `1..10` to boost Vercel Edge CDN cache hit rate by `5×` while keeping board variety.
  - In [post.ts](../../src/server/board/post.ts):
    1. Run synchronous `checkText(input.body, { maxLen: 300, maxLines: 20 })` pre-check (for empty/link/personal/emoji) _before_ `getSettings()` / `verifyTurnstile()` when obviously invalid, then re-verify against DB `s.max_len`/`s.max_lines`.
    2. Run `rate` query (`Step 8`) and `dup` check (`Step 9`) in `Promise.all(...)`.

### 3.3 Missing DB Indexes & Keeper/Dashboard Query Cleanup

- **Files:** [src/server/db/schema.ts](../../src/server/db/schema.ts), new migration `db/migrations/0003_perf_indexes.sql`, [src/server/board/moderation.ts](../../src/server/board/moderation.ts), [src/server/analytics.ts](../../src/server/analytics.ts), [src/pages/api/admin/stats.ts](../../src/pages/api/admin/stats.ts)
- **Changes:**
  - Create `db/migrations/0003_perf_indexes.sql` (matching `schema.ts`):
    - `messages_created_at_idx` on `messages (created_at)`
    - `messages_removed_at_idx` on `messages (removed_at) WHERE status = 'removed'`
    - `reports_open_msg_idx` on `reports (message_id) WHERE resolved_at IS NULL`
    - `reports_created_at_idx` on `reports (created_at)`
    - `app_errors_at_idx` on `app_errors (at)`
    - `analytics_events_env_time_idx` on `analytics_events (environment, occurred_at)`
  - Rewrite `boardStats()` in `moderation.ts` from 60 correlated subqueries to 2 grouped SQL queries (`GROUP BY date_trunc('day', created_at)` joined with `generate_series`).
  - Refactor `insights()` + `GET /api/admin/stats` to compute `dailyRows` **once** (passing an optional `fromDay` + single shared `DayRow[]` or filtered SQL CTE) instead of executing the 16-branch `aggregateRaw` CTE **3 times** per Keeper load, and clamp `visitors()` read window to only `Math.max(days * 2, chartLookbackDays)` when `rangeId` doesn't need 365 days of `prop` rows.

---

## Phase 4 — Maintainability, Reliability & CI Guardrails

**Expected impact:** Prevents silent regressions, catches CDN/bundle bloat before merging, and aligns DB/serverless failure handling.

### 4.1 Database Timeouts, Pool Limits, Error Logging & Region Check

- **Files:** [src/server/db/http.ts](../../src/server/db/http.ts), [src/server/db/pool.ts](../../src/server/db/pool.ts), [src/pages/api/messages/index.ts](../../src/pages/api/messages/index.ts), [vercel.json](../../vercel.json)
- **Changes:**
  - Add `signal: init.signal ?? AbortSignal.timeout(8000)` inside `neonConfig.fetchFunction` in `http.ts` so stalled upstream sockets fail cleanly rather than hanging 30 s.
  - Set bounded serverless pool options in `pool.ts`: `max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 5_000`.
  - Pass `db()` (instead of `null`) into `logError` in non-DB failure paths, and add best-effort `logError` logging in `/api/messages/count` + structured `X-Track: dropped:error` diagnostics in `/api/hi`.
  - Verify actual Neon DB region via dashboard/env vs [vercel.json](../../vercel.json#L4) (`sin1`); update `regions` if Neon lives in another region (e.g., `iad1` US-East vs `hnd1`/`sin1` APAC).

### 4.2 Shared Analytics Event Registry & `/api/health` Endpoint

- **Files:** new `src/lib/analytics-events.ts`, [src/lib/analytics.ts](../../src/lib/analytics.ts), [src/server/analytics.ts](../../src/server/analytics.ts), new `src/pages/api/health.ts`
- **Changes:**
  - Single `EVENT_NAMES` `as const` tuple in `src/lib/analytics-events.ts` imported by both client (`EventName` union) and server (`EVENTS` Set) — zero drift.
  - Add lightweight `GET /api/health` (`prerender = false`, `SELECT 1`, `Cache-Control: no-store`, returns `{ ok, ts }`) with no Better Auth import for synthetic monitoring.

### 4.3 Expand Build Budgets & Ops Docs

- **Files:** [scripts/check-budget.ts](../../scripts/check-budget.ts), [docs/RUNBOOK.md](../../docs/RUNBOOK.md), [package.json](../../package.json)
- **Changes:**
  - Expand `scripts/check-budget.ts` (keeping all existing JS gzip checks) to fail if:
    - Any static HTML page exceeds a defined threshold (e.g., `250 KB` raw)
    - `.vercel/output/static` (or `dist/client`) exceeds **70 MB** total
    - `.vercel/output/functions/_render.func` exceeds **12 MB** uncompressed
  - Optionally document Neon/Vercel region verification, CDN header checks (`curl -sI`), and add the missing `scripts/reset-password.ts` script noted in [docs/RUNBOOK.md](../../docs/RUNBOOK.md#L48).

---

## Verification & Success Criteria

After implementing the approved phases:

1. **Static & Type Checks:** `npm.cmd run lint`, `npm.cmd run contrast`, `npm.cmd run typecheck` (`0` errors).
2. **Test Suite:** `npx.cmd vitest run --fileParallelism=false` (plus new unit/integration tests for consolidated `/api/messages`, `/api/hi` validation ordering, `boardStats`, and `dailyRows` reuse).
3. **Full Build & Bundle Audit:**
   - `npm.cmd run build` (must report `prune-assets` removing the `40.62 MB` unreferenced images on Windows cleanly).
   - `npm.cmd run budget` (passes JS, HTML, static MB, and `_render.func` MB gates).
   - Verify `.vercel/output/static` <= **70 MB** (or **< 65 MB**) and `.vercel/output/functions/_render.func` **< 12 MB**.
4. **Local Preview Header & Network Audit (`npm.cmd run preview` / `keeper:preview` + Playwright mobile Lighthouse/WebPageTest re-test post-deploy):**
   - Inspect built `.vercel/output/config.json` / `curl` headers to confirm `Cache-Control` on `/aqua-time.json`, `/talk.json`, `/data/*`, `/og/*`, `/fonts/jp.css`, `/api/messages`, `/api/health`.
   - Measure `/` cold mobile load with 25-device / Moto G Power throttling: verify startup-to-interactive drops well under **1.5 s**, zero unrequested outfit downloads, and single batched telemetry beacon on normal navigation.
