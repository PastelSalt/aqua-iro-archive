# Final Release & Maintenance-Mode Plan — Aqua Iro Archive

**Date:** 2026-12-07  
**Baseline Commit:** `cefdad7` (`main`)  
**Source Audit:** [FULL-AUDIT-COMPARISON-2026-12-04.md](./FULL-AUDIT-COMPARISON-2026-12-04.md)

Aqua Iro Archive has completed its major feature builds, mobile hardening, backend performance/CDN overhaul, SEO indexing unblocking, and security audit remediation (`9 / 10` findings closed). Transitioning from **active development** to **final product / maintenance mode (`v1.0.0`)** means locking out new features and visual redesigns: after release freeze, changes are strictly limited to security patches, dependency updates, content corrections or removals (under [README.md](../../README.md#L194) "Corrections and removals"), and breakage fixes.

---

## 1. Definition of Done (Freeze Exit Criteria)

All items below must pass before tagging `v1.0.0` and switching the repository to maintenance mode:

- [ ] **CI green on `main`:** Full GitHub Actions `check` job passes on `main`, including Playwright E2E on both `chromium` and `webkit`.
- [ ] **Production DB migrations applied:** GitHub Actions `migrate` job has applied [0003_perf_indexes.sql](../../db/migrations/0003_perf_indexes.sql) to production Neon.
- [ ] **Search Console verified:** Google Search Console reports `sitemap-index.xml` status as `Success` and indexing has begun across public routes.
- [x] **Full admin recovery ready:** Keeper recovery scripts cover **both** lost 2FA ([scripts/reset-2fa.ts](../../scripts/reset-2fa.ts)) and a lost passphrase ([scripts/reset-password.ts](../../scripts/reset-password.ts)).
- [ ] **Backup restore verified:** Procedure documented in [RUNBOOK.md](../RUNBOOK.md#restoring-from-a-weekly-backup); run one live drill against a temporary Neon branch before tagging `v1.0.0`.
- [x] **Maintenance-pace dependency automation:** [.github/dependabot.yml](../../.github/dependabot.yml) tuned to monthly minor/patch updates instead of weekly noise.
- [x] **Documentation consolidated:** Superseded plans archived under `docs/plans/archive/`, [MAINTENANCE.md](../MAINTENANCE.md) created, and [README.md](../../README.md) + [LOG.md](../../LOG.md) reflect `v1.0.0` maintenance status.
- [x] **Deferred frontend decisions closed:** Every deferred Phase 2 item below is recorded cleanly as **Done** or **Won't Do**.
- [ ] **Release tagged:** `v1.0.0` annotated git tag and GitHub Release published.

---

## 2. Phase 0 — Ops Verification (No Code Changes)

Verify existing production state before modifying code or freezing:

1. **GitHub Actions CI & Migrations (`cefdad7`):** Confirm both the `check` job and the production `migrate` job (`0003_perf_indexes.sql`) succeeded on `cefdad7` in GitHub Actions.
2. **Google Search Console Playbook:** Run [SEO-INDEXING-PLAN.md](./SEO-INDEXING-PLAN.md) Phase 4 — submit `https://aqua-iro-archive.vercel.app/sitemap-index.xml`, run **Test Live URL** on `/` and `/about` (confirming the screenshot shows page content with zero modal overlay), click **Request Indexing**, and click **Validate Fix** on the two coverage groups.
3. **Neon Region Alignment:** Confirm the production Neon Postgres project is hosted in the same region as Vercel's pinned `sin1` serverless region ([vercel.json](../../vercel.json#L3-L5)).
4. **Vercel Production Environment Variables:** Verify `CRON_SECRET`, `BETTER_AUTH_SECRET`, `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `IP_HASH_SECRET`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, and `DISCORD_WEBHOOK_URL` are all present in Vercel Production.
5. **Cron & External Uptime Monitor:** Confirm Vercel Cron runs `/api/cron/cleanup` daily (`15 18 * * *`) and confirm any external uptime monitor hits public `GET /api/health` (no `?db=1`, zero DB wakeups).

---

## 3. Phase 1 — Must-Do Before Freeze (Backend, Ops & Docs Only; Zero Visitor UI Change)

### 1.1 Admin Passphrase Recovery (`scripts/reset-password.ts`)

[docs/RUNBOOK.md](../RUNBOOK.md#L46-L48) explicitly notes that a forgotten Keeper passphrase causes permanent lockout because sign-up/email reset are disabled and [scripts/create-admin.ts](../../scripts/create-admin.ts) fails on an existing email.

- Add `scripts/reset-password.ts` and `"admin:reset-password": "tsx scripts/reset-password.ts"` to [package.json](../../package.json).
- Match `create-admin.ts` conventions: take target email, prompt for the new passphrase without echoing characters to the terminal, enforce minimum `14` characters (matching [src/server/auth.ts](../../src/server/auth.ts#L39)), hash via Better Auth's own password hasher, update the `account` credential row, and write an `admin_actions` audit row.
- Add a unit/integration test against PGlite covering valid reset, short-passphrase rejection, and unknown-email handling.
- Update [docs/RUNBOOK.md](../RUNBOOK.md#L46-L48) with the tested `npm run admin:reset-password` recovery flow.

### 1.2 Tune Dependabot to Maintenance Pace ([.github/dependabot.yml](../../.github/dependabot.yml))

Currently `.github/dependabot.yml` opens weekly PRs grouping all npm packages (`all: ['*']`) and weekly GitHub Actions PRs — too noisy once development freezes.

- Set `package-ecosystem: npm` to `schedule: { interval: monthly }`, split into `production` (`dependency-type: production`) and `development` (`dependency-type: development`) groups.
- Ignore major bumps (`ignore: [{ dependency-name: "*", update-types: ["version-update:semver-major"] }]`) so Astro/Vite/DB major releases don't churn automatically during maintenance.
- Add `open-pull-requests-limit: 3`.
- Set `package-ecosystem: github-actions` to `schedule: { interval: monthly }` (Dependabot will keep the 40-char SHA pins in [ci.yml](../../.github/workflows/ci.yml) and [backup.yml](../../.github/workflows/backup.yml) updated cleanly).
- Rely on GitHub Dependabot **Security Alerts** for immediate out-of-band vulnerability notifications.

### 1.3 Backup Restore Drill

Verify backups actually restore cleanly before freezing:

1. Download one `db-backup-*` GitHub Actions artifact produced by [backup.yml](../../.github/workflows/backup.yml).
2. Decrypt `aqua-YYYYMMDD.dump.age` locally using the `age` private key matching `ops/backup-recipient.txt`.
3. Create a temporary Neon branch and restore via `pg_restore --no-owner --clean --if-exists`.
4. Run quick row-count sanity checks (`messages`, `reports`, `blocked_terms`, `analytics_daily`, `user`), then delete the temporary Neon branch.
5. Document the exact tested restore commands in [docs/RUNBOOK.md](../RUNBOOK.md).

### 1.4 Node Runtime Alignment

Local builds currently run on Node `26`, triggering Vercel's runtime mismatch warning against Node `24` while CI reads `.nvmrc`. Align the local environment with `.nvmrc` (`24`) and note the required `.nvmrc` Node version explicitly under `## Run it locally` in [README.md](../../README.md#L127).

### 1.5 Branch Protection on `main` (GitHub Settings — User)

Enable GitHub branch protection rules on `main`: require pull requests or at minimum require the CI `check` status check to pass before merging/deploying, blocking accidental force-pushes.

---

## 4. Phase 2 — Optional Final Frontend & CDN Polish (Decide Before Freeze)

Because **no frontend work should happen after entering maintenance mode**, decide each deferred item from [FULL-AUDIT-COMPARISON-2026-12-04.md](./FULL-AUDIT-COMPARISON-2026-12-04.md#b-intentionally-deferred-frontend--cdn-optimizations-awaiting-your-product-decision) upfront — either ship it now or formally mark it **Won't Do** below.

| Item                                                                  | Visitor-Visible Change                                                        | Savings                                                                                                           | Risk   | Decision (`v1.0.0`)                                                |
| :-------------------------------------------------------------------- | :---------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------- | :----- | :----------------------------------------------------------------- |
| **Stop Home hidden-outfit eager preload (`2.5 s` `arm()`)**           | None (`show()` already eagerly loads when switching outfits)                  | `~354 KB` mobile bandwidth per `/` visit                                                                          | Low    | **Done** (`src/pages/index.astro`)                                 |
| **Lazy `/aqua-time.json` fetch or tiny `/on-this-day.json` split**    | None (On This Day toast & TIME deck stay identical)                           | Per-month `/on-this-day/[month].json` (~`10 KB` raw / ~`3 KB` gz) replaces `131.1 KB` `/aqua-time.json` passively | Low    | **Done** (`/on-this-day/[month].json`, `AquaTime.tsx`)             |
| **Load `/talk.json` on interaction (`pointerenter`/`focus`/`click`)** | None (initial SSR greeting already renders; subsequent lines load seamlessly) | `33.2 KB` avoided on passive page views                                                                           | Low    | **Done** (`DialogueBox.tsx`)                                       |
| **Single-call `BoardApp` load + `seed=1..10`**                        | None (faster initial `/messages` load; random order variety still 10 seeds)   | Cuts `2 + ceil(N/60)` calls to `1` request; `5×` edge cache hit rate                                              | Low    | **Done** (`list.ts`, `api/messages`, `BoardApp.tsx`)               |
| **Paginate/window `/streaming` SSR HTML**                             | Older rows require scrolling / clicking "Show more" unless searching          | Shrinks `/streaming` HTML `548.1 KB -> ~120 KB`                                                                   | Medium | **Won't Do** (deferred for `v1.0.0` to avoid UI changes)           |
| **Responsive `/arts` section banners + dedupe `getImage()`**          | None visually (smaller crisp `<Picture>` srcsets on phones; build dedupe)     | Cuts `/arts` mobile image transfer (`~57 MB` full gallery refs, `414.8 KB` HTML)                                  | Medium | **Won't Do** (deferred for `v1.0.0` to avoid gallery markup churn) |
| **Japanese fonts: self-hosted vs. Google Fonts CDN**                  | Slight font swap timing / external font DNS vs. 100% self-hosted privacy      | Removes `360` `.woff2` (`7.59 MB`) + `273.6 KB` `jp.css` from Vercel CDN                                          | Medium | **Won't Do** (keep 100% self-hosted privacy guarantees)            |

---

## 5. Phase 3 — Documentation Consolidation & Freeze (`v1.0.0`)

1. **Archive Superseded Plans:** Move finished/superseded historical plans out of `docs/plans/` into `docs/plans/archive/`:
   - `FULL-UPDATE-PLAN.md`, `IMPROVEMENT-PLAN.md`, `KEEPER-AUDIT-AND-REORG-PLAN.md`, `KEEPER-BRAND-HARMONY-PLAN.md`, `KEEPER-REDESIGN-PLAN.md`, `KEEPER-UPDATE-PLAN.md`, `DOCK-PLAN.md`, `VISUAL-REFINEMENT-PLAN.md`, `ANALYTICS-PLAN.md`, `AUDIT-2026-10-13.md`, `MESSAGES-WALL-PLAN.md`, `MOBILE-IOS-CHROME-PLAN.md`.
   - Keep active reference docs at top level: `ANALYTICS-REBUILD-PLAN.md`, `BACKEND-PERF-CDN-AUDIT.md`, `BACKEND-PERF-CDN-PLAN.md`, `SECURITY-AUDIT-2026-12-04.md`, `SECURITY-REMEDIATION-PLAN.md`, `SEO-INDEXING-PLAN.md`, `FULL-AUDIT-COMPARISON-2026-12-04.md`, and `FINAL-RELEASE-MAINTENANCE-PLAN.md`.
2. **Create `docs/MAINTENANCE.md`:** Document the maintenance cadence below, Dependabot PR merge checks, content correction & takedown steps, and incident links to [docs/RUNBOOK.md](../RUNBOOK.md).
3. **Update [README.md](../../README.md) & [LOG.md](../../LOG.md):**
   - Add a **Project status: Complete — maintenance mode (`v1.0.0`)** note to `README.md`.
   - Append a final `v1.0.0` milestone entry to `LOG.md`.
4. **Decide Untracked `CLAUDE.md` & Commit Audit Docs:**
   - Commit [FULL-AUDIT-COMPARISON-2026-12-04.md](./FULL-AUDIT-COMPARISON-2026-12-04.md) and the Phase 1–3 updates.
   - Explicitly decide whether to commit [CLAUDE.md](../../CLAUDE.md) or add it to `.gitignore` so the working tree stays clean.
5. **Final Verification Suite:** Run the full gate cleanly before tagging:
   - `npm.cmd audit --omit=dev --audit-level=high`
   - `npm.cmd run lint`
   - `npm.cmd run typecheck`
   - `npm.cmd run contrast`
   - `npx.cmd vitest run --fileParallelism=false`
   - `npm.cmd run build`
   - `npm.cmd run budget`
6. **Tag & Publish Release:** Create annotated tag `git tag -a v1.0.0 -m "Release v1.0.0 (maintenance mode)"`, push with `--tags`, and publish GitHub Release notes.

---

## 6. Maintenance Cadence (Post-`v1.0.0` Operating Schedule)

| Cadence       | Tasks                                                                                                                                                                                                                                        |
| :------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Monthly**   | Merge grouped Dependabot PRs after CI (`check`) is green; run `npm audit --omit=dev --audit-level=high`; glance at Keeper **Errors** (`/keeper/errors`) and the daily Discord digest                                                         |
| **Quarterly** | Run one backup decrypt + Neon branch restore spot-check; check Vercel & Neon usage vs. Hobby quotas; inspect Google Search Console coverage; review logs for `SEC-09` (`board.undo` POSTs)                                                   |
| **Yearly**    | Bump Node LTS (`.nvmrc` + Vercel project settings); upgrade Astro major version **only** if required by a security fix; rotate `CRON_SECRET` / `IP_HASH_SECRET` (**never** rotate `BETTER_AUTH_SECRET`, per [RUNBOOK.md](../RUNBOOK.md#L37)) |
| **On Event**  | Security advisory -> patch within `7` days; content correction or takedown -> follow [README.md](../../README.md#L194); outage / DB issue -> follow [RUNBOOK.md](../RUNBOOK.md)                                                              |

---

## 7. Accepted Residual Risks & Won't Do List

- **`SEC-09` (`board.undo`):** Monitor-only. Requires a 256-bit random token (SHA-256 hashed, 10-minute lifetime); throttling is unwarranted unless automated POST spam appears in logs.
- **Moderate Transitive Advisories (`6` prod / `13` total):** Track upstream `glob`, `minimatch`, and `drizzle-kit` (`esbuild` dev-only) releases via monthly Dependabot PRs.
- **No Local Windows Playwright Binary:** Linux CI executes full `chromium` and `webkit` E2E suites cleanly; local Playwright install on Windows stays optional.
- **Declined Phase 2 Items:** Any Phase 2 items marked **Won't Do** by the user are locked out alongside new features once `v1.0.0` is tagged.

---

## 8. Re-Open Criteria (Returning to Active Development)

The project leaves maintenance mode only if one of the following occurs:

1. A deliberate new archival content era or commemorative milestone update is planned.
2. A breaking platform deprecation by Vercel (e.g., Node runtime EOL, serverless adapter change) or Neon requires code migration.
3. An unpatched Critical/High security vulnerability requires upgrading a major framework version (e.g., Astro or Better Auth).
