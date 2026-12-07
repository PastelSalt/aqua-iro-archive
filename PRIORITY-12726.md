# Priority Release & Ops Checklist (`2026-12-07`)

Remaining manual console, verification, and release steps before tagging **`v1.0.0`** and entering **maintenance mode** ([FINAL-RELEASE-MAINTENANCE-PLAN.md](./docs/plans/FINAL-RELEASE-MAINTENANCE-PLAN.md), [MAINTENANCE.md](./docs/MAINTENANCE.md)).

---

## P0 — Verify Production CI, Migrations & Deploy

- [ ] **Check GitHub Actions `CI` on `main`:** Confirm the `check` job (lint, contrast, Vitest, build, budget, Chromium + WebKit Playwright E2E, `npm audit --omit=dev --audit-level=high`) passes.
- [ ] **Confirm Production DB Migration (`migrate` job):** Confirm `db/migrations/0003_perf_indexes.sql` applied cleanly to production Neon in GitHub Actions (requires `DATABASE_URL_UNPOOLED` in the `production` GitHub environment).
- [ ] **Verify Live Deployment & Vercel Production Env:** Open `https://aqua-iro-archive.vercel.app` and confirm all Production environment variables exist in Vercel:
  - `CRON_SECRET`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `IP_HASH_SECRET`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `DISCORD_WEBHOOK_URL`.
- [ ] **Verify Daily Cron & Uptime Monitor:** Confirm Vercel Cron runs `/api/cron/cleanup` daily (`15 18 * * *`), and ensure any external uptime monitor hits public `GET /api/health` (**never** `?db=1` unauthenticated, which now returns `401`).

---

## P1 — Google Search Console Indexing Recovery

Run [SEO-INDEXING-PLAN.md](./docs/plans/SEO-INDEXING-PLAN.md) Phase 4 after Vercel finishes deploying `main`:

- [ ] **Verify Sitemap:** In GSC → **Sitemaps**, submit `https://aqua-iro-archive.vercel.app/sitemap-index.xml` and confirm status `Success` (`10` discovered URLs).
- [ ] **Confirm Intended `noindex`:** Verify the `Excluded by 'noindex' tag` entry is only `/gift`, `/404`, or `/keeper/login`.
- [ ] **Inspect Live Render:** Run **Inspect URL → Test Live URL → View Tested Page** on `/` and `/about`; confirm the **Screenshot** shows full page content with zero modal overlay.
- [ ] **Trigger Re-Crawl & Validation:** Click **Request Indexing** on `/` and main chapter pages (`/about`, `/discography`, `/streaming`, `/arts`, `/events`, `/clips`), and click **Validate Fix** on `Crawled - currently not indexed` and `Discovered - currently not indexed`.
- [ ] **Check External Backlinks:** Ensure descriptive links pointing to `https://aqua-iro-archive.vercel.app/` are live on `https://moekoworks.vercel.app` and the GitHub repository website field.

---

## P2 — Infrastructure, Security & Backup Drill

- [ ] **Neon Region Alignment:** Confirm the production Neon Postgres project region matches Vercel's pinned `sin1` region ([vercel.json](./vercel.json#L3-L5)).
- [ ] **Enable GitHub Branch Protection on `main`:** Require the CI `check` status check to pass before merging and disallow force-pushes.
- [ ] **Run One Live Backup Restore Drill:** Follow [RUNBOOK.md](./docs/RUNBOOK.md#restoring-from-a-weekly-backup) — download one `db-backup-*` artifact, decrypt with `age`, `pg_restore` into a temporary Neon branch, sanity-check row counts, and delete the temporary branch.
- [ ] **Align Local Node Version:** Switch local Node from `26` to **`24`** (matching [.nvmrc](./.nvmrc) and Vercel serverless runtime) when running local builds.

---

## P3 — Final Freeze (`v1.0.0`) & Local Repo Cleanup

- [ ] **Decide `CLAUDE.md` Tracking:** Either add `CLAUDE.md` to `.gitignore` or commit it explicitly so `git status` stays clean.
- [ ] **Tag & Publish `v1.0.0`:** Once P0–P2 pass:

  ```bash
  git tag -a v1.0.0 -m "Release v1.0.0 (maintenance mode)"
  git push origin v1.0.0
  ```

  Then publish release notes on GitHub and follow the cadence in [MAINTENANCE.md](./docs/MAINTENANCE.md).
