# Maintenance Guide — Aqua Iro Archive (`v1.0.0`)

Aqua Iro Archive is **feature-complete** and operates in **maintenance mode**. Active feature development and visual
redesigns are frozen. Repository changes are restricted to:

1. Security fixes and dependency updates.
2. Content corrections, missing credits, or takedown requests ([README Corrections & removals](../README.md#corrections-and-removals)).
3. Platform compatibility fixes (Vercel, Neon, Node LTS) and regressions.

See [FINAL-RELEASE-MAINTENANCE-PLAN.md](./plans/FINAL-RELEASE-MAINTENANCE-PLAN.md) for the release checklist and
re-open criteria, and [RUNBOOK.md](./RUNBOOK.md) for day-to-day Keeper / database operations.

---

## Operating Cadence

| Cadence       | Tasks                                                                                                                                                                                                                                                               |
| :------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Monthly**   | Review and merge grouped Dependabot PRs after CI (`check`) passes; run `npm audit --omit=dev --audit-level=high`; check Keeper **Errors** (`/keeper/errors`) and the daily Discord digest                                                                           |
| **Quarterly** | Run one backup decrypt + temporary Neon branch restore check ([RUNBOOK.md](./RUNBOOK.md#restoring-from-a-weekly-backup)); review Vercel & Neon usage vs Hobby quotas; check Google Search Console coverage; scan logs for `SEC-09` (`board.undo` POSTs)             |
| **Yearly**    | Bump Node LTS in [.nvmrc](../.nvmrc) + Vercel settings; upgrade Astro major version **only** if needed for a security fix; rotate `CRON_SECRET` / `IP_HASH_SECRET` (**never** rotate `BETTER_AUTH_SECRET`, per [RUNBOOK.md](./RUNBOOK.md#locked-out-of-two-factor)) |
| **On Event**  | Security advisory → patch within `7` days; content correction or takedown → handle promptly under README policy; outage or login lockout → follow [RUNBOOK.md](./RUNBOOK.md)                                                                                        |

---

## Dependency Updates (Dependabot)

- [.github/dependabot.yml](../.github/dependabot.yml) opens grouped monthly PRs (`production` and `development`) and
  monthly GitHub Actions SHA updates, capped at `3` open PRs with major version bumps ignored.
- Before merging a Dependabot PR, confirm CI passes (`lint`, `contrast`, `vitest`, `build`, `budget`, Playwright, and
  `npm audit --omit=dev --audit-level=high`).
- Dependabot Security Alerts remain immediate for out-of-band vulnerabilities.

---

## Content Corrections & Removals

1. Edit the relevant YAML under `src/content/**/*.yaml` (or remove the message via `/keeper/notes` Purge for board notes).
2. Run `npm run data` (if streams/talk changed), `npm test`, and `npm run build` before committing to `main`.

---

## Related Docs

- [RUNBOOK.md](./RUNBOOK.md) — Admin recovery (`reset-2fa`, `admin:reset-password`), analytics troubleshooting, backup restore
- [BOARD-SETUP.md](./BOARD-SETUP.md) — Initial Neon, Turnstile, Vercel, and Better Auth provisioning
- [FULL-AUDIT-COMPARISON-2026-12-04.md](./plans/FULL-AUDIT-COMPARISON-2026-12-04.md) — System audit baseline
