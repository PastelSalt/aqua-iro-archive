# Full System Audit & Historical Comparison Report — Aqua Iro Archive

**Date:** 2026-12-04  
**Current Audited Commit:** `cefdad7` (`main`, pushed to `origin/main`)  
**Comparison Baselines:**

- **Backend & CDN Baseline (`462ba37` / `51e4b2c`, 2026-12-03):** [BACKEND-PERF-CDN-AUDIT.md](./BACKEND-PERF-CDN-AUDIT.md)
- **Security & SEO Baseline (`b1ac4db`, 2026-12-04):** [SECURITY-AUDIT-2026-12-04.md](./SECURITY-AUDIT-2026-12-04.md) & [SEO-INDEXING-PLAN.md](./SEO-INDEXING-PLAN.md)
- **Post-SEO Baseline (`5f1eb4d`, 2026-12-04):** First-visit indexing unblocked + audit docs committed

---

## 1. Executive Scorecard (Past Baseline vs. Current `cefdad7`)

| Pillar                                                       | Past Baseline (`462ba37` / `b1ac4db`)                                                                                                                             | Current State (`cefdad7`)                                                                                                                                                                             | Delta / Outcome                                                    |
| :----------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------- |
| **Security CI Audit Gate (`--omit=dev --audit-level=high`)** | `10` prod advisories (`1 Critical`, `2 High`, `7 Mod`) — **FAILING CI**                                                                                           | `6` prod advisories (`0 Critical`, `0 High`, `6 Mod`) — **PASSING (`exit 0`)**                                                                                                                        | **CI Gate Restored** (`-100%` Critical/High; full tree `19 -> 13`) |
| **Security Audit Findings**                                  | `0 / 10` remediated (`b1ac4db`)                                                                                                                                   | **`9 / 10` remediated** (`SEC-01`–`SEC-08`, `SEC-10`); `1 / 10` deferred/monitor (`SEC-09`)                                                                                                           | **90% Closed** (`SEC-09` low-risk monitor-only)                    |
| **Serverless Bundle (`_render.func`)**                       | `28.34 MB` (`68.5%` unused `sharp` / `@img`)                                                                                                                      | **`8.59 MB`** (budget: `12 MB`)                                                                                                                                                                       | **`-19.75 MB` (`-69.7%`)**                                         |
| **Static Deploy Footprint (`.vercel/output/static`)**        | `121.95 MB` (exceeded `80 MB` target; `194` unpruned images on Windows)                                                                                           | **`81.26 MB`** (budget: `90 MB`; `.jpg` dropped `184 / 36.98 MB -> 10 / 0.90 MB`)                                                                                                                     | **`-40.69 MB` (`-33.4%`)**                                         |
| **CDN Header Rules (`vercel.json`)**                         | `3` header blocks (static JSON/OG/icons uncached)                                                                                                                 | **`13` header blocks** (`s-maxage=31536000` on static JSON/OG/fonts/icons + `CORP: same-origin` on admin)                                                                                             | **Full Static Asset Coverage**                                     |
| **Database & Backend Hot Paths**                             | `0` perf indexes on `6` hot queries; no HTTP timeout; `Pool` uncapped; `3×` 16-branch CTE scans; `60` correlated `boardStats` subqueries; hardcoded `s-maxage=10` | **`6` perf indexes** (`0003_perf_indexes.sql`); `8 s` HTTP timeout + `Pool(max:5)`; **`1×` shared CTE**; **2 `GROUP BY` CTEs**; dynamic `board_cache_s` (`60 s`, `swr=300`); gated `/api/health?db=1` | **DB Load & Origin Latency Reduced**                               |
| **SEO & First-Visit Blocking**                               | `0 Indexed / 11 Not indexed` (GSC Nov 8–30); `2.82 s` Splash + permanent `PRESS START` + auto `.tour` modal across all `10` routes; no `<lastmod>`                | **`0` blocking modals** on first visit across all `10` routes; `<lastmod>` on all `10` sitemap URLs; static bilingual `/messages` guide; `Help -> Replay` preserved                                   | **Root Crawl Blockers Eliminated**                                 |
| **Mobile, UI & Contrast**                                    | Pre-`26603eb`/`462ba37` iOS zoom/keyboard/safe-area issues                                                                                                        | Completed Keeper redesign (`51e4b2c`), Yosegaki Messages Wall (`13fa2a6`/`2256196`), iOS/Chrome Phases 1–5 (`26603eb`/`462ba37`), WCAG contrast **`13/13`**                                           | **Production Mobile UX + Zero Regressions**                        |
| **Testing, Type Safety & Repo Hygiene**                      | `11` remote branches; `7` test files / `79` tests                                                                                                                 | **`1` branch (`main`)**; **`8` test files / `87` tests passing**; `astro check` (`194 files: 0 errors, 0 warnings, 0 hints`); `eslint` + `prettier` passing                                           | **`+8` security tests; clean single-branch repo**                  |

---

## 2. Commit Evolution Timeline (`51e4b2c` -> `cefdad7`)

| Commit                 | Summary                                                         | Scope / Impact                                                                                                                                     |
| :--------------------- | :-------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------- |
| `51e4b2c`              | Keeper UI/UX redesign and Aqua Iro brand harmony pass           | Redesigned `/keeper/*` shell, charts, cards, and UI scripts (`19` files changed)                                                                   |
| `0b072fc` .. `2256196` | Yosegaki Wall, inline top-of-board composer & direct-view notes | Overhauled `/messages` board UX, plus `LOG.md` history                                                                                             |
| `26603eb` & `462ba37`  | Mobile iOS/Chrome Phases 1–5 ergonomic fixes                    | Fixed iOS zoom, keyboard/viewport overlap, safe-area insets, touch targets, footer/BGM layout                                                      |
| `b1ac4db`              | Backend perf, Vercel CDN caching, pruning & DB indexes          | Fixed Windows `prune-assets.ts` (`-40.6 MB`), stripped runtime `sharp` (`-19.42 MB`), `0003_perf_indexes.sql`, batched CTEs, CDN TTLs (`27` files) |
| `5f1eb4d`              | SEO/indexing unblocking + initial audit docs                    | Removed blocking first-visit Splash/Tour modals across all routes, added sitemap `<lastmod>`, `/messages` static guide (`10` files)                |
| `cefdad7`              | Security audit remediation (`SEC-01`–`SEC-08`, `SEC-10`)        | Patched deps (`astro`, `ws`, `tar`), gated `/api/health?db=1`, hardened `/api/hi` & Keeper regex/routes/auth, hardened headers & CI (`24` files)   |

---

## 3. Pillar-by-Pillar Deep Comparison

### 3.1 Security & Supply Chain (`b1ac4db` -> `cefdad7`)

| ID       | Finding                                                             | Baseline (`b1ac4db`)                                                                  | Current (`cefdad7`)                                                                                                                                                                                                        | Verification                                                                                             |
| :------- | :------------------------------------------------------------------ | :------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------- |
| `SEC-01` | Critical/High prod deps (`cross-spawn`, `ws`, `tar`, `astro`)       | `10` prod advisories (`1 Critical`, `2 High`); **CI failed**                          | Upgraded `astro@7.4.14`, `ws@8.23.1`, `tar@8.1.2` override + `npm audit fix`                                                                                                                                               | `npm.cmd audit --omit=dev --audit-level=high` exits **`0`**                                              |
| `SEC-02` | Unauthenticated DB ping on `GET /api/health?db=1`                   | Anyone could trigger uncached `SELECT 1` on Neon                                      | Shared `isCronAuthorized()` ([cron-auth.ts](../../src/server/cron-auth.ts)); returns `401` without `Bearer $CRON_SECRET`                                                                                                   | `analytics.test.ts` tests `200` public vs `401` / `200` `?db=1`                                          |
| `SEC-03` | `/api/hi` missing-`Origin` spoofing, XFF trust & UA-rotation bypass | `if (!origin) return true;`, XFF `[0]`, `ip\|ua` bucket                               | Requires `Origin` or `Sec-Fetch-Site: same-origin` / same-host `Referer`; uses `clientIp()` + IP-only `ipHash`; `25`-event cap aligned client/server                                                                       | `analytics.test.ts` asserts `dropped:origin` & `dropped:limit` across UA rotation                        |
| `SEC-04` | ReDoS risk in Keeper `blocked_terms` regexes                        | Syntax-only `new RegExp` check, 200-char limit                                        | `validateSafeRegex()` ([safe-regex.ts](../../src/server/board/safe-regex.ts)) caps at `100` chars & rejects nested quantifiers, quantified alternations, backreferences, quantified lookarounds in `termAdd` & `filter.ts` | `security.test.ts` (`validateSafeRegex`)                                                                 |
| `SEC-05` | Middleware prefix match & missing `Keeper.astro` guard              | `startsWith('/keeper/login')` / `two-factor`; no layout guard                         | Trailing-slash normalization + exact open-route matching ([middleware.ts](../../src/middleware.ts)); `if (!bare && !admin)` redirect in [Keeper.astro](../../src/layouts/Keeper.astro)                                     | Checked via `astro check` & middleware structure                                                         |
| `SEC-06` | Unvalidated `?from=`/`?to=` causing Postgres `22007` 500s           | Raw query strings cast to `::date`                                                    | `cleanIsoDate()` validates `YYYY-MM-DD` & calendar validity in [moderation.ts](../../src/server/board/moderation.ts) & [notes.astro](../../src/pages/keeper/notes.astro)                                                   | `moderation.test.ts` + `security.test.ts`                                                                |
| `SEC-07` | Auth cookie flag, rate rules & IPv6 prefix slice                    | `SITE.startsWith`, missing rules on password/backup-codes, `.` split IPv4 slice       | Uses `(BETTER_AUTH_URL ?? SITE).startsWith('https://')`, explicit `/change-password` & `/two-factor/generate-backup-codes` rules, `maskIpPrefix()` IPv4 `/16` + IPv6 `/48` ([auth.ts](../../src/server/auth.ts))           | `security.test.ts` (`maskIpPrefix`)                                                                      |
| `SEC-08` | Legacy frame header, deprecated `Permissions-Policy`, admin `CORP`  | Missing `X-Frame-Options` & `CORP`; `interest-cohort=()` present                      | Added `X-Frame-Options: DENY`, removed `interest-cohort=()`, added `Cross-Origin-Resource-Policy: same-origin` on `/keeper(.*)` & `/api/admin/(.*)` ([vercel.json](../../vercel.json))                                     | Verified in built [vercel.json](../../vercel.json) with `5` CSP hashes                                   |
| `SEC-09` | Unthrottled `board.undo` endpoint                                   | Protected by 256-bit random token (10 min expiry), no IP throttle                     | **Deferred / Monitor-Only** (cryptographically unguessable token; low residual risk)                                                                                                                                       | Unchanged by design                                                                                      |
| `SEC-10` | CI least-privilege `GITHUB_TOKEN`, Action SHAs & APT GPG key        | No top-level `permissions`, mutable `@v4`/`@v6`/`@v3` tags, unverified `ACCC4CF8.asc` | Top-level `permissions: { contents: read }`, all 6 actions pinned to 40-char commit SHAs, `ACCC4CF8` GPG fingerprint verified in [backup.yml](../../.github/workflows/backup.yml)                                          | Inspected in [ci.yml](../../.github/workflows/ci.yml) & [backup.yml](../../.github/workflows/backup.yml) |

**Remaining `npm audit` Status:**

- **Production (`npm.cmd audit --omit=dev`):** `6 Moderate` (`0 Critical`, `0 High`) — transitive `glob` / `minimatch` ReDoS and `esbuild <= 0.24.2` (pulled via `@esbuild-kit` -> `drizzle-kit` dev tooling link, not shipped in `.vercel/output/functions/_render.func`).
- **Full tree (`npm.cmd audit`):** `13 Moderate` (`0 Critical`, `0 High`), down from `19` (`1 Critical`, `2 High`, `16 Moderate`).

---

### 3.2 Backend Performance, Assets & Serverless Bundle (`462ba37` -> `cefdad7`)

#### Static Artifact Footprint (`dist/client`)

| Extension                         | Past (`462ba37`)         | Current (`cefdad7`)              | Change                                                     |
| :-------------------------------- | :----------------------- | :------------------------------- | :--------------------------------------------------------- |
| `.webp`                           | `999` files (`62.35 MB`) | `980` files (`58.01 MB`)         | `-4.34 MB`                                                 |
| `.jpg`                            | `184` files (`36.98 MB`) | **`10` files (`0.90 MB`)**       | **`-36.08 MB` (`174` unreferenced source `.jpg`s pruned)** |
| `.avif`                           | `393` files (`11.42 MB`) | `393` files (`11.42 MB`)         | Unchanged                                                  |
| `.woff2`                          | `360` files (`7.59 MB`)  | `360` files (`7.59 MB`)          | Unchanged                                                  |
| `.html`                           | `13` files (`2.15 MB`)   | `13` files (`2.05 MB`)           | `-0.10 MB`                                                 |
| `.js`                             | `60` files (`0.48 MB`)   | `60` files (`0.49 MB`)           | `+0.01 MB`                                                 |
| `.css`                            | `3` files (`0.44 MB`)    | `3` files (`0.46 MB`)            | `+0.02 MB`                                                 |
| `.json`                           | `3` files (`0.32 MB`)    | `3` files (`0.32 MB`)            | Unchanged                                                  |
| **`.vercel/output/static` Total** | **`121.95 MB`**          | **`81.26 MB`** (budget: `90 MB`) | **`-40.69 MB` (`-33.4%`)**                                 |

#### Serverless Bundle Breakdown (`.vercel/output/functions/_render.func`)

| Metric / Top Package            | Past (`462ba37`) |             Current (`cefdad7`) | Change                                                       |
| :------------------------------ | ---------------: | ------------------------------: | :----------------------------------------------------------- |
| **Total `_render.func` Size**   |   **`28.34 MB`** | **`8.59 MB`** (budget: `12 MB`) | **`-19.75 MB` (`-69.7%`)**                                   |
| `@img` (native sharp)           |       `18.92 MB` |                   **`0.00 MB`** | Stripped by [prune-assets.ts](../../scripts/prune-assets.ts) |
| `sharp`                         |        `0.50 MB` |                   **`0.00 MB`** | Stripped by [prune-assets.ts](../../scripts/prune-assets.ts) |
| `zod`                           |        `1.79 MB` |                       `1.79 MB` | Required by Actions / Better Auth                            |
| `better-auth` + `kysely`        |        `2.19 MB` |                       `2.19 MB` | Keeper auth runtime                                          |
| `drizzle-orm` + `@neondatabase` |        `0.90 MB` |                       `0.90 MB` | Postgres client & queries                                    |

#### Runtime & DB Optimizations Landed (`b1ac4db` + `cefdad7`)

- Added **6 Postgres indexes** in [db/migrations/0003_perf_indexes.sql](../../db/migrations/0003_perf_indexes.sql) and [schema.ts](../../src/server/db/schema.ts).
- Added **`8 s` HTTP fetch abort timeout** ([http.ts](../../src/server/db/http.ts)) and explicit **`max: 5`, `idleTimeoutMillis: 10000`, `connectionTimeoutMillis: 5000`** on `Pool` ([pool.ts](../../src/server/db/pool.ts)).
- Replaced `3×` full 16-branch CTE scans in `/api/admin/stats` with `1` shared `dailyRows()` read, and replaced `60` correlated `boardStats()` subqueries with `2` `GROUP BY` CTEs.
- Wired `board_cache_s` setting (default `60 s`, `swr=300`) into `GET /api/messages`, merged `boardCounts()` into a single SQL statement skipped on cursor pages, and added `logError()` reporting on `/api/messages` and `/api/messages/count`.
- Batched CWV events via idle timer in [src/lib/analytics.ts](../../src/lib/analytics.ts) and moved beacon validation before `saltFor()` in `/api/hi`.

---

### 3.3 SEO, Crawlability & Indexability (`b1ac4db` -> `cefdad7`)

- **Past Failure Mode:** Google Search Console export (`2026-11-08` – `2026-11-30`) showed **`0 Indexed` / `11 Not indexed`** (`5` `Crawled - currently not indexed`, `5` `Discovered - currently not indexed`, `1` intentional `noindex`). Googlebot's mobile Chromium WRS hit two full-screen modals (`<Splash />` locking permanently at `PRESS START` after `2.82 s` + auto-opening `<Tour />` overlay) on every route.
- **Current Verified Fix (`5f1eb4d`):**
  - Default `<html data-splash="seen">` in [Base.astro](../../src/layouts/Base.astro); `<Splash />` only mounts on `/` and only activates interactively via `sessionStorage['aia:replay'] === '1'` (`Help -> Replay`), with lazy logo loading and lazy KV image injection ([Splash.astro](../../src/components/chrome/Splash.astro)).
  - `<Tour />` ([Tour.tsx](../../src/components/chrome/Tour.tsx)) launches strictly on `Help -> Replay the tour` (navigating to `/` when clicked on subpages via [HelpDrawer.tsx](../../src/components/chrome/HelpDrawer.tsx)).
  - Added `<lastmod>` timestamps in [astro.config.ts](../../astro.config.ts) (`dist/client/sitemap-0.xml` lists all `10` indexable URLs cleanly with `<lastmod>2026-12-04T07:18:00.612Z</lastmod>`).
  - Added static bilingual Yosegaki guide copy on [src/pages/messages.astro](../../src/pages/messages.astro).

---

### 3.4 Route HTML Weight, JS Budgets & Mobile/Contrast Status

| Route              | Baseline HTML Raw (`462ba37`) | Current HTML Raw (`cefdad7`) | Routed JS Gzip (Budget) | Status                                                |
| :----------------- | ----------------------------: | ---------------------------: | ----------------------: | :---------------------------------------------------- |
| `/` (`index.html`) |                    `104.5 KB` |                   `111.3 KB` |    `79.1 KB` (`120 KB`) | Pass (Splash simplified; SEO JSON-LD & copy intact)   |
| `/about`           |                    `107.5 KB` |                   `104.2 KB` |     `48.8 KB` (`70 KB`) | Pass                                                  |
| `/arts`            |                    `393.6 KB` |               **`414.8 KB`** |     `48.2 KB` (`70 KB`) | JS Pass; **HTML/Image weight intentionally deferred** |
| `/clips`           |                    `171.8 KB` |                   `169.7 KB` |     `48.3 KB` (`70 KB`) | Pass                                                  |
| `/credits`         |                    `136.5 KB` |                   `131.7 KB` |     `47.5 KB` (`70 KB`) | Pass                                                  |
| `/discography`     |                    `255.7 KB` |                   `259.7 KB` |     `49.0 KB` (`70 KB`) | Pass                                                  |
| `/events`          |                    `153.8 KB` |                   `152.1 KB` |     `48.2 KB` (`70 KB`) | Pass                                                  |
| `/gift`            |                             — |                     `2.0 KB` |      `1.2 KB` (`70 KB`) | Pass (`noindex` redirect stub)                        |
| `/messages`        |                     `75.8 KB` |                    `70.0 KB` |     `60.3 KB` (`70 KB`) | Pass (includes static bilingual guide `<aside>`)      |
| `/privacy`         |                     `76.8 KB` |                    `70.9 KB` |     `47.5 KB` (`70 KB`) | Pass                                                  |
| `/streaming`       |                    `511.6 KB` |               **`548.1 KB`** |     `50.5 KB` (`70 KB`) | JS Pass; **HTML size intentionally deferred**         |

- **WCAG Color Contrast (`npm.cmd run contrast`):** **`13 / 13` pairs passing** (`4.74` min on `navy on aqua-pink` up to `8.88` on `white on navy`).

---

### 3.5 Code Quality, Tests & Repository Hygiene (`cefdad7`)

All verification checks ran cleanly **after the final edits** on `cefdad7`:

- `npm.cmd run lint` (`eslint . && prettier --check .`): **Passed** (`All matched files use Prettier code style!`).
- `npm.cmd run typecheck` (`astro check`): **Passed** (`Result (194 files): 0 errors, 0 warnings, 0 hints`).
- `npm.cmd run contrast`: **Passed** (`13 / 13` checks).
- `npm.cmd audit --omit=dev --audit-level=high`: **Passed** (`exit 0`, `0` Critical / `0` High).
- `npx.cmd vitest run --fileParallelism=false`: **Passed** (**`8` test files, `87` tests passed**, `0` skipped, duration `95.17 s`).
- `npm.cmd run build`: **Passed** (`prune-assets` stripped `194` unreferenced images / `19.42 MB` runtime `sharp/@img`; `csp-hash` wrote `5` SHA-256 hashes to `vercel.json`).
- `npm.cmd run budget`: **Passed** (static `81.26 MB / 90 MB`, `_render.func` `8.59 MB / 12 MB`, all `12` JS budgets green).
- **Git Branch Hygiene:** Single clean branch (`main` / `origin/main`), `10` stale remote branches deleted earlier. Local untracked file [CLAUDE.md](../../CLAUDE.md) remains ignored/uncommitted.
- **Note on Local Windows Playwright:** `npx.cmd playwright test --project=chromium` cannot run directly on this local Windows machine without installing Playwright's `chromium_headless_shell` binary (CI executes Chromium + WebKit E2E on Linux runners cleanly).

---

## 4. Remaining Gaps & Next Recommended Actions

### A. Immediate Operational Actions (User / Console — No Code Edits)

1. **Google Search Console Recovery ([SEO-INDEXING-PLAN.md](./SEO-INDEXING-PLAN.md) Phase 4):**
   - Submit/verify `https://aqua-iro-archive.vercel.app/sitemap-index.xml` in GSC -> **Sitemaps** (`10` URLs expected).
   - Run **Inspect URL -> Test Live URL** on `/` and `/about` and check the **Screenshot** tab to confirm zero modal overlays cover page content.
   - Click **Request Indexing** on `/` and top chapter routes, click **Validate Fix** on `Crawled - currently not indexed` & `Discovered - currently not indexed`, and ensure descriptive backlinks from `moekoworks.vercel.app` & GitHub repo metadata.
2. **Verify Production CI & DB Migration on `cefdad7`:**
   - Confirm the GitHub Actions `CI` workflow passes both `check` (including E2E + `npm audit`) and `migrate` (`0003_perf_indexes.sql`) on `cefdad7` (`migrate` requires `DATABASE_URL_UNPOOLED` secret in `production` environment).
3. **Confirm Neon Region Alignment:**
   - Ensure the Neon Postgres project region matches Vercel's pinned `sin1` region in [vercel.json](../../vercel.json#L3-L5) to minimize origin SQL RTT.

### B. Intentionally Deferred Frontend & CDN Optimizations (Awaiting Your Product Decision)

Per your instruction not to modify frontend rendering/UX behavior without explicit approval, these items from [BACKEND-PERF-CDN-PLAN.md](./BACKEND-PERF-CDN-PLAN.md) remain open:

1. **`/streaming` (`548.1 KB` HTML) & `/arts` (`414.8 KB` HTML, `~57 MB` images):** Paginating initial `/streaming` SSR rows and deduping `getImage()` + using responsive `widths` `<Picture>` banners on `/arts`.
2. **Self-Hosted Japanese Font Weight (`7.59 MB` / `360` `.woff2` files + `273.6 KB` `/fonts/jp.css`):** Keeping 100% self-hosted fonts vs. loading Google Fonts CDN stylesheets cleanly to cut Vercel `.woff2` Edge Requests.
3. **Homepage Eager Preloads & Idle JSON Fetches:** Deferring hidden hero outfit `arm()` preloads (`~354 KB`), splitting a tiny `/on-this-day.json` (~`3 KB`) instead of eagerly fetching `/aqua-time.json` (`131.1 KB`) at `4.5 s`, and fetching `/talk.json` (`33.2 KB`) only on hover/focus/click.
4. **Messages Client Pagination (`BoardApp.tsx`):** Raising initial fetch `limit` so `/messages` finishes in `1` API request without a separate `/api/messages/count` call, and narrowing `seed=1..50` to `1..10` for higher CDN cache hit ratio.

### C. Low-Priority Maintenance Backlog

1. **`SEC-09` (`board.undo`):** Monitor `app_errors` / Vercel logs; add a lightweight per-IP rate limit only if automated POST abuse appears.
2. **Moderate Transitive Advisories (`6` prod):** Watch upstream releases of `glob`, `minimatch`, and `drizzle-kit` (`esbuild`).
3. **Admin Runbook Recovery Script:** Add the missing `reset-password` CLI script documented in [docs/RUNBOOK.md](../../docs/RUNBOOK.md#L48).
