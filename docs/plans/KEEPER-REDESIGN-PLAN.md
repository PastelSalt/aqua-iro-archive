# Keeper UI/UX Redesign Plan — Clean Instrument Workspace

|                    |                                                                                                                                                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Status**         | **Proposal 2026-12-02 — awaiting approval**                                                                                                                                                                        |
| **Goal**           | Replace the current pastel/scrapbook `/keeper` visual language with a crisp, quiet, high-signal admin workspace built for rapid scanning and moderation, with **zero backend, API, or database changes**.          |
| **Aesthetic**      | Linear / Plausible / Vercel Dashboard clarity: neutral surfaces, `1px` hairline borders, tabular typography, one restrained indigo accent (`#3b4583`), and strict semantic colors reserved solely for real status. |
| **Backend impact** | **None.** All data continues to flow from `GET /api/admin/stats`, `GET /api/admin/insights`, `GET /api/admin/live`, Astro Actions (`src/actions/keeper.ts`), and existing SSR loaders.                             |

---

## §0 What We Are Abandoning (and Why)

The current `/keeper` styles (`src/styles/keeper.css`, adapted from `KEEPER-UPDATE-PLAN.md`) inherit scrapbook motifs from the public archive site that hurt readability and visual hierarchy in a daily operations tool:

1. **Pastel wash + seigaiha dot wallpaper (`body::before` + `.keeper::after`):** Competes with charts, badges, and row states. Replaced with a calm flat neutral canvas (`#f7f8fa`).
2. **Tilted masking-tape `.k-ticket` headings, dashed borders (`.k-card--welcome`), and rounded `Fredoka` display numerals:** Looks playful on public archive chapters, but adds visual noise and slows scanning of numbers, dates, and moderation rows.
3. **Multi-color competing card themes:** Pink KPIs, navy KPIs, teal archive tiles, lavender borders, and heavy drop shadows (`--sh-1` / `--sh-2`) all fight for attention at the same priority level.
4. **Floating sidebar box + redundant top welcome card:** The floating card sidebar wastes horizontal space on laptops and repeats account chrome in both the top bar and page body, while the Welcome box consumes ~160 px above the fold on every visit.
5. **Stacked floating row cards (`Queue`, `Notes`, `Audit`, `Errors`) and two-line bar tracks (`barList`):** Separate shadowed boxes for every row and separate horizontal tracks underneath every bar label double the vertical height of lists.

---

## §0.5 Research Foundation: Standard Dashboard UX Principles

Industry research (Nielsen Norman Group's complex-application guidelines, Tableau eye-tracking studies, and modern analytics UX standards) treats dashboards as **decision engines**, not decorative "bento grids." Every layout choice in this redesign maps directly to six established standards:

1. **Separate Operational vs. Analytical Dashboards (NN/g):**
   - **Operational (`/keeper` Dashboard):** Optimized for high-frequency 5-second checks — urgent alerts (`reported`, `held`, `24h errors`) and current pulse must jump out immediately without scrolling past deep analytics.
   - **Analytical (`/keeper/visitors`, `/keeper/insights`):** Optimized for trend inspection, date-range comparisons, filtering, and multi-row breakdowns.
2. **F-Pattern Scanning + Inverted Pyramid + 5-Second Rule:**
   - Eye-tracking confirms operators sweep **top-left → top-right**, drop down for a shorter second sweep, then track down the **left rail**. The top-left slot carries the highest cognitive weight.
   - Information follows the **Inverted Pyramid** (macro → trend → micro):
     ```text
     +-----------------------------------------------------------------------+
     | Left Rail  | Slim Top Bar: Page Title                  [Live] [Status]| -> F-Sweep 1
     | (Nav stem) +----------------------------------------------------------+
     |            | Tier 1 (Head): Alerts + 3–4 Top KPIs ("Are we good?")    | -> 5-second check
     |            +-----------------------------+----------------------------+
     |            | Tier 2 (Body): Time-Series  | Secondary / Comparison     | -> Trends & why
     |            +-----------------------------+----------------------------+
     |            | Tier 3 (Tail): Breakdowns / Actionable Queues & Tables   | -> Drill-down
     +-----------------------------------------------------------------------+
     ```
3. **3-Layer KPI Context (No Isolated Numbers) & 3–4 Card Row Cap:**
   - A headline metric without context is noise. Each KPI pairs: **(1) Core tabular value**, **(2) Temporal comparison / baseline** (`▲ 12% vs prev`, or `visitors · page views`), and **(3) Semantic directional indicator** (green/red only when meaningful, inverted for Bounce rate).
   - Human working memory reliably scans **3–4 metrics in a row**; anything past 4–5 in one horizontal line gets glossed over. Hence 6 period KPIs are structured as a clean **2 × 3 connected grid**, never 6 across.
4. **3-Level Progressive Disclosure (Antidote to Clutter):**
   - **Level 1 (Default):** Summary pulse, active alerts, non-empty cards, and top 6 rows.
   - **Level 2 (In-place interaction):** Hover/keyboard chart crosshairs, collapsible `"How metrics are counted"` `<details>`, `"Show empty cards"` toggle, and `"Show all N"` expansion.
   - **Level 3 (Deep dive):** Dedicated pages (`/keeper/visitors`, `/keeper/insights`, `/keeper/notes`, `/keeper/audit`) with full filtering and CSV export.
5. **Chart-Type & Visual Encoding Discipline:**
   - **Continuous time-series trends (`Visitors` traffic):** Use a clean **SVG line/area chart** (`lineChart`, max 2 series, direct tooltips, minimal horizontal hairlines) — line slopes communicate momentum faster than chunky bars.
   - **Discrete daily event counts (`Notes & reports`):** Use a **grouped bar chart** (`barChart`, side-by-side thin bars scaled to `Math.max(a, b)`) so small report bars are never hidden inside or overflowing tall note bars.
   - **Categorical breakdowns:** Use **length-encoded horizontal inline bars** (`barList`) — human perception compares lengths accurately; never use pie or donut charts.
   - **Exceptions / States:** Use compact **status badges** (`Held`, `Under review`, `24h errors`) for instant (~13 ms) pre-attentive recognition.
6. **Gestalt Grouping & Strict Grid Alignment:**
   - Avoid the "bento-grid trap" of dozens of unaligned decorative cards. Use a rigid **12-column responsive grid** (`16px–20px` gutters), Gestalt common-region containers (`.k-metrics`, `.k-list`), and reserve color strictly for semantic signal + one primary indigo accent (`#3b4583`).

---

## §1 New Visual System (Self-Contained Keeper Tokens)

All Keeper tokens live inside `.keeper` in `src/styles/keeper.css` so public site tokens (`src/styles/tokens.css`) are never altered.

### 1.1 Surfaces & Borders

| Token               | Value                            | Role                                                     |
| ------------------- | -------------------------------- | -------------------------------------------------------- |
| `--k-bg`            | `#f7f8fa`                        | Page canvas (cool neutral gray)                          |
| `--k-surface`       | `#ffffff`                        | Cards, panels, sidebar, connected metric strips          |
| `--k-subtle`        | `#f8fafc`                        | Table headers, inset code blocks, hover fill             |
| `--k-hover`         | `#f1f4f9`                        | Interactive row / nav item hover                         |
| `--k-border`        | `#e5e7eb`                        | Crisp `1px` hairline borders & row dividers              |
| `--k-border-strong` | `#d1d5db`                        | Form inputs, active outlines, button borders             |
| `--k-shadow`        | `0 1px 2px rgb(15 23 42 / 0.04)` | Barely-there surface lift (replaces `--sh-1` / `--sh-2`) |

### 1.2 Typography

- **UI Font (`--k-font`):** `system-ui, -apple-system, 'Segoe UI', Roboto, 'Noto Sans JP', sans-serif` (fast, razor-sharp at 12–14 px, zero display-font wobble).
- **Monospace (`--k-mono`):** `ui-monospace, 'Cascadia Mono', Consolas, monospace` for crew numbers (`#128`), route paths (`/streaming`), regex/terms, and stack traces.
- **Scale:**
  - Page title (`h1`): `20px` / `600`, tight tracking (`-0.015em`).
  - Section / group label: `12px` / `600`, uppercase, `0.06em` tracking, `--k-muted`.
  - Card title (`h2`): `14px` / `600`.
  - KPI value: `26px` / `600`, `font-variant-numeric: tabular-nums`, `-0.02em` tracking.
  - Body / row text: `13.5px–14px` / `1.5`.
  - Meta / captions: `12px` / `1.4`.

### 1.3 Color & Semantics (Strict Discipline)

- **Ink:** Primary `#111827`, Secondary `#4b5563`, Muted `#6b7280`.
- **Single brand accent:** Deep Harbour Indigo `#3b4583` (`--k-accent`) for primary CTAs, active nav indicator, primary chart bars, and active tab highlights, paired with `#eef0f8` (`--k-accent-soft`) for subtle active fills.
- **Semantic status colors (used _only_ for real state):**
  - **OK / Published / Delta good:** `#15803d` text on `#f0fdf4` (`#bbf7d0` border)
  - **Warning / Held / Reported:** `#b45309` text on `#fffbeb` (`#fde68a` border)
  - **Danger / Removed / Error / Delta bad:** `#b91c1c` text on `#fef2f2` (`#fecaca` border)
- **Dark-mode ready:** Because all colors sit behind `.keeper` custom properties, a `[data-theme='dark']` override can be added cleanly later without changing HTML or JS.

---

## §2 Shell & Navigation Redesign (`src/layouts/Keeper.astro`)

### 2.1 Full-Height Left Rail (`240px`)

Replace the floating rounded sidebar box with an anchored full-height left rail (`position: sticky; top: 0; height: 100dvh; border-right: 1px solid var(--k-border)`):

- **Rail header:** Minimal lockup (`Anchor icon` + `Keeper` + quiet `Aqua Iro` subtitle) with an optional `3px` Aqua Iro gradient hairline at the very top edge (`--iro`) as the only subtle nod to the public brand.
- **Navigation groups (`Overview`, `Board`, `Analytics`, `Records`, `System`):**
  - Flat `34px`-tall links with `8px` radius, `16px` crisp icons, and right-aligned tabular count pills (`Queue`, `Errors`).
  - Active state: soft indigo tint (`--k-accent-soft`) + bold `--k-accent` text + `3px` left indicator bar (no heavy dark block).
- **Rail footer:** User email/avatar + `2FA` badge + `View site ↗` + `Sign out` tucked cleanly at the bottom of the sidebar, freeing the top bar from chrome clutter.

### 2.2 Slim Top Utility Bar (`52px`)

- **Left:** Mobile `Menu` button (`<= 960px`) + crisp **page title** (`Dashboard`, `Visitors`, `Queue`, etc.).
- **Right:** Quiet live indicator (`● 3 online` when active, hidden when unavailable) + optional page-level status pill (e.g., `Posting open` on Board pages).

### 2.3 Clean `PageHead` (`src/components/keeper/PageHead.astro`)

- Drop the tilted tape `.k-ticket` style.
- Render a clean `<h1>` + concise 1-line description on the left and action controls (tabs, range segmented control, CSV export) aligned right on the baseline.

---

## §3 Component Redesign (`src/scripts/keeper/ui.ts` & `src/styles/keeper.css`)

### 3.1 Connected Metric Strip (`.k-metrics`)

Instead of floating 3–6 separate boxed cards with shadows, group related KPIs inside **one bordered `.k-metrics` container** divided by `1px` vertical/horizontal hairlines (like Vercel/Plausible):

- **Each cell:** Small muted label (with optional inline pill like `same as today`), large tabular figure (`26px`), inline delta badge (`▲ 12%` / `▼ 4%`, with `invert: true` for Bounce rate), and 1-line secondary note.
- Eliminates ~70% of box/border visual noise while staying responsive (`3` columns on desktop, `2` on tablet, `1–2` on mobile).

### 3.2 SVG Charts: Line/Area (`lineChart`) & Grouped Bars (`barChart`)

Match chart geometry to the data type (§0.5.5) with zero external libraries:

- **Continuous traffic trends (`lineChart` in `ui.ts`):** Used for `Page views & visitors` and `Visits` over time (`visitors.ts`). Clean `2px` crisp lines (`#3b4583` indigo for primary series, `#94a3b8` or `#7c3aed`/soft slate for secondary) with a subtle `8%` gradient fill, hollow focus dots, vertical hairline crosshair on hover/`←`/`→`, and a dark `#111827` floating tooltip.
- **Discrete daily board counts (`barChart` in `ui.ts`):** Used for `Notes & reports` (`boardChart`).
  - **Accurate Y-axis:** Scale on `Math.max(1, ...points.map(p => single ? p.a : Math.max(p.a, p.b)))` so `Reports` never overflow above the SVG.
  - **Side-by-side grouped thin bars:** Render `Notes` and `Reports` side-by-side (`rx: 2`) instead of nested inside each other so small report counts stay legible next to tall note bars.
- **Minimal gridlines:** Faint `1px` horizontal dashed hairlines (`3` ticks: `0`, `50%`, `max`), no heavy axes or decorative chrome.

### 3.3 Plausible-Style Inline Ranked Bars (`barList`)

Replace the two-row (`rank / label / value` + separate track underneath) bar list with an **inline background-fill table**:

- Each row is a single compact `34px` strip with a soft tinted fill (`--k-accent-soft`, or neutral slate) stretching behind the row width proportional to `value / max`.
- **Left:** Rank number (subtle muted) + primary label + optional muted `/path` or year hint.
- **Right:** Tabular count + muted `%` share (e.g., `142 · 38%`).
- **Footer:** If `expandable` and `rows.length > limit`, clean `"Show all N →"` button.

### 3.4 Full-Width Monday-First Heatmap (`heatGrid`)

- Always spans full width (`grid-column: 1 / -1`).
- Rows ordered Monday → Sunday (`DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]`).
- Hour markers `12a · 6a · 12p · 6p`.
- Single indigo intensity ramp (`#f1f5f9` → `#3b4583`) with rounded `3px` cells and a `Less [][][][][] More` legend beside the `"Busiest: Tue 21:00"` note.

### 3.5 Unified List Containers (`.k-list`)

For **Queue**, **Notes**, **Audit log**, and **Errors**, replace individual shadowed `.k-row` boxes with **one `.k-list` card** containing `1px`-divided rows:

- Subtle left status stripe (`3px`) only for `held` / `under_review` (amber) or `removed` / `error` (red).
- Monospace crew chip `#128`, clean metadata line, readable body text (`65ch` max line length), and compact right-aligned action buttons.

---

## §4 Page-by-Page UX Blueprint

### 4.1 Dashboard (`/keeper` — `src/pages/keeper/index.astro`, Operational Mode)

Structured top-to-bottom along the **Inverted Pyramid** for a **5-second operational check**:

1. **Tier 1 (Top — Action & Snapshot):**
   - **Attention Strip (conditional):** Only shown when `reported + held + errors24 > 0` as a sleek compact alert bar (`8 reported · 3 held · 2 errors (24h)` with direct links). When all 0, show a single quiet `"All calm"` status pill in the page header — no giant green box.
   - **Connected 3-cell Traffic Snapshot:** `Today` (far-left anchor) · `This week` · `This month` (`Visits` primary + `visitors · page views` context).
2. **Tier 2 (Middle — Momentum & Trends):**
   - **Primary Traffic Trend (`lineChart`):** `Page views & visitors` / `Visits` toggle + `Daily / Weekly / Monthly` toggle + `"Full Visitors report →"` link.
3. **Tier 3 (Bottom — Operations & Summary, 2-column 12-grid split):**
   - **Left (8 cols) — Board Activity:** Compact 4-stat summary (`Visible`, `Under review`, `Held`, `Removed 30d`) + 30-day grouped `Notes & reports` bar chart + posting/hold status strip.
   - **Right (4 cols) — Archive Summary:** Clean 6-row key/value list (`Streams`, `Clips`, `Songs`, `Art`, `Events`, `Talk scenes` + latest dates) instead of 6 giant tiles.
4. **Quiet Privacy Footer:** Single-line muted caption at the bottom.

### 4.2 Visitors (`/keeper/visitors` — `src/pages/keeper/visitors.astro` & `visitors.ts`, Analytical Mode)

Structured along the **Inverted Pyramid** with one sticky **Period** control bar:

1. **Tier 1 (Head — Fixed Baseline + Period KPIs):**
   - **Fixed Snapshot strip** (`Today`, `This week`, `This month`) — clearly separated from period controls.
   - **Sticky Period Bar** (`Today / 7d / 30d / 90d / 1y` + `Include preview & dev` toggle).
   - **Connected 2 × 3 KPI grid** (`Visits`, `Visitors`, `Page views` on row 1; `Average visit`, `Bounce rate` with inverted delta, `Pages per visit` on row 2 — capped at 3 per row for F-pattern scannability) + Level-2 collapsible `"How metrics are counted"` `<details>`.
2. **Tier 2 (Body — Continuous Trend):**
   - **Main Trend Chart (`lineChart`):** `Views & visitors` / `Visits` + `Daily / Weekly / Monthly`, explicit window subtitle.
3. **Tier 3 (Tail — Categorical Breakdowns in 2-column grid):**
   - **Traffic:** `Top pages` (page title + `/path` pill) | `Referrers`
   - **Audience:** `Countries` (dynamic top-country note) | `Devices` | `Browsers` | `Languages` | `Operating systems`
   - **Full width:** `Busiest hours and days` (`Mon–Sun × 24h`)

### 4.3 Archive Insights (`/keeper/insights` — `src/pages/keeper/insights.astro`)

- Header with Period selector (`Today / 7d / 30d / 90d / 1y`).
- Connected 4-metric **Highlights strip** (`Talk conversations`, `Videos played`, `Stream searches`, `Help & LOG`).
- Clean underline/pill group tabs (`All`, `Listening`, `The archive`, `Talk with Aqua`, `Site features`, `Board`, `Health`) with active counts + `Show empty cards` toggle (default off).
- 2-column grid of Plausible-style bar cards (top 6 rows, `Show all N` inline toggle).

### 4.4 Moderation & Admin Pages

- **Queue (`/keeper/queue`):** `Reported (N)` / `Held (N)` underline tabs, sticky bulk action bar when items exist, unified `.k-list` rows with clear keyboard focus highlight (`J/K/A/R/X`), and a subtle compact shortcut bar.
- **Notes (`/keeper/notes`):** Clean inline filter toolbar (`All / Visible / Held / Under review / Removed` + search input + date range), unified `.k-list` rows, `Restore` / `Remove` / `Purge…` actions unchanged.
- **Audit (`/keeper/audit`) & Errors (`/keeper/errors`):** Unified `.k-list` rows, tabular timestamps, collapsible stack traces in clean `<pre>` blocks, `Errors` sidebar link matching `?since=24h` when 24h errors > 0.
- **Word list (`/keeper/words`), Settings (`/keeper/settings`), Account (`/keeper/account`):** Clean hairline-bordered 2-column forms and tables with crisp toggles and instant-save toast feedback.
- **Auth (`/keeper/login`, `/keeper/two-factor/*` via `AuthCard.astro`):** Centered clean white card (`1px` border, subtle shadow) on `#f7f8fa`, keeping the channel logo and clean form layout while removing the decorative corner flower/anchor stickers and tape title.

---

## §5 File Impact & Zero-Backend Guarantee

| File                                                                                                            | Scope of Change                                                                                                                                                                                                                       |
| --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/styles/keeper.css`                                                                                         | Replace scrapbook/pastel CSS with clean neutral token system, rail layout, `.k-metrics`, inline `.k-bars`, `.k-list`, and responsive rules.                                                                                           |
| `src/layouts/Keeper.astro`                                                                                      | Full-height left rail with footer user/actions, slim `52px` top bar, `Analytics` group rename, `?since=24h` error link.                                                                                                               |
| `src/components/keeper/PageHead.astro`                                                                          | Clean `<h1>` + hint + right-aligned actions (remove `.k-ticket` tape).                                                                                                                                                                |
| `src/components/keeper/AuthCard.astro`                                                                          | Clean minimal sign-in card (remove decorative corner stickers & tape).                                                                                                                                                                |
| `src/scripts/keeper/ui.ts`                                                                                      | Update `kpi` (`invert`, `badge`), `barList` (inline Plausible bars, `%`, `expandable`), add `lineChart` (SVG time-series with hover crosshair), update `barChart` (grouped bars, `Math.max(a,b)`), and `heatGrid` (Mon–Sun + legend). |
| `src/scripts/keeper/visitors.ts`                                                                                | Two-tier Visitors layout, connected `.k-metrics`, `Views & visitors`/`Visits` switch, `Top pages` title + `/path`, dynamic top country, dashboard summary mode.                                                                       |
| `src/pages/keeper/index.astro`                                                                                  | New Dashboard layout: conditional attention strip → Traffic snapshot → 2-column Board + compact Archive summary.                                                                                                                      |
| `src/pages/keeper/visitors.astro`                                                                               | Clean `pageTitles` map & updated `PageHead` hint.                                                                                                                                                                                     |
| `src/pages/keeper/insights.astro`                                                                               | Group tabs, `Show empty cards` toggle, top-6 expandable cards.                                                                                                                                                                        |
| `src/pages/keeper/queue.astro`                                                                                  | `Reported (N)` / `Held (N)` tab counts + unified `.k-list` styling.                                                                                                                                                                   |
| `src/pages/keeper/notes.astro`, `audit.astro`, `errors.astro`, `words.astro`, `settings.astro`, `account.astro` | Light markup alignment to `.k-list` / clean section headers where needed.                                                                                                                                                             |

**Untouched (strictly zero changes):** `src/server/*`, `src/pages/api/*`, `src/actions/*`, database schemas/migrations, and public archive styles (`src/styles/tokens.css`, `base.css`, etc.).

---

## §6 Phased Rollout Plan

1. **Phase A — Shell & Token Foundation:** Rewrite `src/styles/keeper.css` token system + shell layout; update `Keeper.astro`, `PageHead.astro`, and `AuthCard.astro`.
2. **Phase B — Analytics Components & Pages:** Update `ui.ts` (connected `.k-metrics`, inline `.k-bars`, SVG `lineChart`, grouped/fixed `barChart`, Monday-first `heatGrid`), `visitors.ts`, `index.astro`, `visitors.astro`, and `insights.astro`.
3. **Phase C — Moderation & Admin Screens:** Align `queue.astro`, `notes.astro`, `audit.astro`, `errors.astro`, `words.astro`, `settings.astro`, and `account.astro` to the unified `.k-list` and flat card system.
4. **Phase D — QA & Verification:**
   - Confirm `git diff --name-only` touches zero backend/API files.
   - Run `npm run lint`, `npm run contrast`, `npx vitest run --fileParallelism=false`, and `npm run build`.
   - Inspect every route (`/keeper`, `/keeper/visitors`, `/keeper/insights`, `/keeper/queue`, `/keeper/notes`, `/keeper/words`, `/keeper/audit`, `/keeper/errors`, `/keeper/settings`, `/keeper/account`, `/keeper/login`) on `npm run keeper:preview` (`http://localhost:4322`) across laptop and phone viewports.

---

## §7 Open Design Decisions for Your Approval

Before implementing, confirm any preferences on these 3 details:

1. **Theme:** Start with **Light mode only** (`#f7f8fa` canvas + `#ffffff` cards), or also include a **Light / Dark toggle** in the sidebar footer? _(Recommended: Light only first, or Light + Dark toggle using `.keeper[data-theme='dark']` tokens.)_
2. **Subtle Aqua Iro accent:** Keep a thin **`3px` Aqua Iro gradient hairline** at the top of the sidebar/viewport as a quiet signature, or keep it **100% neutral + indigo**?
3. **Current uncommitted changes:** Earlier we applied the smaller organization fixes from `KEEPER-AUDIT-AND-REORG-PLAN.md` in your working tree. Should we **build directly on top of them** (since all the data/UX logic fixes in `ui.ts`, `visitors.ts`, `insights.astro`, and `queue.astro` carry straight over into this redesign)?
