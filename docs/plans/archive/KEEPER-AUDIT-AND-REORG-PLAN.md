# Keeper Site Audit, Data Reorganization & `main` Branch Protection Plan

|                  |                                                                                                                                                                                                                                                               |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Status**       | **Draft / Proposed 2026-12-02**                                                                                                                                                                                                                               |
| **Goal**         | Make `/keeper` visually calm, scannable, and self-consistent by reorganizing how existing data is presented — with **zero backend, API, or database changes** — and lock down GitHub's `main` branch against accidental direct pushes and unverified deploys. |
| **Scope**        | `src/layouts/Keeper.astro`, `src/pages/keeper/*`, `src/scripts/keeper/*`, `src/styles/keeper.css`, and GitHub repository settings (`PastelSalt/aqua-iro-archive`).                                                                                            |
| **Out of scope** | `src/server/*`, `src/pages/api/*`, `src/actions/keeper.ts`, database schemas/migrations, and public archive pages.                                                                                                                                            |

---

## §0 Ground rules

1. **Zero backend / API / DB changes.** Every change reads the exact JSON payloads already returned by `GET /api/admin/stats` (`src/pages/api/admin/stats.ts`), `GET /api/admin/insights` (`src/pages/api/admin/insights.ts`), and existing server-rendered page queries (`attention()`, `getSettings()`, `labels()`, `queue()`, `notesList()`, `auditList()`, `appErrors`).
2. **Every moderation & security behavior stays intact.** Queue shortcuts (`J`/`K`/`A`/`R`/`X`), 5-second undo toasts, bulk approve/remove, typed purge confirmation, CSV audit export, instant-save settings, word-list tester, Discord alert test, and 2FA/session controls must remain functionally unchanged.
3. **No new dependencies or external origins.** Keep hand-drawn SVG charts in `src/scripts/keeper/ui.ts` and local Phosphor sprite icons (`KeeperIcons.astro` / `KIcon.astro`) so CSP headers and bundle budgets stay untouched.
4. **Accessible & mobile-friendly.** Replace hover-only `title="..."` explanations with readable inline hints or collapsible `<details>` blocks, keep color + text/icon paired on deltas and statuses, and verify both laptop and phone viewports.

---

## §1 Detailed Audit Findings (Current State)

### 1.1 Time scopes & metric contradictions (`src/scripts/keeper/visitors.ts` & `src/scripts/keeper/ui.ts`)

1. **The "Visits" chart does not plot Visits.**
   - `visitors.ts` titles the main chart card **`Visits`** (line 255), yet `allPts` maps `a` to `v.series.pageviews` and `b` to `v.series.visitors` (lines 189–194), and `barChart(...)` renders `aLabel: 'Page views'`, `bLabel: 'Visitors'` (line 413). `v.series.visits` is already returned by `/api/admin/stats` (`src/server/analytics.ts` line 452) and completely unused.
2. **The range bar sits _below_ the chart it silently mutates.**
   - `.k-range` (`Details for: Today / 7 days / 30 days / 90 days / 1 year`, lines 273–308) is placed underneath the chart as if it only controls the KPIs and Breakdowns below it.
   - However, in `src/server/analytics.ts` (lines 406–426), when `unit === 'day'`, the backend generates `Math.max(14, Math.min(days, 90))` daily buckets (capped at 90 even for `1y`), whereas `unit === 'week'` and `unit === 'month'` are fixed at 12 weeks / 12 months regardless of `range`.
   - Meanwhile, `visitors.ts` trims leading zero-traffic periods up to the last 14 periods (lines 197–198). Consequently, the chart's summary line (`"X page views · Y visitors in this chart"`, line 201) regularly shows different totals from the `"Details for"` summary right below it (`"X visits · Y visitors · Z page views in this period"`, line 286) with no explanation of the window difference.
3. **Split and duplicated KPI rows.**
   - Top row (`Overview`, `.k-kpis` in pink, lines 251–252) shows `Today / This week / This month` with **Visits** as the primary number and `visitors · page views` in small text.
   - Lower row (`.k-kpis--navy`, lines 309–345) shows **Average visit**, **Bounce rate**, **Pages per visit**, and **Visitors** (`per day, added up`), while **Visits** and **Page views** for that selected range are reduced to a small gray sentence inside `.k-range` (line 286).
4. **Awkward period-card collapsing (`visitors.ts` lines 212–245).**
   - When `P.today`, `P.week`, and `P.month` have identical counts (`same()`), `periodCards` filters out `This week` and `This month`. Because `.k-kpis` uses `grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr))` (`src/styles/keeper.css` line 550), a single remaining card stretches across 100% of the page width with the label `"Today (also this week and month) · visits"`.
5. **Inverted Bounce Rate delta badge color (`src/scripts/keeper/ui.ts` lines 183–195 & `src/lib/keeper-format.ts` lines 60–69).**
   - `change()` returns `dir: 'up'` for any positive percentage and `dir: 'down'` for any negative percentage, and `kpi()` unconditionally maps `up` → `.k-change--up` (green) and `down` → `.k-change--down` (red).
   - For **Bounce rate** (`visitors.ts` lines 320–327), a higher bounce rate (`▲ 12%`) renders green and a lower bounce rate (`▼ 12%`) renders red — inverting good and bad.
6. **Definitions are hidden in hover-only `title` attributes.**
   - The `HOW` dictionary (`visitors.ts` lines 96–103) explaining the subtle difference between _Visits_ (browser tabs), _Visitors_ (daily-changing salt summed across days, so one person on 3 days counts 3×), and _Page views_ is only attached via `title: o.hint` on `.k-kpi` (`ui.ts` line 184). Touch/mobile users cannot see it, and desktop users don't know to hover.

### 1.2 Visualization & layout quirks (`src/scripts/keeper/ui.ts` & `src/styles/keeper.css`)

1. **Nested `barChart` Y-axis only scales on `p.a` (`ui.ts` line 256).**
   - `const max = Math.max(1, ...points.map((p) => p.a));` assumes `p.b <= p.a`.
   - For **Visitors** (`pageviews >= visitors`), that holds. For the **Board chart** (`boardChart()`, `Notes` = `a`, `Reports` = `b`), a quiet day with `0` notes and `2` reports causes `y(p.b)` to go negative — drawing the inner report bar above the top of the SVG box.
   - Even when `b <= a`, drawing `b` centered inside `a` makes small values hard to read next to tall outer bars.
2. **`barList` lacks share percentages and crowds long labels (`ui.ts` lines 204–228, `keeper.css` lines 767–796).**
   - Every bar track is scaled relative to `#1` (`r.value / max`), and only the raw count is shown. Without `%` share, you can't tell if `#1` is 90% of traffic or 15% (only `Countries` has a hardcoded Japan-specific sentence at `visitors.ts` line 364).
   - `Top pages` combines title + path into one string (`"Discography (/discography)"`) inside `.k-bars__label` with `text-overflow: ellipsis`, clipping the path on narrow cards.
3. **7 × 24 Heatmap is cramped, unlabelled, and uses Sunday-first rows (`ui.ts` lines 389–419, `keeper.css` lines 699–716).**
   - Rendered inside `.k-grid` (`minmax(280px, 1fr)`), `Busiest hours and days` shares a row with `Where visits come from` and `Top pages`, squeezing `34px + 24 columns` into ~300–400 px (~10 px per cell).
   - Column headers only print `0`, `6`, `12`, `18` with no AM/PM context or `Less → More` intensity legend.
   - `DAYS = ['Sun', 'Mon', ...]` starts on **Sunday**, contradicting the page header's explicit note `"weeks start on Monday"` (`visitors.ts` line 158; note that `analytics.ts` line 433 populates `weekly[dow]` using PostgreSQL `EXTRACT(DOW ...)` where `0 = Sunday`, so the array itself is `0..6 = Sun..Sat`).

### 1.3 Dashboard overload & structural confusion (`src/pages/keeper/index.astro`)

1. **The Dashboard duplicates the entire Visitors page and part of Insights.**
   - `index.astro` renders: Welcome card → Needs you → The board (4 tiles + 30d chart) → The archive (6 static build tiles) → `renderVisitors(host, { full: false })` (Overview + Visits chart + Details range bar + 4 Navy KPIs + Audience group + Traffic group + Engagement group with 4 Insight cards) → Privacy note.
   - That is 20+ cards on the landing screen, making `/keeper/visitors` feel redundant except for OS, Languages, 25-row depth, and the heatmap.
2. **Static build metrics interrupt live operational sections.**
   - `The archive` (`Streams`, `Clips`, `Songs`, `Art`, `Events`, `Talk scenes` from `labels()`) is static data from content files at build time, yet it sits right in the middle between live **Board moderation** and live **Visitors**.
3. **"Needs you" vs. "The board" terminology mismatch.**
   - `attention()` counts `reported` (any note with `report_count > 0`, including `visible` notes) while the Board tile right below it counts `under_review` (notes auto-hidden after hitting `report_threshold`). Seeing `2 reported notes` in `Needs you` above `0 Under review` in `The board` looks inconsistent without a brief label explaining that reported notes stay visible until the threshold or review.

### 1.4 Archive Insights 27-card wall (`src/pages/keeper/insights.astro` & `src/server/insights.ts`)

1. **Unfiltered 6-group, 27-card wall.**
   - `insights.astro` dumps all 6 groups (`Listening`, `The archive`, `Talk with Aqua`, `Site features`, `Board`, `Health`) and all 27 cards onto one vertical scroll, with up to 25 rows per card (`limit: 25` at line 109).
2. **Empty cards take full card height.**
   - Cards with zero events in the chosen range render a full `.k-card` containing `"No data yet."`, burying active cards on quiet days or shorter ranges (`Today`, `7 days`).

### 1.5 Navigation & cross-page mismatches (`src/layouts/Keeper.astro`, `errors.astro`, `queue.astro`)

1. **Errors sidebar badge vs. Errors page default.**
   - `Keeper.astro` line 53 sets the red Errors badge to `counts?.errors24 ?? 0` (24-hour window), while `/keeper/errors` (`errors.astro` line 14) defaults to `?since=7d`. Clicking a badge showing `2` opens a page showing `14` (or `0` badge vs `5` errors), causing immediate confusion.
2. **Queue tabs omit individual counts.**
   - `Keeper.astro` line 36 shows `(counts?.reported ?? 0) + (counts?.held ?? 0)` as one combined Queue badge, while `queue.astro` tabs (`Reported` / `Held`, lines 29–36) show no counts, forcing the keeper to click both tabs to see where the items are.
3. **Sidebar section label `Site` is vague.**
   - `Visitors` and `Archive insights` sit under `Site` (`Keeper.astro` line 43), whereas `Analytics` more accurately separates traffic/event telemetry from `Board` and `Records`.

---

## §2 Phase 1 — Streamline the Dashboard (`index.astro`, `visitors.ts`)

**Goal:** Turn `/keeper` into a fast, scannable daily pulse (~1 screen of key numbers) instead of a copy of `/keeper/visitors`.

### Target Dashboard Flow (top to bottom)

1. **Welcome card** (unchanged).
2. **Needs you** (`k-attn`):
   - Keep `reported`, `held`, and `errors24` alerts (and calm state when 0).
   - Update `reported` sublabel to clarify: `reported note(s) waiting in queue`.
3. **Visitors snapshot** (simplified `renderVisitors(host, { mode: 'summary' })` or `full: false` streamlined):
   - Always render all **3 period KPI cards** (`Today`, `This week`, `This month`) in a stable 3-column grid. If `weekIsToday` or `monthIsWeek`, keep the card and add a quiet pill/subnote (`same as today` / `same as this week`) rather than deleting cards and stretching one card full-width.
   - Render the **Visits & Page views** trend chart (`Daily / Weekly / Monthly` toggle) with an explicit window caption (`Last 14 days · Daily`, etc.) and a clear footer action: **`Open full Visitors report (breakdowns, ranges & heatmap) → /keeper/visitors`** plus a secondary link to **`/keeper/insights`**.
   - **Remove** from the Dashboard: the `Details for` range bar, the 4 secondary navy KPIs, the `Audience` group, the `Traffic` group, and the `Engagement` insight cards (all of which belong on `/keeper/visitors` and `/keeper/insights`).
4. **The board**:
   - Keep the 4 status tiles (`Visible notes`, `Under review`, `Held`, `Removed (30 days)`), adding `"still on board if reported"` / `"hidden after reports"` clarity so `Under review` vs `Needs you → reported` is unmistakable.
   - Keep the 30-day **Notes and reports** chart (with the Y-axis fix from §3.4).
5. **The archive** (de-emphasized at the bottom, above the privacy note):
   - Compact the 6 static build-count tiles into a tighter horizontal strip / smaller tiles (or keep `.k-tiles` at the bottom with a clear note: `"Static content counts from site build"`), so live data comes first.
6. **Privacy note** (unchanged).

---

## §3 Phase 2 — Reorganize `/keeper/visitors` (`visitors.astro`, `visitors.ts`, `ui.ts`, `keeper.css`)

**Goal:** Make every control clearly govern what sits beneath it, fix misleading labels and math, and make the charts effortless to read.

### 3.1 Clear two-tier page structure

1. **Tier 1 — Fixed Snapshot (`Overview`):**
   - `Today`, `This week (from Monday)`, `This month` — always 3 balanced cards (`Visits` primary, `visitors · page views` secondary). Never altered by the range picker below.
2. **Tier 2 — Period Report (governed by one top-level Range Bar):**
   - Place the **`Range` segmented control** (`Today`, `7 days`, `30 days`, `90 days`, `1 year`) and `Include preview & dev` checkbox in a sticky/prominent `.k-range` header **above** the chart and all breakdowns so it is obvious what the selector controls.
   - **Unified 6-card KPI grid** right under the Range Bar (replacing the split text sentence + 4 cards):
     - Row 1 (Volume, pink/navy): **Visits**, **Visitors** (`daily sum`), **Page views** — all showing period-over-period delta badges from `s.prev` when available.
     - Row 2 (Engagement, navy): **Average visit**, **Bounce rate** (with `invertDelta: true` so ▼ is green `.k-change--ok` and ▲ is red `.k-change--danger`), **Pages per visit**.
   - **Collapsible `"How these numbers are counted"` `<details>` strip** right below the KPIs (displaying the `HOW` definitions in plain text for touch & desktop users, while keeping `title` tooltips too).

### 3.2 Align Chart Title, Window, and Series

- Add a small **metric switch** in the chart header alongside `Daily / Weekly / Monthly`:
  - **`Page views & visitors`** (plots `v.series.pageviews` + `v.series.visitors`, default)
  - **`Visits`** (plots `v.series.visits` — already present in the API response!)
- Rename the chart heading dynamically to match the selected view (`Page views & visitors` or `Visits`), and print the exact window in `.k-card__sub`:
  - `Daily` → e.g. `"Last 14 days (daily) · X page views · Y visitors in this chart"` (or `"Last 30 days"`, matching `pts.length` / `RANGE_DAYS` cap of 90d so users see why `1 year + Daily` shows up to 90 days).
  - `Weekly` → `"Last 12 weeks (from Monday) · …"`
  - `Monthly` → `"Last 12 months · …"`

### 3.3 Fix `barChart` Scaling & Legibility (`src/scripts/keeper/ui.ts`)

- Change `const max = Math.max(1, ...points.map((p) => Math.max(p.a, p.b)));` so `p.b` can **never** overflow above the top of the SVG (fixing `boardChart` when `reports > notes`).
- Optionally accept `single?: boolean` in `barChart` so the `Visits` view draws clean single bars without an inner bar.

### 3.4 Improve Breakdown Lists (`ui.ts`, `visitors.ts`)

- **`barList` percentage shares:** Add an optional `total?: number` (or `showShare?: boolean`, defaulting to sum of `rows` when `total` is provided) in `barList()` to display `value (XX%)` or a subtle muted `%` next to the count, making `Devices`, `Browsers`, `Countries`, `Languages`, `OS`, and `Referrers` immediately proportional. _(Note: for `Top pages` / multi-page counts where a visitor hits multiple pages, pass `total: s.pageviews` or omit `%` if ambiguous — only show `%` where shares sum meaningfully or represent `% of visits/views`.)_
- **`Top pages` formatting:** Update `pageLabel` in `visitors.ts` to return `{ label, hint }` (`label`: `CHAPTERS` title like `Discography`, `hint`: `/discography`) instead of concatenating `"Discography (/discography)"`, since `BarRow` already supports `r.hint` (`ui.ts` lines 202, 219)!
- **Dynamic `Countries` summary:** Replace the hardcoded `jp` / `"% of visits came from Japan"` line (`visitors.ts` lines 206, 364) with a dynamic top-country summary (`"Top: Japan (64% of known visits)"` using `regionName(v.countries[0].x)`), while keeping the `oneCountry` Vercel-header warning check.

### 3.5 Full-Width, Monday-First `7 × 24` Heatmap (`ui.ts`, `keeper.css`)

- Give `Busiest hours and days` its own full-width span (`k-card--wide` / `grid-column: 1 / -1`) inside the `Traffic` grid so all 24 hourly columns have comfortable touch/hover width.
- Reorder the 7 rows client-side from `[0=Sun, 1=Mon..6=Sat]` to **`[1, 2, 3, 4, 5, 6, 0]` (`Mon` through `Sun`)** so it matches `"weeks start on Monday"`.
- Improve hour column headers (`12a`, `6a`, `12p`, `6p`) and add a compact `Less [][][][] More` legend beside the `"Busiest: …"` peak readout.

---

## §4 Phase 3 — Organize `/keeper/insights` (`insights.astro`, `keeper.css`)

**Goal:** Turn a 27-card wall into a focused, filterable explorer without changing `/api/admin/insights`.

1. **Group tabs (`All` + the 6 groups):**
   - Render a horizontal tab/pill strip (`All`, `Listening`, `The archive`, `Talk with Aqua`, `Site features`, `Board`, `Health`) above `data-groups` with a badge showing how many non-empty cards each group has in the selected range.
   - Selecting a group filters the rendered groups in the browser with zero extra API calls.
2. **Hide empty cards by default:**
   - Add a `"Show empty cards"` checkbox (unchecked by default) next to the range/group bar.
   - Cards with `c.rows.length === 0` are tucked away; if a group has hidden empty cards, show a single quiet line below its grid (`"3 cards have no activity in this period"`).
3. **Top-6 preview with `"Show all"` expand:**
   - Default `barList` inside Insights cards to `limit: 6` (down from 25) and, when `c.rows.length > 6`, render a subtle `"Show all N"` button in the card footer that expands the full list in place (all 25 rows are already in memory from `/api/admin/insights`).

---

## §5 Phase 4 — Navigation & Cross-Page Polish (`Keeper.astro`, `errors.astro`, `queue.astro`)

1. **Match Errors badge to Errors page default:**
   - In `Keeper.astro`, when `counts?.errors24` > 0, link the `Errors` nav item to `/keeper/errors?since=24h` (matching the 24h red badge), or change `errors.astro` default `since` to `'24h'` when `Astro.url.searchParams.get('since')` is absent and 24h errors exist (keeping `7d` and `all` one click away in the segmented bar).
2. **Queue tab counts (`queue.astro`):**
   - Pass `attention()` counts (or reuse `Astro.locals` / fetch `attention(dbTx())`) so the tabs read **`Reported (N)`** and **`Held (N)`**, matching the combined sidebar badge.
3. **Sidebar group naming (`Keeper.astro`):**
   - Rename sidebar group `Site` → `Analytics` (`Visitors`, `Archive insights`) so every group name describes the task (`Board`, `Analytics`, `Records`, `Account`).

---

## §6 Verification Plan (when implementing)

1. **Confirm zero backend changes:** `git diff --name-only` shows only files under `src/layouts/Keeper.astro`, `src/pages/keeper/`, `src/scripts/keeper/`, `src/styles/keeper.css` (plus this plan doc if on the same branch). No edits to `src/server/`, `src/pages/api/`, or `src/actions/`.
2. **Local visual preview:**
   - Run `npm run keeper:preview` (uses `scripts/dev/keeper-preview.mjs` with mock DB data) and inspect `/keeper`, `/keeper/visitors`, `/keeper/insights`, `/keeper/queue`, `/keeper/errors` on both desktop (~1280px) and mobile (~390px) viewports.
   - Verify edge cases: all-zero / Today==Week==Month data, `Reports > Notes` on `boardChart`, empty insight cards, `Show all` expansion, bounce-rate delta color (`▼` green, `▲` red), and Monday-first heatmap ordering.
3. **Automated checks (same suite as CI):**
   - `npm run lint`
   - `npm run contrast`
   - `npm run test`
   - `npm run build`

---

## §7 Protecting the `main` Branch on GitHub

### Why GitHub is warning & why this matters here

In `.github/workflows/ci.yml`:

- **`check` job** runs on `pull_request` and `push` to `main` (`lint`, `contrast`, `test`, optional Neon migration branch test, `build`, `budget`, Playwright Chromium + WebKit, `npm audit`).
- **`migrate` job** triggers **automatically on `push` to `main`** (`environment: production`, running `npm run db:migrate && npm run db:seed` against `DATABASE_URL_UNPOOLED`).
- Vercel also deploys production from `main`.

Without branch protection, any direct `git push origin main` or accidental `--force` bypasses PR review and CI gating, and immediately runs production database migrations and a production deployment.

### Step-by-step GitHub Configuration (Solo Maintainer + Feature/`claude/*` Branches)

Open **`github.com/PastelSalt/aqua-iro-archive` → Settings → Rules → Rulesets → New ruleset → New branch ruleset** _(Note: if this is a private repository on a free GitHub plan without Rulesets, apply the equivalent settings under **Settings → Branches → Add classic branch protection rule** with branch name pattern `main`)._

1. **Ruleset Name:** `Protect main`
2. **Enforcement status:** `Active`
3. **Target branches:** `Add target` → **Include default branch** (`main`)
4. **Rules to enable:**
   - [x] **Restrict deletions** — blocks deleting `main`.
   - [x] **Block force pushes** — blocks rewriting history on `main`.
   - [x] **Require a pull request before merging**
     - **Required approvals:** **`0`** _(Critical for a solo maintainer: GitHub forbids approving your own PRs, so setting `1` would block you from merging your own work)._
     - **Allowed merge methods:** Merge commit / Squash / Rebase (keep your preference; `Squash` or `Merge` both trigger `push` to `main` cleanly).
   - [x] **Require status checks to pass**
     - Click **Add checks** → add **`check`** (the exact job name in `.github/workflows/ci.yml`).
     - _(Recommended)_ Enable **Require branches to be up to date before merging** so a PR is always tested against the latest `main` before merging.
5. **Bypass list:**
   - Leave **empty** for strict protection (blocks accidental `git push origin main` from local terminals too), **or** add `Repository admin` only if you want an emergency hotfix override.

### Lock down the `production` Environment secrets

Both `.github/workflows/ci.yml` (`migrate`) and `.github/workflows/backup.yml` (`backup`) use `environment: production` to access `DATABASE_URL_UNPOOLED`:

1. Go to **Settings → Environments → `production`**.
2. Under **Deployment branches and tags**, select **Selected branches and tags** → **Add deployment branch or tag rule** → enter **`main`**.
3. This ensures production DB credentials can **never** be read by workflows running on feature or `claude/*` branches.

### Updated Day-to-Day Workflow

1. Work (or let an agent work) on a branch such as `claude/...` or `keeper-audit`.
2. Push the branch and open a Pull Request into `main` on GitHub (`gh pr create` or GitHub UI).
3. Wait for the **`check`** status check to pass on the PR.
4. Click **Merge pull request** on GitHub — `main` updates, `migrate` runs on `production`, and Vercel deploys automatically.
