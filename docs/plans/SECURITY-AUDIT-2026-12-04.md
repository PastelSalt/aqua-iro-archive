# Security Audit Report — Aqua Iro Archive

**Date:** 2026-12-04  
**Commit Audited:** `b1ac4db` (`main`)  
**Scope:** Authentication & 2FA ([auth.ts](../../src/server/auth.ts), `/keeper/*`), middleware & Astro Actions ([middleware.ts](../../src/middleware.ts), [actions/index.ts](../../src/actions/index.ts), [actions/keeper.ts](../../src/actions/keeper.ts)), public APIs (`/api/messages`, `/api/messages/count`, `/api/hi`, `/api/health`, `/api/cron/cleanup`), Neon Postgres clients & schema, DOM/XSS sinks, HTTP security headers/CSP ([vercel.json](../../vercel.json)), privacy & secret management, CI/CD workflows ([ci.yml](../../.github/workflows/ci.yml), [backup.yml](../../.github/workflows/backup.yml)), and npm dependencies (`npm audit`).

---

## Executive Summary

Aqua Iro Archive maintains a **strong security foundation** across application logic and privacy engineering: all SQL statements use Drizzle parameterization (zero `sql.raw()`), user-generated board content renders strictly via escaped text nodes, Keeper authentication locks out public registration and mandates TOTP 2FA with an audit trail, preview-mode auth bypasses are compiled out of production builds via `import.meta.env.DEV`, and raw visitor IPs are never stored.

The audit identified **10 actionable findings** grouped into **1 Critical**, **2 High**, **3 Medium**, and **6 Low/Hardening** items across dependency tree, API abuse controls, regex/parameter safety, and CI hygiene. **Immediate action (P0) is required** on dependency advisories because the production tree currently fails the CI gate (`npm audit --omit=dev --audit-level=high` in [ci.yml](../../.github/workflows/ci.yml#L74)).

| Severity              |          Count | Key Area(s)                                                                                                                                                                                                                                   |
| :-------------------- | -------------: | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Critical**          |              1 | `cross-spawn` transitive production dependency advisory (`GHSA-ghv9-86vm-4v8m`)                                                                                                                                                               |
| **High**              |              2 | `ws` direct runtime WebSocket dependency (`GHSA-37g9-w4hg-h9qr`) + `tar` transitive advisories                                                                                                                                                |
| **Moderate / Medium** | 3 Code + 7 Dep | Unauthenticated DB ping on `/api/health?db=1`; `/api/hi` spoofing & rate-limit bypass; Keeper filter regex ReDoS; plus `astro`, `glob`, `minimatch`, dev `esbuild` advisories                                                                 |
| **Low / Hardening**   |              6 | Middleware prefix matching & missing page-level guard; unvalidated `/keeper/notes` date params (`500`); cookie/rate-limit/IPv6 logging polish in `auth.ts`; CSP/header additions; unthrottled `board.undo`; CI action pinning & `permissions` |

---

## Architecture & Trust Boundaries

| Zone / Surface                                                           | Exposure                           | Primary Auth / Gate                                                                      | Downstream Trust Targets                                                               |
| :----------------------------------------------------------------------- | :--------------------------------- | :--------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------- |
| Static Pages (`/`, `/about`, `/streaming`, `/arts`, `/messages`, etc.)   | Public CDN (`output: 'static'`)    | CSP SHA-256 script hashes ([csp-hash.ts](../../scripts/csp-hash.ts))                     | Client islands, YouTube embeds, Cloudflare Turnstile                                   |
| Public Read APIs (`/api/messages`, `/api/messages/count`, `/api/health`) | Public Serverless (`_render.func`) | Edge `Cache-Control` (board endpoints)                                                   | Neon HTTP driver ([http.ts](../../src/server/db/http.ts))                              |
| Analytics Beacon (`POST /api/hi`)                                        | Public Serverless                  | UA bot check, Keeper cookie skip, same-origin check, per-instance map                    | Neon `analytics_events`, `analytics_salts`                                             |
| Public Write Actions (`/_actions/board.post`, `report`, `undo`)          | Public Serverless                  | `security.checkOrigin`, Zod, Turnstile (`post`/`report`), SHA-256 undo token (`undo`)    | Neon HTTP + Discord alerts ([alerts.ts](../../src/server/alerts.ts))                   |
| Admin UI & APIs (`/keeper/*`, `/api/admin/*`, `/_actions/keeper.*`)      | Admin Only (`no-store`, `noindex`) | `middleware.ts` session + `twoFactorEnabled` + handler `requireAdmin()` / `locals.admin` | Better Auth (`dbTx()`), Neon WebSocket `Pool` ([pool.ts](../../src/server/db/pool.ts)) |
| Cron (`GET /api/cron/cleanup`)                                           | Vercel Cron / Bearer               | `timingSafeEqual(Bearer $CRON_SECRET)`                                                   | Neon `cleanup`, `analytics` rollup, Discord                                            |
| GitHub Actions (`ci.yml`, `backup.yml`)                                  | Repo CI & Schedule                 | `GITHUB_TOKEN`, `NEON_API_KEY`, `DATABASE_URL_UNPOOLED`, `age` public key                | Neon production DB, artifact storage                                                   |

---

## Detailed Findings

### SEC-01 — Critical & High Dependency Vulnerabilities (Blocks CI Gate)

- **Severity:** Critical / High (dependencies)
- **Locations:** [package.json](../../package.json#L52-L64), `package-lock.json`, [.github/workflows/ci.yml](../../.github/workflows/ci.yml#L74)
- **Observation:**
  - `npm audit --omit=dev` reports **10 production vulnerabilities (1 Critical, 2 High, 7 Moderate)**.
  - Full tree (`npm audit --audit-level=moderate`) reports **19 vulnerabilities (1 Critical, 2 High, 16 Moderate)**.
  - Because CI enforces `npm audit --omit=dev --audit-level=high`, pushes to `main` fail this step until resolved.

| Package                   | Installed / Affected Range            | Tree Scope                                                             | Severity     | Advisory & Notes                                                                                                                                                                                         |
| :------------------------ | :------------------------------------ | :--------------------------------------------------------------------- | :----------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cross-spawn`             | `7.0.0 – 7.0.6`                       | Prod (transitive)                                                      | **Critical** | `GHSA-ghv9-86vm-4v8m`: Command injection on Windows when spawning batch files (`npm audit fix`).                                                                                                         |
| `ws`                      | `8.22.0` (`8.0.0 – 8.22.2`)           | **Direct prod dependency** ([package.json:64](../../package.json#L64)) | **High**     | `GHSA-37g9-w4hg-h9qr`: Memory exhaustion DoS via unbounded automatic pong responses. Used in runtime Neon WebSocket `Pool` ([pool.ts:4](../../src/server/db/pool.ts#L4)). Needs upgrade to `ws@8.23.1+`. |
| `tar`                     | `<= 8.0.1`                            | Prod (transitive)                                                      | **High**     | 20+ symlink containment bypasses & PAX extended header spoofing advisories (e.g., `GHSA-mpg7-vg3p-wc3m`, `GHSA-3wwj-8j6r-q339`, `GHSA-25mm-r35j-6hgm`). Fixable via `npm audit fix`.                     |
| `astro`                   | `7.3.8` (`<= 7.4.6`)                  | Direct prod dependency ([package.json:52](../../package.json#L52))     | Moderate     | `GHSA-mh32-jxcr-mh9f` (XSS via attribute injection in dynamic tag names) & `GHSA-r3h5-4585-7x3w` (`@astrojs/node` image endpoint path read; Vercel adapter used here). Needs upgrade to `astro@7.4.14+`. |
| `glob` / `minimatch`      | `glob 9–14.0.5`, `minimatch 7–11.0.7` | Prod / Dev transitive                                                  | Moderate     | ReDoS / glob amplification & `AbortSignal` bypass (`GHSA-g3hv-75wg-m249`, `GHSA-3g3m-2fjr-6pw4`).                                                                                                        |
| `esbuild` (`drizzle-kit`) | `<= 0.24.2`                           | Dev only (`drizzle-kit@0.31.11`)                                       | Moderate     | `GHSA-67mh-4wv8-2f99` (dev server CSRF/CORS exposure during `drizzle-kit` local commands). Not bundled in production.                                                                                    |

- **Remediation:**
  1. Update `"ws": "^8.23.1"` and `"astro": "^7.4.14"` (or latest `7.x` patched release) in `package.json`.
  2. Run `npm audit fix` (never `npm audit fix --force` blindly) to refresh `cross-spawn`, `tar`, `glob`, and `minimatch` in `package-lock.json`.
  3. Re-run `npm run lint`, `npm run typecheck`, `vitest`, `npm run build`, and verify `npm audit --omit=dev --audit-level=high` exits `0`.

---

### SEC-02 — Unauthenticated DB Compute Amplification on `GET /api/health?db=1`

- **Severity:** Medium
- **Location:** [src/pages/api/health.ts](../../src/pages/api/health.ts#L10-L22)
- **Observation:**
  - `GET /api/health` returns `{ ok: true, ts }` cleanly without touching Postgres. However, appending `?db=1` triggers an unauthenticated, uncached (`Cache-Control: no-store`), unthrottled `await db().execute(sql`SELECT 1`)` on Neon on every request.
  - External scanners or flood requests targeting `/api/health?db=1` can repeatedly wake Neon compute, exhausting Hobby-tier compute hours and Vercel Function Invocations.
- **Remediation:**
  - Require `Authorization: Bearer ${CRON_SECRET}` (verified via `timingSafeEqual`, matching [cleanup.ts](../../src/pages/api/cron/cleanup.ts#L13-L18)) when `?db=1` is requested (returning `401` if unauthorized), **or** keep `?db=1` behind Vercel cache (`public, max-age=0, s-maxage=30`) / remove public DB probing.

---

### SEC-03 — Analytics Ingest Spoofing, IP Header Trust & Rate-Limit Bypass (`POST /api/hi`)

- **Severity:** Medium
- **Location:** [src/pages/api/hi.ts](../../src/pages/api/hi.ts#L18-L85)
- **Observation:**
  1. **Missing-`Origin` bypass (`hi.ts:45`):** `if (!origin) return true;` allows trivial direct CLI/`fetch` requests outside any browser (with a spoofed Chrome `User-Agent`) to insert fake analytics events into `analytics_events`. All modern iOS Safari and Chrome browsers send an `Origin` header on cross/same-origin `POST` `fetch` and `navigator.sendBeacon`.
  2. **In-memory UA-dependent limiter (`hi.ts:18-29, 83`):** `overLimit` uses an instance-local `Map` keyed by `visitorHash` (`HMAC(salt, ip|ua)`), so rotating the `User-Agent` string (or hitting different warm lambda instances) bypasses the `200` events / 5 min cap.
  3. **Leftmost XFF trust (`hi.ts:80`, also [auth.ts:57](../../src/server/auth.ts#L57)):** `x-forwarded-for.split(',')[0]` can be client-forged if an intermediate proxy appends rather than overwrites the header.
- **Remediation:**
  - Validate `origin` strictly for `sameSite` when present, and if absent require `Sec-Fetch-Site === 'same-origin'` (or drop requests missing both `Origin` and `Referer` same-origin).
  - Resolve client IP preferring platform-authoritative headers (`x-vercel-forwarded-for` / `x-real-ip` / `clientAddress`) before falling back to `x-forwarded-for`.
  - Key the in-memory limiter in `/api/hi` on `ipHash` / IP-only HMAC (`ip|salt`) rather than `ip|ua` so UA rotation cannot reset the bucket, and bound `parseBeacon` to `<= 25` events per POST.

---

### SEC-04 — ReDoS Risk in Keeper-Defined Blocked-Term Regexes

- **Severity:** Medium
- **Locations:** [src/server/board/filter.ts](../../src/server/board/filter.ts#L38-L41), [src/actions/keeper.ts](../../src/actions/keeper.ts#L99-L104)
- **Observation:**
  - `keeper.termAdd` validates regex terms only for JavaScript syntax (`new RegExp(input.term, 'iu')`).
  - Public `board.post` submissions run `runFilter()` against every `blocked_terms` entry (`kind === 'regex'`). An overly broad or accidentally nested-quantifier regex (e.g. `(a+)+b`) entered in Keeper Settings/Word List can trigger catastrophic backtracking on crafted public board text, spiking CPU up to `maxDuration: 30s`.
- **Remediation:**
  - Cap `kind === 'regex'` term length at `<= 100` characters.
  - Validate user-entered regex patterns in `termAdd` against catastrophic backtracking structures (reject nested quantifiers / backreferences via static validator or `safe-regex2`, or prefer plain `word`/`substring` rules).

---

### SEC-05 — Middleware Prefix Matching & Missing Layout Defense-in-Depth (`/keeper/*`)

- **Severity:** Low
- **Locations:** [src/middleware.ts](../../src/middleware.ts#L7-L31), [src/layouts/Keeper.astro](../../src/layouts/Keeper.astro#L21-L23)
- **Observation:**
  - `src/middleware.ts` checks:
    ```ts
    const open = p.startsWith('/keeper/login') || p.startsWith('/keeper/two-factor');
    const needsSession = p.startsWith('/keeper/two-factor/setup');
    ```
    Notice `startsWith('/keeper/two-factor')` matches `/keeper/two-factor/setup` as `open` (requiring `needsSession` separately) and would also match any accidental future subpath under `/keeper/login...` or `/keeper/two-factor...`.
  - Protected SSR pages (`notes.astro`, `queue.astro`, `errors.astro`, `words.astro`, `visitors.astro`, `insights.astro`, `audit.astro`, `settings.astro`, `index.astro`) run queries using `dbTx()` directly without re-checking `Astro.locals.admin` (unlike `/api/admin/*` and `src/actions/keeper.ts`, which both enforce defense-in-depth).
- **Remediation:**
  - Replace prefix matching with exact pathname matching in [src/middleware.ts](../../src/middleware.ts#L8-L11):
    `const open = p === '/keeper/login' || p === '/keeper/two-factor';` and `const needsSession = p === '/keeper/two-factor/setup';`.
  - Add an explicit guard inside [Keeper.astro](../../src/layouts/Keeper.astro#L22):
    `if (!bare && !Astro.locals.admin) return Astro.redirect('/keeper/login');` before calling `attention(...)`.

---

### SEC-06 — Unvalidated Date Query Parameters Causing Unhandled 500s (`/keeper/notes`)

- **Severity:** Low
- **Locations:** [src/pages/keeper/notes.astro](../../src/pages/keeper/notes.astro#L14-L25), [src/server/board/moderation.ts](../../src/server/board/moderation.ts#L134-L135)
- **Observation:**
  - URL query params `?from=` and `?to=` are passed directly to PostgreSQL as `${f.from ?? null}::date`. While parameterized (not injectable), invalid date strings cause an unhandled Postgres `22007` invalid input syntax error (`HTTP 500`).
- **Remediation:**
  - Validate `from` and `to` against `/^\d{4}-\d{2}-\d{2}$/` (plus `Number.isFinite(Date.parse(...))`) in `notes.astro` / `notesList()`, ignoring malformed values.

---

### SEC-07 — Better Auth Cookie Derivation, Rate-Limit Coverage & IPv6 Audit Prefix

- **Severity:** Low
- **Location:** [src/server/auth.ts](../../src/server/auth.ts#L42-L61)
- **Observation:**
  1. `advanced.useSecureCookies` evaluates `SITE.startsWith('https://')` rather than `(BETTER_AUTH_URL ?? SITE).startsWith('https://')`.
  2. `rateLimit.customRules` explicitly throttles `/sign-in/email` (`5 / 10m`) and `/two-factor/*` (`10 / 10m`), while sensitive authenticated endpoints like `/change-password` and `/two-factor/generate-backup-codes` rely on Better Auth defaults only.
  3. Login audit logging computes `ipPrefix: ip.split('.').slice(0, 2).join('.')`, which only slices IPv4 and logs truncated raw substrings rather than masking IPv6 cleanly (`::/48`).
- **Remediation:**
  - Derive `useSecureCookies` from `(BETTER_AUTH_URL ?? SITE).startsWith('https://')`.
  - Add `/change-password` and `/two-factor/generate-backup-codes` to `rateLimit.customRules`.
  - Normalize `ipPrefix` cleanly for both IPv4 (`/16`) and IPv6 (`/48`) without storing full IPs.

---

### SEC-08 — HTTP Security Headers & CSP Hardening

- **Severity:** Low
- **Location:** [vercel.json](../../vercel.json#L12-L41)
- **Observation:**
  - CSP (`default-src 'self'`, hashed inline scripts via `scripts/csp-hash.ts`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`, `upgrade-insecure-requests`) is very strong.
  - Note:
    - Missing `X-Frame-Options: DENY` legacy fallback header.
    - Missing `Cross-Origin-Resource-Policy: same-origin` on `/keeper(.*)` and `/api/admin/(.*)` responses.
    - `Permissions-Policy` includes `interest-cohort=()` (deprecated Chromium FLoC directive).
    - `style-src 'self' 'unsafe-inline'` is currently intentional due to inline Astro style attributes (`--pose-wait`, dynamic `<ol>` `--i` delays, Keeper layout styling); keep as-is unless inline style props are refactored.
- **Remediation:** Add `X-Frame-Options: DENY` to global headers and `Cross-Origin-Resource-Policy: same-origin` to `/keeper(.*)` and `/api/admin/(.*)` in [vercel.json](../../vercel.json), and drop `interest-cohort=()`.

---

### SEC-09 — Unthrottled `board.undo` Action Endpoint

- **Severity:** Low
- **Locations:** [src/actions/index.ts](../../src/actions/index.ts#L57-L66), [src/server/board/undo.ts](../../src/server/board/undo.ts#L7-L20)
- **Observation:**
  - Unlike `board.post` and `board.report`, `board.undo` has no Turnstile challenge and no per-IP DB rate limit. Because `token` is `randomBytes(32)` (256 bits) hashed with SHA-256 and expires after `10 minutes`, brute-forcing a valid token is computationally infeasible; the residual risk is repeated `UPDATE messages ... WHERE id = $1` DB hits if targeted by automated POSTs.
- **Remediation:** Optional low-priority hardening: cache/debounce or apply a lightweight per-IP rate cap if abuse is ever observed in logs.

---

### SEC-10 — CI/CD Least-Privilege & Supply-Chain Pinning

- **Severity:** Low / Hardening
- **Locations:** [.github/workflows/ci.yml](../../.github/workflows/ci.yml), [.github/workflows/backup.yml](../../.github/workflows/backup.yml)
- **Observation:**
  - Neither workflow declares top-level `permissions: { contents: read }` (following least-privilege `GITHUB_TOKEN` defaults).
  - Third-party actions (`actions/checkout@v4`, `setup-node@v4`, `cache@v4`, `upload-artifact@v4`, `neondatabase/create-branch-action@v6`, `delete-branch-action@v3`) use mutable version tags rather than full 40-char commit SHAs.
  - `backup.yml` fetches `https://www.postgresql.org/media/keys/ACCC4CF8.asc` over HTTPS without verifying its GPG fingerprint / SHA-256 checksum prior to `apt-get install`. Positively, database dumps are encrypted locally with `age` (`ops/backup-recipient.txt`) and the unencrypted dump is deleted before artifact upload.
- **Remediation:** Add `permissions: { contents: read }` at workflow top level, pin third-party Actions to full commit SHAs, and verify `ACCC4CF8.asc`'s expected fingerprint in `backup.yml`.

---

## Full Dangerous-Sink Audit Matrix

Every occurrence of HTML/script/regex/IP/SQL sinks matched across `src/` and `scripts/` was inspected directly:

| File & Line                                                                                                                                                           | Sink                                    | Input Source                                                                                                                    | Verdict                                |
| :-------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------- |
| [src/layouts/Base.astro:147](../../src/layouts/Base.astro#L147)                                                                                                       | `<script is:inline>`                    | Static pre-paint prefs reader; SHA-256 hashed into `vercel.json` CSP                                                            | Safe                                   |
| [src/layouts/Base.astro:178](../../src/layouts/Base.astro#L178)                                                                                                       | `set:html={JSON.stringify(ld)}`         | Static site/page JSON-LD schema                                                                                                 | Safe                                   |
| [src/layouts/Extra.astro:61](../../src/layouts/Extra.astro#L61)                                                                                                       | `<Fragment set:html={body} />`          | Build-time Astro slot content (`slots.render('default')`)                                                                       | Safe                                   |
| [src/pages/gift.astro:36](../../src/pages/gift.astro#L36)                                                                                                             | `<script is:inline>`                    | Static build-time script; SHA-256 hashed into CSP                                                                               | Safe                                   |
| [src/pages/discography.astro:406](../../src/pages/discography.astro#L406)                                                                                             | `set:html={JSON.stringify(searchDocs)}` | Build-time content collection array (ensure no `</script>` raw strings in YAML titles; serialized as `type="application/json"`) | Safe                                   |
| [src/components/chrome/Sprite.astro:353](../../src/components/chrome/Sprite.astro#L353) & [KeeperIcons.astro:101](../../src/components/keeper/KeeperIcons.astro#L101) | `set:html` / `Fragment`                 | Local SVG icons built at compile time                                                                                           | Safe                                   |
| [src/pages/keeper/two-factor/setup.astro:140](../../src/pages/keeper/two-factor/setup.astro#L140)                                                                     | `.innerHTML = renderSVG(uri)`           | Better Auth server-generated `totpURI` via `uqr`                                                                                | Safe                                   |
| [src/scripts/lightbox.ts:35,42,76,85,106,129](../../src/scripts/lightbox.ts#L33-L45)                                                                                  | `.innerHTML`                            | Hardcoded markup templates & clearing containers; metadata rendered via `.textContent` (`el(..., text)`)                        | Safe                                   |
| [src/pages/streaming.astro:457,470](../../src/pages/streaming.astro#L457-L470)                                                                                        | `.innerHTML`                            | Numeric year, count, hours, and hardcoded labels only                                                                           | Safe                                   |
| [src/pages/about.astro:519](../../src/pages/about.astro#L519)                                                                                                         | `.innerHTML = li.innerHTML`             | Copies static build-time DOM node from `#credits` list                                                                          | Safe                                   |
| [src/server/board/filter.ts:40,44](../../src/server/board/filter.ts#L38-L45) & [src/actions/keeper.ts:101](../../src/actions/keeper.ts#L99-L104)                      | `new RegExp(t.term, 'iu')`              | Keeper-supplied regex executed on public text                                                                                   | **Action needed (`SEC-04`)**           |
| [src/lib/text/normalize.ts:72,79](../../src/lib/text/normalize.ts#L67-L81)                                                                                            | `new RegExp(...)`                       | Static internal `TLD` constant list only                                                                                        | Safe                                   |
| [src/pages/api/hi.ts:80](../../src/pages/api/hi.ts#L80) & [src/server/auth.ts:57](../../src/server/auth.ts#L57)                                                       | `x-forwarded-for.split(',')[0]`         | Request header parsed for hash/audit prefix                                                                                     | **Action needed (`SEC-03`, `SEC-07`)** |

---

## Verified Positive Controls

1. **Zero SQL Injection:** All Drizzle queries across `src/server/` and `src/pages/` use parameterized `sql` templates or typed query builders (`drizzle-orm`); zero `sql.raw` calls exist.
2. **Stored XSS Prevention:** Board notes (`messages.body`), report notes (`reports.note`), and error messages render as Preact text children or Astro template expressions (automatically HTML-escaped); `BoardApp` rejects links and personal info before saving raw NFC text.
3. **Auth & Preview Safety:** `disableSignUp: true`, minimum 14-char passphrase, mandatory TOTP 2FA, DB-backed rate limits, audit rows in `admin_actions`, and compile-time `import.meta.env.DEV` pruning of `KEEPER_PREVIEW` (`preview.ts`).
4. **Bot & Flood Defenses (Board):** Cloudflare Turnstile verification with hostname validation (`TEST_SECRETS` exempted only when configured with test key) + single-use idempotency UUID, 24 h duplicate body-hash check, IP rate limits, automatic raid guard (`newcomer_hold`), and 256-bit hashed undo tokens expiring in 10 minutes.
5. **Privacy & Secret Hygiene:** No visitor tracking cookies; IP hashes rotated monthly (`IP_HASH_SECRET` HMAC) and nulled after 30 days by [cleanup.ts](../../src/server/board/cleanup.ts); analytics salts rotated daily and deleted after 2 days; zero `.env`, key, dump, or credential files tracked in git; DB backups encrypted with `age` before CI upload.

---

## Prioritized Remediation Roadmap

### P0 — Immediate (Unblocks CI Security Gate)

1. Upgrade `ws` (`>= 8.23.1`) and `astro` (`>= 7.4.14`) in [package.json](../../package.json) and run `npm audit fix` to clear Critical (`cross-spawn`) and High (`ws`, `tar`) advisories (`SEC-01`).
2. Gate `GET /api/health?db=1` behind `CRON_SECRET` Bearer auth using `timingSafeEqual` or remove unauthenticated DB probing (`SEC-02`).

### P1 — Short-Term Backend & Abuse Hardening

3. Tighten `POST /api/hi` (`SEC-03`): enforce `Origin` / `Sec-Fetch-Site` check, prefer trusted platform IP headers (`x-vercel-forwarded-for` / `x-real-ip`), and key the rate limiter by IP hash without `User-Agent`.
4. Add ReDoS guard + `<= 100` char limit on regex `blocked_terms` in `termAdd` (`SEC-04`).
5. Tighten `middleware.ts` path checks to exact equality and add a `!bare && !Astro.locals.admin` guard in `Keeper.astro` (`SEC-05`), plus strict `YYYY-MM-DD` validation in `/keeper/notes` (`SEC-06`).

### P2 — Defense-in-Depth & CI Hygiene

6. Harden `auth.ts` (`useSecureCookies` source, explicit `/change-password` + backup-code rate rules, IPv6-safe prefix) (`SEC-07`) and add `X-Frame-Options: DENY` + `Cross-Origin-Resource-Policy: same-origin` headers on `/keeper(.*)` / `/api/admin/(.*)` in `vercel.json` (`SEC-08`).
7. Add workflow `permissions: { contents: read }`, SHA-pin GitHub Actions, and verify the PostgreSQL APT key fingerprint in `.github/workflows/backup.yml` (`SEC-10`).

### Verification Commands After Remediation

```powershell
npm.cmd audit --omit=dev --audit-level=high
npm.cmd run lint
npm.cmd run typecheck
npx.cmd vitest run --fileParallelism=false
npm.cmd run build
npm.cmd run budget
```
