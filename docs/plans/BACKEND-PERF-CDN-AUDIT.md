# Backend Performance, Maintainability & Vercel CDN Audit

**Date:** 2026-12-03  
**Scope:** Backend runtime (`_render.func`, API routes, Drizzle/Neon Postgres, middleware, CI/ops) and Vercel CDN/static delivery across all 12 static routes, 3 static data/font endpoints, and 21 SSR/API routes.  
**Triggered by:**

1. Third-party 25-device mobile test averaging **2.84 s** load time.
2. High Vercel CDN consumption (Fast Data Transfer, Fast Origin Transfer, Edge Requests, and Function Invocations) unsustainable on Hobby/free-tier quotas.

---

## Executive Summary

The **2.84 s** mobile latency and the **high Vercel CDN burn** share overlapping root causes rather than stemming from a single slow API endpoint:

| Symptom                                 | Verified Root Causes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| :-------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **2.84 s mobile load time**             | 1. **Artificial 2.82 s Splash gate** on every fresh session/test device (`STUDIO_MS 600ms + MIN_MS 1600ms + 240ms + 380ms = 2,820 ms`, capped at `3,200 ms`) in [Splash.astro](../../src/components/chrome/Splash.astro), plus 4 eager Splash images (`100.6 KB` 1440px KV + 3 logos) downloaded on every route.<br>2. **Monolithic 28.34 MB serverless function** ([_render.func](../../astro.config.ts)) carrying **19.42 MB (68.5%)** of unused runtime `sharp`/`@img` binaries and a `274 KB` eagerly-parsed YAML/JSON `labels` chunk, hurting cold starts on `/api/*` and `/keeper/*`.<br>3. **Post-load mobile waterfall & heavy HTML**: Home eager-loads all 5 hidden full-body hero outfits at `2.5 s` (`354 KB`), fetches `/talk.json` (`33.2 KB`) on idle and `/aqua-time.json` (`131.1 KB`) at `4.5 s`; `/streaming` ships `511.6 KB` HTML; `/arts` references `57.21 MB` of images.                                                                                                                                                                                                                                                                                                      |
| **Excessive Vercel CDN & origin usage** | 1. **Missing `Cache-Control` headers** in [vercel.json](../../vercel.json) on `/aqua-time.json` (`131.1 KB`), `/talk.json` (`33.2 KB`), `/data/stream-search.json` (`168.2 KB`), `/og/*.jpg` (`~897 KB` total), `/favicon.svg`, `/apple-touch-icon.png`, and `robots.txt`; short `max-age=86400` on `/fonts/jp.css` (`273.6 KB`).<br>2. **359 self-hosted `.woff2` Japanese font slices (`7.56 MB`)** via `/fonts/jp.css` (`273.6 KB` raw / `90.2 KB` gzipped, `364` `@font-face` rules) generating dozens of Edge Requests per uncached Japanese visit.<br>3. **Windows deploy bloat**: [prune-assets.ts](../../scripts/prune-assets.ts) checks POSIX `f.includes('/_astro/')`, skipping all pruning on Windows and leaving **194 unreferenced images (`40.62 MB`)** in `.vercel/output/static` (`121.95 MB` total vs `80 MB` documented target).<br>4. **Chatty origin APIs**: `POST /api/hi` fires multiple unbatched requests per page view (immediate `page_view` + 5 CWV callbacks + `page_dwell`) and hits Neon _before_ validating event payloads; `/messages` executes multiple sequential `/api/messages` + `/api/messages/count` origin requests with a hardcoded `s-maxage=10` edge TTL. |

---

## 1. Build & Static Asset Footprint Audit

Measured directly against the built output in `dist/` and `.vercel/output/`:

### 1.1 Total Static Deploy Footprint

- **`.vercel/output/static` total size:** **121.95 MB** (exceeds the documented `80 MB` budget referenced in [prune-assets.ts](../../scripts/prune-assets.ts#L4)).
- **`dist/` breakdown by extension:**

| Extension | File Count | Total Size | Notes                                                                                         |
| :-------- | ---------: | ---------: | :-------------------------------------------------------------------------------------------- |
| `.webp`   |        999 |   62.35 MB | Resized gallery/hero/card variants                                                            |
| `.jpg`    |        184 |   36.98 MB | Unpruned source originals + `public/og/*.jpg`                                                 |
| `.avif`   |        393 |   11.42 MB | Gallery & Home hero `<Picture>` AVIF variants                                                 |
| `.woff2`  |        360 |    7.59 MB | `1` Fredoka (`29 KB`) + `359` Zen Maru Gothic & Shippori Mincho slices (`7.56 MB`)            |
| `.html`   |         13 |    2.15 MB | Prerendered static routes                                                                     |
| `.js`     |         60 |    0.48 MB | Client islands & scripts                                                                      |
| `.css`    |          3 |    0.44 MB | Shared `_astro/Seam.*.css` (`147.5 KB`), `/fonts/jp.css` (`273.6 KB`), Keeper CSS (`33.3 KB`) |
| `.json`   |          3 |    0.32 MB | `stream-search.json` (`168.2 KB`), `aqua-time.json` (`131.1 KB`), `talk.json` (`33.2 KB`)     |

### 1.2 Windows Asset-Pruning Bug (`40.62 MB` Wasted)

In [scripts/prune-assets.ts](../../scripts/prune-assets.ts#L34):

```ts
if (!f.includes('/_astro/') || !IMG.test(f)) continue;
```

On Windows (`path.join`), paths use backslashes (`dist\client\_astro\...`), so `f.includes('/_astro/')` is **always false**. Simulating POSIX path matching against the current `dist/client` shows:

- **Referenced `_astro/` images:** `1,373` files (**69.43 MB**)
- **Unreferenced `_astro/` images missed by pruning:** **194 files (40.62 MB)** (primarily unreferenced source `.jpg` originals from `src/assets`, such as `music-umisea-ryuuu.*.jpg` at `704 KB`, `music-summer-2022.*.jpg` at `686.1 KB`, `kv-hololive-vtubers.*.jpg` at `675 KB`, `music-stay-blue.*.jpg` at `663.1 KB`, `music-spice-love.*.jpg` at `614.8 KB`).

### 1.3 Per-Page HTML, CSS, JS & Image Footprint (`dist/client`)

Note: `npm run budget` ([scripts/check-budget.ts](../../scripts/check-budget.ts)) currently only sums **gzipped JS** (`78.4 KB` on `/`, `47.7–59.6 KB` elsewhere) and ignores HTML size, image bytes, and font/JSON requests.

| Route              |        HTML Raw (Gzip) | Inline Style | Inline JS | `<img>` (Eager) | Unique `_astro` Image Refs | Shared CSS | Routed JS Raw |
| :----------------- | ---------------------: | -----------: | --------: | --------------: | -------------------------: | ---------: | ------------: |
| `/` (`index.html`) |     104.5 KB (27.9 KB) |       4.1 KB |   13.6 KB |          39 (7) |               73 (2.77 MB) |   147.5 KB |      164.0 KB |
| `/about`           |     107.5 KB (27.5 KB) |       4.1 KB |    8.4 KB |          30 (6) |               72 (2.41 MB) |   147.5 KB |       66.1 KB |
| `/clips`           |     171.8 KB (26.0 KB) |       4.1 KB |    8.3 KB |          46 (8) |               20 (0.64 MB) |   147.5 KB |       64.3 KB |
| `/discography`     |     255.7 KB (41.3 KB) |       4.2 KB |   16.1 KB |          73 (6) |              138 (3.78 MB) |   147.5 KB |       65.8 KB |
| `/streaming`       | **511.6 KB (87.6 KB)** |       4.1 KB |    8.4 KB |          10 (5) |               20 (0.63 MB) |   147.5 KB |       69.3 KB |
| `/events`          |     153.8 KB (31.9 KB) |       4.1 KB |    8.4 KB |          82 (6) |              118 (4.77 MB) |   147.5 KB |       63.8 KB |
| `/arts`            | **393.6 KB (64.0 KB)** |       4.1 KB |    8.4 KB |        222 (12) |       **1,040 (57.21 MB)** |   147.5 KB |       64.1 KB |
| `/messages`        |      75.8 KB (20.2 KB) |       4.1 KB |    8.4 KB |          10 (5) |               20 (0.67 MB) |   147.5 KB |       83.3 KB |
| `/credits`         |     136.5 KB (29.3 KB) |       4.1 KB |    8.4 KB |          10 (5) |               18 (0.40 MB) |   147.5 KB |       62.5 KB |
| `/privacy`         |      76.8 KB (21.5 KB) |       4.1 KB |    8.3 KB |          10 (5) |               18 (0.40 MB) |   147.5 KB |       62.5 KB |

Key static asset findings:

- **`/` (Home) image weight:** Largest image refs on `/` are chapter card `kv-5th-fes` (`361.0 KB` WebP), `music-aqua-iro-palette` (`197.9 KB`), `music-kimiiro-princess-art` (`134.1 KB`), `anniv-4th-booota` (`113.7 KB`), and splash KV `music-indoor-kei` (`100.6 KB`).
- **`/streaming` HTML bloat (`511.6 KB`):** All `639` stream rows are prerendered into static DOM markup _and_ duplicated in `/data/stream-search.json` (`168.2 KB`) fetched when typing.
- **`/arts` build & HTML bloat (`393.6 KB` HTML, `1,040` image refs = `57.21 MB`):**
  1. [src/pages/arts.astro](../../src/pages/arts.astro#L44-L79) calls `getImage({ ..., width: ...1600, format: 'webp', quality: 76 })` inside `sections` and then repeats `getImage(...)` in `featuredLarge` instead of reusing the map.
  2. Each of the 9 section banners renders `<Image ... width={1200} quality={55} />` without responsive `widths` or AVIF, serving `1200px` banners to 390px phones.
- **`public/og/*.jpg`:** Largest OG images (`default.jpg`, `home.jpg`, `aqua-iro-archive-card.jpg`) are `180 KB` each (`~897 KB` total across 10 files) and lack long `Cache-Control` headers for crawlers/unfurlers.

---

## 2. Mobile Latency Breakdown (Why Devices Average 2.84 s)

Third-party synthetic mobile testers launch fresh browser contexts with empty `localStorage`/`sessionStorage`, hitting the exact first-visit path on `/`:

1. **Artificial 2.82 s Splash Screen Gate ([Splash.astro](../../src/components/chrome/Splash.astro#L146-L248)):**
   - Because `sessionStorage.getItem('aia:splash') !== '1'`, `html[data-splash]` is unset and Splash stays visible as a full-screen overlay (`z-index: var(--z-splash)`).
   - For a first-time visitor (`full = true` and `motion = on`), `Splash.astro` waits:
     - `STUDIO_MS` (`600 ms`) -> `startLoad()`
     - `Math.max(250, MIN_MS - elapsed)` where `MIN_MS = 1600 ms` (plus `MAX_MS = 3200 ms` safety cap)
     - `240 ms` pre-tide delay + `380 ms` tide transition before calling `showTitle()`.
   - Total scripted wait before interactivity = **`2,820 ms`** (~**2.84 s** including initial HTML/asset TTFB!), even when the page is already ready to paint!
   - Even after dismissing Splash, returning sessions (`full = false`) still wait at least `1,600 ms + 280 ms + 620 ms` (`2.5 s`) unless `aia:splash === '1'` in `sessionStorage`.
   - Every page in [Base.astro](../../src/layouts/Base.astro#L193) embeds Splash HTML + 3 `loading="eager"` `<Image>` logos (`moekoworks` `height=56` `[1,2]`, `channel` `width=320` `[1,2]`, `moekoworks` `height=40` `[1,2]`) + inline background `music-indoor-kei` (`width: 1440`, `100.6 KB`). Browser preload scanners download these even when returning visitors have `data-splash="seen"`.

2. **Home Eager Background Preloads ([src/pages/index.astro](../../src/pages/index.astro#L563-L573)):**
   - At `2,500 ms`, `arm()` iterates all hidden hero outfits (`full-01` `75.6 KB`, `full-06` `62.6 KB`, `full-07` `66.0 KB`, `3d-heart` `75.9 KB` + AVIF fallbacks) and sets `img.loading = 'eager'`, burning mobile bandwidth and CDN transfer even if the user never switches outfits.
   - At `client:idle`, [DialogueBox.tsx](../../src/components/talk/DialogueBox.tsx#L62) fetches `/talk.json` (`33.2 KB`), and at `4,500 ms`, [AquaTime.tsx](../../src/components/chrome/AquaTime.tsx#L114-L128) fetches `/aqua-time.json` (`131.1 KB`) solely to check if today matches an "On this day" toast.

3. **Uncompressed / Render-Unoptimized Non-Critical Font Transfer (`/fonts/jp.css`):**
   - [Base.astro](../../src/layouts/Base.astro#L173) loads `/fonts/jp.css` (`273.6 KB` raw / `90.2 KB` gz) via `media="print"` swapped to `media="all"` in [global.ts](../../src/scripts/global.ts#L13). Once toggled on, Chromium/WebKit scans `364` unicode-range `@font-face` rules and fetches every glyph range present in DOM across `Zen Maru Gothic` (`500`, `700`) and `Shippori Mincho` (`700`) — backed by `359` self-hosted `.woff2` files (`7.56 MB`). On first visit, dozens of `.woff2` HTTP requests compete on the mobile connection and count against Vercel Edge Requests + Fast Data Transfer.

---

## 3. Vercel Serverless Backend & Cold-Start Audit

Measured directly on `.vercel/output/functions/_render.func`:

- **Single monolithic SSR function (`_render.func`):**
  - **Bundle size:** **28.34 MB** on `nodejs24.x`, `maxDuration: 30`, pinned to `regions: ["sin1"]` ([vercel.json](../../vercel.json#L3-L15)).
  - Routes served: all 21 `export const prerender = false` routes (`/api/*`, `/keeper/*`), `/_actions/*`, `/_server-islands/*`, and `/_image` ([.vercel/output/config.json](../../.vercel/output/config.json)).
- **Serverless `node_modules` breakdown (`28.34 MB` total):**

| Package          |         Size | Purpose in SSR Bundle     | Audit Finding                                                                                                                                                                              |
| :--------------- | -----------: | :------------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@img`           | **18.92 MB** | Native `sharp` binaries   | **66.8% of total function size.** Unused at runtime because all images are build-time optimized (`astro.config.ts:13`). Pulled in by Astro's default `/_image` route in `@astrojs/vercel`. |
| `sharp`          |  **0.50 MB** | JS wrapper for `@img`     | Combined `@img` + `sharp` = **19.42 MB (68.5%)** avoidable cold-start payload.                                                                                                             |
| `zod`            |      1.79 MB | Action & Auth validation  | Required for Actions/Better Auth.                                                                                                                                                          |
| `better-auth`    |      1.54 MB | Keeper `/api/auth/*`      | Loaded via middleware/auth routes cleanly on demand, though adds `kysely` (`0.65 MB`) alongside `drizzle-orm` (`0.61 MB`).                                                                 |
| `drizzle-orm`    |      0.61 MB | DB ORM & SQL builder      | Expected.                                                                                                                                                                                  |
| `@opentelemetry` |      0.31 MB | Astro/Better Auth tracing | Transitive overhead.                                                                                                                                                                       |
| `@neondatabase`  |      0.29 MB | Neon HTTP & WS Pool       | Expected.                                                                                                                                                                                  |
| `yaml`           |      0.28 MB | Talk script parsing       | Used at runtime by `src/server/labels.ts`!                                                                                                                                                 |
| `obscenity`      |      0.09 MB | Profanity filter          | Eagerly builds `RegExpMatcher` at module import ([filter.ts:7](../../src/server/board/filter.ts#L7)).                                                                                      |

- **Server JS chunk bloat:**
  - `labels_*.mjs` (**274 KB**), `_astro_data-layer-content_*.mjs` (**236.1 KB**), and `content-assets_*.mjs` (**117.8 KB**) are imported for Keeper insights ([src/server/labels.ts](../../src/server/labels.ts#L24-L66)), which parses all YAML talk scripts and embeds `streams.json` at runtime inside serverless memory.
  - Because `sharp`/`@img` + Vite/Astro chunks sit in one `_render.func` (`28.34 MB`), every cold start of lightweight public endpoints (`/api/hi`, `/api/messages`, `/api/messages/count`) pays the disk/unpack penalty of a 28 MB function, even though Vercel deploys them cleanly as one lambda.

---

## 4. Vercel CDN, Caching & Edge Request Audit

### 4.1 `vercel.json` Header Coverage Gaps

[vercel.json](../../vercel.json#L43-L72) currently configures caching for **only 3 paths**:

- `/_astro/(.*)` -> `public, max-age=31536000, immutable` (good)
- `/fonts/jp.css` -> `public, max-age=86400, stale-while-revalidate=604800` (**short 1-day CDN TTL** despite only changing on deploys!)
- `/keeper(.*)` -> `no-store` (good)

**Uncached static paths falling back to Vercel defaults (causing frequent revalidation / Fast Origin Transfer & repeat mobile transfers):**

1. `/aqua-time.json` (`131.1 KB`) — immutable per deploy; fetched once per browser session on idle (`4.5 s`), has **no explicit `Cache-Control`**.
2. `/talk.json` (`33.2 KB`) — immutable per deploy; fetched on every fresh load via `DialogueBox` (`client:idle`), has **no explicit `Cache-Control`**.
3. `/data/stream-search.json` (`168.2 KB`) — immutable per deploy; has **no explicit `Cache-Control`**.
4. `/og/(.*)` (`10` `.jpg` files up to `180 KB` each, `~897 KB`) — unfurlers and crawlers re-fetch without immutable/long-TTL caching.
5. `/favicon.svg`, `/apple-touch-icon.png`, `/robots.txt` — lack `Cache-Control` rules.

### 4.2 Origin API & Analytics Request Amplification

1. **`POST /api/hi` (`100%` uncached origin serverless invocations):**
   - [src/lib/analytics.ts](../../src/lib/analytics.ts#L183-L188) calls `enqueue({ t: 'page_view', p: pagePath }, true)` **immediately on every `astro:page-load`** (`flush()` runs at `0 ms`).
   - [src/scripts/global.ts](../../src/scripts/global.ts#L37-L48) then initializes `web-vitals` at `1.5–3 s`, firing up to 5 separate callbacks (`LCP`, `INP`, `CLS`, `FCP`, `TTFB`), creating **1–3+ extra `/api/hi` invocations per page view** (plus `page_dwell` on hide/navigation).
   - Inside [src/pages/api/hi.ts](../../src/pages/api/hi.ts#L73-L82), `await saltFor(d, localDay())` queries Neon **before** `parseBeacon(...)` verifies that `list.length > 0`. An invalid/empty beacon hits Neon needlessly.
   - `parseBeacon` records only raw events, and `saltFor` relies on per-instance `salts` `Map` (`1` DB read per cold instance per day).
2. **`GET /api/messages` & `/api/messages/count`:**
   - [BoardApp.tsx](../../src/components/board/BoardApp.tsx#L256-L281) issues `fetch('/api/messages?sort=new&limit=60')` in a `while` loop (`limit=60` pages sequentially up to 100 iterations!) **plus** a separate `fetch('/api/messages/count')`. If the board has `> 60` notes, every single visit to `/messages` triggers `2 + ceil(N / 60)` sequential HTTP round trips!
   - `GET /api/messages` hardcodes `Cache-Control: public, max-age=0, s-maxage=10, stale-while-revalidate=60` ([src/pages/api/messages/index.ts#L23](../../src/pages/api/messages/index.ts#L23)), ignoring the `board_cache_s` setting in `settings.ts` and evicting the CDN edge cache every **10 seconds**.
   - Random sort uses `seed=1..50` ([BoardApp.tsx:144](../../src/components/board/BoardApp.tsx#L144)), splitting the Vercel edge cache into `50` separate cache keys per page.

---

## 5. Database Query, Schema & Index Audit

### 5.1 Public Hot-Path Queries

- **`src/server/board/list.ts` (`listNotes` & `boardCounts`):**
  - `GET /api/messages` runs `listNotes()` **and** `boardCounts()` concurrently on _every cursor page_, where `boardCounts()` executes **two sequential SQL statements** (`SELECT count(*) ...` then `SELECT max(crew_no) FROM messages`). Total = `3` Neon HTTP queries per paginated call.
  - `sort = 'random'` executes `ORDER BY md5(id::text || $seed) LIMIT ... OFFSET ...`, forcing a full scan/sort of all `visible` + `under_review` rows.
- **`src/server/board/post.ts` (`postNote`):**
  - Step 2 (`getSettings(db)`) and Step 3 (`verifyTurnstile` 5 s external HTTPS call) run **before** Step 4 (`checkText()`), wasting DB reads and Turnstile quota on invalid/empty/link/personal-info inputs.
  - Step 8 (rate limit) and Step 9 (duplicate `body_hash` check) execute sequentially instead of in parallel.
  - Duplicate check `WHERE body_hash = $1 AND (created_at > now() - interval '24 hours' OR ip_hash = $2)` has `messages_hash_created_idx (body_hash, created_at)`, which helps by `body_hash`, though `ip_hash` lookup falls back to filtering candidate rows.

### 5.2 Admin / Cron Heavy Queries

- **`src/pages/api/admin/stats.ts` + `analytics.ts` + `insights.ts`:**
  - Opening the Keeper dashboard (`GET /api/admin/stats`) runs the massive 16-branch `UNION ALL` CTE (`aggregateRaw`) **three independent times**:
    1. `visitors()` -> `dailyRows(db, 365 days)` (always reads up to a full year back even when `range=7d` or `today`, scanning up to 90 days of raw `analytics_events` across all metrics, including `jsonb_each_text` `prop` expansion it doesn't use!).
    2. `eventCounts()` -> `dailyRows(db, range, metrics: ['event'])` — SQL `aggregateRaw` **still executes all 16 `UNION ALL` branches** and only filters `metrics.includes(m)` in JS _after_ Postgres computes everything!
    3. `eventProps()` -> `dailyRows(db, range, metrics: ['prop'])` — **third** full execution of all 16 `UNION ALL` branches + `jsonb_each_text`!
  - `boardStats()` ([moderation.ts:166-172](../../src/server/board/moderation.ts#L166-L172)) executes `generate_series(30 days)` with **2 correlated subqueries per day** (`60` subqueries across `messages` and `reports`) instead of two `GROUP BY date_trunc('day', created_at)` aggregations.

### 5.3 Missing Database Indexes ([schema.ts](../../src/server/db/schema.ts) / [0000_init.sql](../../db/migrations/0000_init.sql))

| Table              | Query Pattern                                                                                 | Missing Index                                                                                   |
| :----------------- | :-------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------- |
| `messages`         | `WHERE created_at > now() - interval '24 hours'` (`post.ts`, `cleanup.ts`, `boardStats`)      | `(created_at)` or BRIN / partial index                                                          |
| `messages`         | `WHERE status = 'removed' AND removed_at > ...` (`boardStats`), cleanup `ip_hash IS NOT NULL` | Partial `(removed_at) WHERE status = 'removed'`                                                 |
| `reports`          | `WHERE message_id = $1 AND resolved_at IS NULL` (`queue`, `attention`, `reportNote`)          | Partial `(message_id) WHERE resolved_at IS NULL`                                                |
| `reports`          | `WHERE created_at >= d AND created_at < ...` (`boardStats`, `cleanup`)                        | `(created_at)`                                                                                  |
| `app_errors`       | `WHERE at > now() - interval '24 hours'` & `DELETE FROM app_errors WHERE at < ...`            | `(at)`                                                                                          |
| `analytics_events` | `WHERE occurred_at >= ... AND environment = 'production'` (`aggregate`, `activeNow`)          | `(environment, occurred_at)` (existing indexes lead with `occurred_at` or `event, occurred_at`) |

---

## 6. Maintainability, Reliability & Configuration Drift Audit

1. **Dead Config Setting (`board_cache_s`):** [settings.ts:17](../../src/server/settings.ts#L17) defines and validates `board_cache_s` (`[0, 300]`, editable/typed in Keeper), yet [api/messages/index.ts:23](../../src/pages/api/messages/index.ts#L23) ignores it and hardcodes `s-maxage=10`.
2. **Missing Timeout & Pool Hygiene:**
   - [src/server/db/http.ts](../../src/server/db/http.ts#L12-L21) retries Neon HTTP fetches up to 3 times (`500 ms`, `1000 ms`) with **no `AbortSignal.timeout`**, meaning a stalled upstream connection can hang near Vercel's `30 s` timeout.
   - [src/server/db/pool.ts](../../src/server/db/pool.ts#L19) instantiates `new Pool({ connectionString: DATABASE_URL })` with no explicit `max`, `idleTimeoutMillis`, or `connectionTimeoutMillis` tuned for serverless burst concurrency.
3. **Silent Error Visibility Loss:** [api/messages/index.ts:28](../../src/pages/api/messages/index.ts#L28) calls `logError(null, 'api/messages', e)` so DB-backed `app_errors` never records transient failures unless DB itself is down (and even then a safe `try/catch` already protects `logError(db(), ...)`). Conversely, `/api/messages/count` and `/api/hi` omit `logError` entirely.
4. **Region Alignment (`sin1` vs Neon & User Base):** [vercel.json:3-5](../../vercel.json#L3-L5) pins serverless functions to `sin1` (Singapore). If the Neon Postgres project is hosted in US/EU (or Tokyo `ap-northeast-1` while users span JP/US/PH), cross-region RTT adds `150–250 ms` per sequential Neon HTTP query on uncached origin hits andKeeper actions.
5. **Duplicated Event Allowlist:** The `38` analytics event names are maintained independently in both [src/lib/analytics.ts](../../src/lib/analytics.ts#L14-L52) and [src/server/analytics.ts](../../src/server/analytics.ts#L33-L74), creating drift risk whenever a new event is added.
6. **Observability & Budget Blind Spots:**
   - No lightweight `/api/health` endpoint for uptime checks or DB reachability verification without loading Better Auth.
   - [scripts/check-budget.ts](../../scripts/check-budget.ts) checks only JS gzip size; it does not enforce static bundle size (`<= 80 MB` broken by Windows pruning), per-page HTML KB (`511.6 KB` `/streaming`), or `_render.func` MB (`28.34 MB`).
   - Runbook [docs/RUNBOOK.md](../../docs/RUNBOOK.md#L48) notes a missing `reset-password` recovery script, and [.github/workflows/ci.yml](../../.github/workflows/ci.yml#L21-L29) runs `actions/checkout@v4` / `setup-node@v4` / `cache@v4`.
