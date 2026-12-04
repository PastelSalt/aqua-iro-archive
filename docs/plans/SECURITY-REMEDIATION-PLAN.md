# Security Remediation Plan — Aqua Iro Archive

**Date:** 2026-12-04  
**Source Audit:** [SECURITY-AUDIT-2026-12-04.md](./SECURITY-AUDIT-2026-12-04.md)  
**Baseline Commit:** `5f1eb4d` (`main`)  
**Scope Constraint:** Backend, dependency, HTTP header, Keeper route, and CI/CD hardening only — **zero breaking changes to public frontend UI/UX**.

---

## Executive Summary & Coverage Matrix

This plan translates all 10 findings (`SEC-01` through `SEC-10`) from [SECURITY-AUDIT-2026-12-04.md](./SECURITY-AUDIT-2026-12-04.md) into four phased implementation slices so you can unblock GitHub Actions CI immediately (`Phase 1`) before layering in backend API/regex hardening (`Phase 2`), Better Auth & Vercel header hardening (`Phase 3`), and CI supply-chain pinning (`Phase 4`).

| Finding  | Severity        | Phase                  | Target Files                                                                                                                                                                                                                        | Frontend Impact                     |
| :------- | :-------------- | :--------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------- |
| `SEC-01` | Critical / High | **Phase 1 (P0)**       | [package.json](../../package.json), `package-lock.json`                                                                                                                                                                             | None                                |
| `SEC-02` | Medium          | **Phase 1 (P0)**       | [health.ts](../../src/pages/api/health.ts), [cleanup.ts](../../src/pages/api/cron/cleanup.ts), `src/server/cron-auth.ts`, [analytics.test.ts](../../tests/integration/analytics.test.ts)                                            | None                                |
| `SEC-03` | Medium          | **Phase 2 (P1)**       | `src/server/ip.ts`, [hi.ts](../../src/pages/api/hi.ts), [analytics.ts (server)](../../src/server/analytics.ts), [analytics.ts (client)](../../src/lib/analytics.ts), [analytics.test.ts](../../tests/integration/analytics.test.ts) | None (same 25-event flush behavior) |
| `SEC-04` | Medium          | **Phase 2 (P1)**       | [filter.ts](../../src/server/board/filter.ts), [keeper.ts](../../src/actions/keeper.ts), `tests/unit/security.test.ts`                                                                                                              | None                                |
| `SEC-05` | Low             | **Phase 2 (P1)**       | [middleware.ts](../../src/middleware.ts), [Keeper.astro](../../src/layouts/Keeper.astro)                                                                                                                                            | None                                |
| `SEC-06` | Low             | **Phase 2 (P1)**       | [notes.astro](../../src/pages/keeper/notes.astro), [moderation.ts](../../src/server/board/moderation.ts), [moderation.test.ts](../../tests/integration/moderation.test.ts)                                                          | None                                |
| `SEC-07` | Low             | **Phase 3 (P2)**       | `src/server/ip.ts`, [auth.ts](../../src/server/auth.ts)                                                                                                                                                                             | None                                |
| `SEC-08` | Low             | **Phase 3 (P2)**       | [vercel.json](../../vercel.json)                                                                                                                                                                                                    | None                                |
| `SEC-10` | Low / Hardening | **Phase 4 (P2)**       | [ci.yml](../../.github/workflows/ci.yml), [backup.yml](../../.github/workflows/backup.yml)                                                                                                                                          | None                                |
| `SEC-09` | Low             | **Deferred (Monitor)** | [actions/index.ts](../../src/actions/index.ts), [undo.ts](../../src/server/board/undo.ts)                                                                                                                                           | None                                |

---

## Phase 1 — P0: Dependency Remediation & DB Probe Gate (Unblocks CI)

### `SEC-01` — Production & Transitive Dependency Vulnerabilities

- **Targets:** [package.json](../../package.json#L52-L64), `package-lock.json`
- **Problem:** `npm audit --omit=dev` fails the `.github/workflows/ci.yml#L74` gate (`npm audit --omit=dev --audit-level=high`) due to `cross-spawn` (Critical `GHSA-ghv9-86vm-4v8m`), `ws@8.22.0` (High `GHSA-37g9-w4hg-h9qr`), `tar` (High), `astro@7.3.8` (Moderate `GHSA-mh32-jxcr-mh9f`, `GHSA-r3h5-4585-7x3w`), and transitive `glob`/`minimatch`.
- **Implementation Steps:**
  1. Upgrade direct production dependencies in [package.json](../../package.json#L52-L64):
     - `"astro": "^7.4.14"` (or latest `7.x` patch).
     - `"ws": "^8.23.1"`.
  2. Run `npm.cmd install` and then `npm.cmd audit fix` (never run `--audit-fix --force` blindly) so `package-lock.json` picks up patched transitive `cross-spawn`, `tar`, `glob`, and `minimatch`.
  3. Verify `npm.cmd audit --omit=dev --audit-level=high` exits `0`.
  4. Re-check bundle budget (`npm.cmd run budget`) and runtime `ws` compatibility with Neon `Pool` (`src/server/db/pool.ts`).
- **Note on Dev-Only Advisory:** `esbuild` (`<= 0.24.2`, Moderate `GHSA-67mh-4wv8-2f99`) is pulled solely by `drizzle-kit@0.31.11` (`devDependencies`), is excluded from `--omit=dev`, and is not shipped in production bundles.

### `SEC-02` — Gate `GET /api/health?db=1` Behind `CRON_SECRET`

- **Targets:** `src/server/cron-auth.ts` (new helper), [src/pages/api/health.ts](../../src/pages/api/health.ts#L8-L23), [src/pages/api/cron/cleanup.ts](../../src/pages/api/cron/cleanup.ts#L13-L21), [tests/integration/analytics.test.ts](../../tests/integration/analytics.test.ts#L285-L297)
- **Problem:** Public `GET /api/health?db=1` bypasses edge caching (`no-store`) and runs `await db().execute(sql`SELECT 1`)` on Neon unauthenticated, enabling DB compute waking/amplification.
- **Implementation Steps:**
  1. Extract `isCronAuthorized(header: string | null): boolean` into `src/server/cron-auth.ts` using `CRON_SECRET` (`astro:env/server`) and `timingSafeEqual` (moving the identical logic out of [cleanup.ts](../../src/pages/api/cron/cleanup.ts#L13-L18)).
  2. Keep plain `GET /api/health` (`url.searchParams.get('db') !== '1'`) public with `{ ok: true, ts }` and zero DB calls.
  3. When `url.searchParams.get('db') === '1'`, check `isCronAuthorized(request.headers.get('authorization'))` first; if false (including when `CRON_SECRET` is unset), return `401` JSON (`{ ok: false }`, `Cache-Control: no-store`).
  4. Update [analytics.test.ts](../../tests/integration/analytics.test.ts#L285-L297) to mock `CRON_SECRET` via `astro:env/server` and assert:
     - `GET /api/health` returns `200 { ok: true }` without auth.
     - `GET /api/health?db=1` returns `401 { ok: false }` when unauthenticated or mismatched.
     - `GET /api/health?db=1` with `Authorization: Bearer <CRON_SECRET>` returns `200 { ok: true, dbMs }`.

---

## Phase 2 — P1: Backend API, Regex Safety & Keeper Route Hardening

### Shared Client IP & Prefix Helper (`src/server/ip.ts`)

- **Target:** `src/server/ip.ts` (new file — shared by `SEC-03` and `SEC-07`)
- **Implementation Steps:**
  1. Export `clientIp(headers: Headers | undefined, fallback = ''): string`:
     - Prefer Vercel-authoritative `x-vercel-forwarded-for` (first comma-separated entry), then `x-real-ip`, then `x-forwarded-for` (first trimmed entry), then `fallback` (`clientAddress`).
  2. Export `maskIpPrefix(ip: string): string`:
     - Trim and strip port/zone suffixes if present.
     - For IPv4 (`a.b.c.d`): return `/16` prefix `a.b`.
     - For IPv6 (contains `:`): split groups and return first 3 hextets formatted as `<g0>:<g1>:<g2>::/48` (handled cleanly even for compressed forms like `::1` via canonical segment parsing).
     - Return `''` for empty or unparseable inputs.

### `SEC-03` — Tighten `POST /api/hi` Origin Check, Rate-Limit Key & Batch Cap

- **Targets:** [src/pages/api/hi.ts](../../src/pages/api/hi.ts#L18-L86), [src/server/analytics.ts](../../src/server/analytics.ts#L66-L68), [src/lib/analytics.ts](../../src/lib/analytics.ts#L93), [tests/integration/analytics.test.ts](../../tests/integration/analytics.test.ts#L250-L268)
- **Implementation Steps:**
  1. Replace `sameSite(origin, host)` in [hi.ts](../../src/pages/api/hi.ts#L44-L51) with `sameSite(request, host)`:
     - If `Origin` is non-empty: require `new URL(origin).host === host`.
     - If `Origin` is absent/empty: require `request.headers.get('sec-fetch-site') === 'same-origin'` **or** a `Referer` header whose `new URL(referer).host === host`; otherwise return `dropped('origin')`.
  2. Replace [hi.ts:80](../../src/pages/api/hi.ts#L80) (`x-forwarded-for` leftmost parse) with `clientIp(request.headers, clientAddress)`.
  3. Add `ipHash(salt: string, ip: string): string` (`createHmac('sha256', salt).update(ip).digest('hex').slice(0, 32)`) in [src/server/analytics.ts](../../src/server/analytics.ts#L66-L68) and pass `ipHash(salt, ip)` to `overLimit(...)` in [hi.ts](../../src/pages/api/hi.ts#L82-L83) so rotating `User-Agent` cannot bypass the `200 events / 5 min` cap (daily DB storage continues using `visitorHash(salt, ip, ua)`).
  4. Align per-beacon cap to `25` events in [src/server/analytics.ts:149](../../src/server/analytics.ts#L149) (`(b.e as unknown[]).slice(0, 25)`), matching the existing `25`-event batch comment in [src/lib/analytics.ts:4](../../src/lib/analytics.ts#L4) (which uses `queue.splice(0, 50)` at line 93 — tighten line 93 to `queue.splice(0, 25)` alongside the server cap so client and server never disagree).
  5. Update [analytics.test.ts](../../tests/integration/analytics.test.ts#L265-L268) to assert:
     - Missing `Origin` with no `Sec-Fetch-Site` and no `Referer` returns `dropped:origin`.
     - Missing `Origin` with `Sec-Fetch-Site: same-origin` (or same-host `Referer`) succeeds (`ok:1`).
     - Sending >200 events from one IP across rotated `User-Agent` strings triggers `dropped:limit`.

### `SEC-04` — ReDoS Guard & Length Cap on Keeper Blocked-Term Regexes

- **Targets:** [src/actions/keeper.ts](../../src/actions/keeper.ts#L89-L105), [src/server/board/filter.ts](../../src/server/board/filter.ts#L38-L52), `tests/unit/security.test.ts` (new)
- **Implementation Steps:**
  1. Enforce `input.term.length <= 100` whenever `input.kind === 'regex'` in `keeper.termAdd` ([keeper.ts](../../src/actions/keeper.ts#L99-L104)).
  2. Implement a small zero-dependency `validateSafeRegex(pattern: string): string | null` helper (either inside [filter.ts](../../src/server/board/filter.ts) or a dedicated `src/server/board/safe-regex.ts` module — keeping serverless bundle size small and free of extra npm dependencies):
     - Reject invalid JS `RegExp(pattern, 'iu')` syntax.
     - Parse/scan character classes vs. group tokens to reject nested quantifiers (e.g., `(a+)+`, `(a*)*`, `(.*)+`, `([a-z]+){2,}`), quantified alternations inside quantified groups (e.g., `(a|a?)+`), backreferences (`\1`..`\9`), and lookahead/lookbehind assertions containing quantifiers.
  3. Call `validateSafeRegex(input.term)` in `keeper.termAdd` (throwing `BAD_REQUEST` with a clear message for the Keeper UI) **and** defensively inside `termMatches()` ([filter.ts:40](../../src/server/board/filter.ts#L40)) before executing `new RegExp(t.term, 'iu')` so legacy DB rows cannot backtrack either.
  4. Add unit tests verifying standard patterns (`aqua+`, `\bstream\b`) compile cleanly while `(a+)+b`, `(.+)*$`, `\1+`, and patterns `> 100` chars are rejected.

### `SEC-05` — Exact Middleware Path Matching & Keeper Layout Guard

- **Targets:** [src/middleware.ts](../../src/middleware.ts#L6-L31), [src/layouts/Keeper.astro](../../src/layouts/Keeper.astro#L21-L23)
- **Implementation Steps:**
  1. In [src/middleware.ts](../../src/middleware.ts#L6-L11), normalize trailing slashes and replace prefix checks on open routes:
     ```ts
     const p = ctx.url.pathname.replace(/\/+$/, '') || '/';
     const isKeeperPage = p === '/keeper' || p.startsWith('/keeper/');
     const open = p === '/keeper/login' || p === '/keeper/two-factor';
     const needsSession = p === '/keeper/two-factor/setup';
     ```
  2. In [src/layouts/Keeper.astro](../../src/layouts/Keeper.astro#L22-L23), enforce layout defense-in-depth before querying `attention(...)`:
     ```ts
     const admin = Astro.locals.admin;
     if (!bare && !admin) return Astro.redirect('/keeper/login');
     ```

### `SEC-06` — Strict ISO Calendar Date Validation on `/keeper/notes`

- **Targets:** [src/pages/keeper/notes.astro](../../src/pages/keeper/notes.astro#L13-L25), [src/server/board/moderation.ts](../../src/server/board/moderation.ts#L119-L138), [tests/integration/moderation.test.ts](../../tests/integration/moderation.test.ts)
- **Implementation Steps:**
  1. Add `cleanIsoDate(v?: string | null): string | undefined`:
     - Match `/^\d{4}-\d{2}-\d{2}$/`.
     - Confirm strict calendar validity via `new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v` (rejects invalid dates like `2026-02-31` or `2026-99-99`).
  2. Normalize `f.from` and `f.to` in both [notes.astro](../../src/pages/keeper/notes.astro#L14-L25) and `notesList()` ([moderation.ts](../../src/server/board/moderation.ts#L119-L138)) so malformed query params degrade to `null` (returning unfiltered results cleanly instead of Postgres `22007` `HTTP 500`).
  3. Add an integration test in [moderation.test.ts](../../tests/integration/moderation.test.ts) asserting `notesList(db, { from: 'not-a-date', to: '2026-02-31' })` succeeds cleanly without throwing.

---

## Phase 3 — P2: Better Auth & HTTP Header Hardening

### `SEC-07` — Better Auth Cookie Flag, Password/2FA Rate Limits & IPv6 Masking

- **Target:** [src/server/auth.ts](../../src/server/auth.ts#L43-L61)
- **Implementation Steps:**
  1. Set `advanced.useSecureCookies` from `(BETTER_AUTH_URL ?? SITE).startsWith('https://')` instead of `SITE.startsWith('https://')`.
  2. Extend `rateLimit.customRules` to explicitly throttle authenticated sensitive endpoints:
     - `'/change-password': { window: 600, max: 5 }`
     - `'/two-factor/generate-backup-codes': { window: 600, max: 5 }`
  3. In the `hooks.after` login logger ([auth.ts:57-60](../../src/server/auth.ts#L57-L60)), replace raw `x-forwarded-for.split(',')[0]` and IPv4-only slicing with `clientIp(ctx.request?.headers)` and `maskIpPrefix(ip)` from `src/server/ip.ts` so IPv6 addresses are masked to `/48` instead of leaking full strings.

### `SEC-08` — Vercel Security Headers Hardening

- **Target:** [vercel.json](../../vercel.json#L13-L145)
- **Implementation Steps:**
  1. In `"source": "/(.*)"`:
     - Add `{ "key": "X-Frame-Options", "value": "DENY" }`.
     - Remove deprecated `interest-cohort=()` from `Permissions-Policy`.
     - Keep `style-src 'self' 'unsafe-inline'` intact (required by inline style custom properties across Astro components).
  2. In `"source": "/keeper(.*)"`:
     - Add `{ "key": "Cross-Origin-Resource-Policy", "value": "same-origin" }`.
  3. Add a dedicated header block for `"source": "/api/admin/(.*)"`:
     - `Cache-Control: no-store`
     - `X-Robots-Tag: noindex, nofollow`
     - `Cross-Origin-Resource-Policy: same-origin`
  4. Verify `scripts/csp-hash.ts` and `npm.cmd run build` continue writing hashes cleanly without clobbering any of the new header blocks.

---

## Phase 4 — P2: CI/CD Supply-Chain Hardening & Deferred Item

### `SEC-10` — GitHub Actions Least Privilege, SHA Pinning & APT Key Verification

- **Targets:** [.github/workflows/ci.yml](../../.github/workflows/ci.yml), [.github/workflows/backup.yml](../../.github/workflows/backup.yml)
- **Implementation Steps:**
  1. Add top-level `permissions: { contents: read }` to both `ci.yml` and `backup.yml` (compatible with `actions/upload-artifact` and deployment environments).
  2. Pin all third-party GitHub Actions to full 40-char commit SHAs with `# vX.Y.Z` inline version comments:
     - `actions/checkout` (`v4`)
     - `actions/setup-node` (`v4`)
     - `actions/cache` (`v4`)
     - `actions/upload-artifact` (`v4`)
     - `neondatabase/create-branch-action` (`v6`)
     - `neondatabase/delete-branch-action` (`v3`)
  3. In [.github/workflows/backup.yml](../../.github/workflows/backup.yml#L16-L18), verify the downloaded PostgreSQL signing key fingerprint (`B97B0AFCAA1A47F044F244A07FCC7D46ACCC4CF8`) with `gpg --show-keys --with-colons` (or `sha256sum`) against a temp file before moving it into `/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc`.

### `SEC-09` — Deferred / Monitor-Only (`board.undo`)

- **Locations:** [src/actions/index.ts](../../src/actions/index.ts#L57-L66), [src/server/board/undo.ts](../../src/server/board/undo.ts)
- **Decision:** Leave behavior unchanged for now. `board.undo` requires a 256-bit `randomBytes(32)` token hashed with SHA-256 and capped at a 10-minute lifetime, making guessing infeasible. Only add a lightweight per-IP throttle if Vercel Function logs or `app_errors` show sustained automated `POST /_actions/board.undo` abuse.

---

## Testing & Verification Plan

### Tests to Add / Update

1. **`tests/integration/analytics.test.ts`:** Update `GET /api/health?db=1` tests for `401` vs. Bearer `200`, tighten missing-`Origin` beacon test to require `Sec-Fetch-Site: same-origin` / `Referer`, and add a UA-rotation rate-limit test for `POST /api/hi`.
2. **`tests/integration/moderation.test.ts`:** Add test coverage for malformed `?from=` / `?to=` strings (`'bad'`, `'2026-02-31'`) in `notesList()`.
3. **`tests/unit/security.test.ts` (new):** Cover `validateSafeRegex()` (safe expressions, nested quantifiers, backreferences, `> 100`-char rejections), `clientIp()`, `maskIpPrefix()` (IPv4 `/16` & IPv6 `/48`), and `cleanIsoDate()`.

### Verification Commands (Windows PowerShell)

Run in sequence on an idle CPU (Vitest uses PGlite and must run single-file-parallel on Windows):

```powershell
npm.cmd audit --omit=dev --audit-level=high
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run contrast
npx.cmd vitest run --fileParallelism=false
npm.cmd run build
npm.cmd run budget
```

### Rollout Order

- **Step 1 (Immediate):** Ship **Phase 1 (`SEC-01`, `SEC-02`)** first as a focused commit to restore a green `main` CI run.
- **Step 2:** Ship **Phases 2–3 (`SEC-03`–`SEC-08`)** together with unit/integration tests and preview smoke-check `/api/hi`, `/api/health`, and `/keeper/*`.
- **Step 3:** Ship **Phase 4 (`SEC-10`)** and verify `CI` passes cleanly on PR / `main`.
