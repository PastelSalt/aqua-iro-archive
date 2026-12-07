# Keeper Brand Harmony Plan — Aqua Iro Visual Craft Meets Dashboard Discipline

|                       |                                                                                                                                                                                                                                                                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Status**            | **Proposal 2026-12-02 — awaiting review (do not code yet)**                                                                                                                                                                                                                                                                     |
| **Goal**              | Bridge the gap between the sterile neutral redesign ("too plain, like staring at a document") and the public site's rich visual craft by weaving Aqua Iro Archive's signature harbour aesthetic into `/keeper` — **without compromising** Inverted Pyramid hierarchy, F-pattern scannability, or 5-second dashboard legibility. |
| **Audited Reference** | Public desktop screenshots (`tests/e2e/__screenshots__/visual-laptop/home-first.png`, `home-band.png`, `messages-first.png`, `streaming-first.png`, `discography-first.png`) and public design tokens (`src/styles/tokens.css`).                                                                                                |
| **Backend impact**    | **None.** Pure CSS (`src/styles/keeper.css`) plus lightweight presentation tweaks in `Keeper.astro`, `PageHead.astro`, `ui.ts`, and page props.                                                                                                                                                                                 |

---

## §0 Visual Audit of the Public Site (What Gives Aqua Iro Its Identity)

Inspecting the actual rendered public pages reveals five specific visual traits that make Aqua Iro Archive feel unmistakably crafted and cohesive — **even without** stickers or playful animations:

1. **Deep Harbour Navy Bands (`home-band.png`):**
   - The public site anchors major moments on a rich `#2c3468` → `#3b4583` deep indigo surface overlaid with a subtle, low-opacity seigaiha wave pattern and crowned by the luminous pink → lavender → cyan `--crest` gradient edge.
2. **Warm Pearl Paper & Lavender-Tinted Neutrals (`src/styles/tokens.css`):**
   - The public palette never uses cold gray (`#f7f8fa` / `#e5e7eb`). Its surfaces use warm pearl white (`--paper: #fffbfe`), soft lavender-tinted hairlines (`#e6d6f0`), soft secondary ink (`--ink-soft: #4a5280`), and navy-tinted ambient shadows (`rgb(59 69 131 / 0.08)`).
3. **Editorial Eyebrow Codes (`home-first.png`, `streaming-first.png`, `discography-first.png`, `messages-first.png`):**
   - Every chapter opens with a crisp tracked-out uppercase eyebrow in `--pink-ink` (`NO.00 — HOME`, `NO.03 — DISCO`, `NO.04 — STREAM`, `NO.07 — MESSAGES`) right above an authoritative navy `<h1>`. It gives the whole site a calm archival-catalog character.
4. **Public Data-Viz Palette (`streaming-first.png` — _Streams per Year_):**
   - The Streaming page already includes a refined mini bar chart inside a crisp white card: sky-blue (`--aqua-blue: #8ec9ee`) bars across regular years, with the **peak year highlighted in Aqua pink (`--aqua-pink: #f2a7cf`)**. It proves Aqua's signature colors work cleanly in real charts when kept disciplined.
5. **Duotone Chapter Tints & Solid Navy Active Pill (Floating Dock):**
   - Each section of the archive carries a delicate pastel tint (`#ffeff7`, `#eaf6fe`, `#f2ecfc`, `#e8faf6`), while active navigation controls snap to a crisp, high-contrast `--navy` (`#3b4583`) pill with white text.

---

## §1 The Guiding Principle: "Deep Harbour Rail, Luminous Pearl Workspace"

Apply an **80/20 visual balance**:

- **Expressive brand craft in the frame & accents:** Deep Harbour Navy left rail, subtle corner atmospheric glow on the canvas, warm `#fffbfe` cards with lavender hairlines, editorial `KPR.00` eyebrows, and Aqua's sky-blue / pink / indigo data palette.
- **Strict instrument discipline inside the data:** Keep the Inverted Pyramid layout, connected `.k-metrics` strips, tabular UI typography, single-row inline `.k-bars`, line/grouped SVG charts, and reserved semantic status badges (`green` / `amber` / `red` **only** for real status/deltas).

### What Stays Explicitly OUT (Protecting Dashboard Usability)

- **No dot wallpaper over data cards** (`.keeper::after` stays removed from the main workspace so charts and tables stay razor-sharp).
- **No tilted masking-tape `.k-ticket` headers or dashed borders** on operational cards.
- **No `Fredoka` bubble display font** on dense numbers, tables, or moderation rows (keep crisp native UI sans + tabular monospace accents).
- **No competing rainbow card borders** — brand color accents guide hierarchy rather than splitting attention.

---

## §2 Color & Surface Harmony (Replacing Sterile Gray)

Map the current cold-gray `.keeper` tokens (`src/styles/keeper.css`) onto Aqua Iro's warm harbour palette while preserving AA contrast:

| Role                              | Current (Too Plain)               | Proposed (Aqua Brand Harmony)                                                                                                          | Visual Effect                                                                              |
| --------------------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **Workspace Canvas (`--k-bg`)**   | Flat `#f7f8fa`                    | `#f8f6fc` with a subtle `5%` radial atmospheric wash (`#ffe3f2` top-right + `#d9f6f3` bottom-left, fixed behind workspace)             | Instantly warm & unmistakably Aqua Iro without touching card readability                   |
| **Card Surface (`--k-surface`)**  | `#ffffff`                         | `#fffbfe` (`--paper`)                                                                                                                  | Matches the public archive's warm pearl cards                                              |
| **Hairlines (`--k-border`)**      | `#e5e7eb`                         | `#e7dff1` (soft lavender hairline)                                                                                                     | Warm, editorial separation instead of generic SaaS gray                                    |
| **Ambient Lift (`--k-shadow`)**   | `rgb(15 23 42 / 0.04)`            | `0 2px 10px rgb(59 69 131 / 0.05), 0 1px 2px rgb(59 69 131 / 0.04)`                                                                    | Gentle navy-tinted depth                                                                   |
| **Left Rail (`aside.k-rail`)**    | White `#ffffff`                   | **Deep Harbour Navy** (`linear-gradient(180deg, #2c3468 0%, #3b4583 100%)`) with faint `5%` seigaiha arcs + `3px` `--crest` top border | Echoes the public site's deep-sea band (`home-band.png`) and creates strong visual framing |
| **Rail Nav Links**                | Dark gray on white                | Soft ice-blue `#dfe3f7` (`--on-deep`) text; frosted `#ffffff18` hover; crisp `#fffbfe` / `--aqua-pink` active pill                     | High contrast, calm luxury feel                                                            |
| **Top Utility Bar (`.k-top`)**    | Flat `rgb(255 255 255 / 0.9)`     | Frosted pearl glass `rgb(255 251 254 / 0.86)` + `backdrop-filter: blur(10px)` + `#e7dff1` hairline                                     | Feels like a modern web app rather than a static document                                  |
| **Primary Accent (`--k-accent`)** | `#3b4583`                         | `#3b4583` (`--navy`) paired with `--aqua-pink-deep` (`#c47fb6`) & `--pink-ink` (`#9a4f8c`) for secondary editorial accents             | Harmonizes headings, active tabs, and buttons with the site                                |
| **Semantic Status**               | `#15803d` / `#b45309` / `#b91c1c` | Unchanged (kept strict on `#f0fdf4` / `#fffbeb` / `#fef2f2` so alerts never blur with pink brand accents)                              | Zero ambiguity on errors, held notes, or bounce-rate deltas                                |

---

## §3 Typography & Editorial Hierarchy

Keep the crisp native UI sans (`--k-font`) and tabular numerals for every KPI, timestamp, and row body, while adding **two editorial touches** from the public pages:

1. **Archival Eyebrow Codes (`PageHead.astro`):**
   - Right above each page's `<h1>`, display a small uppercase code in `--pink-ink` (`#9a4f8c`), `11px`, `600` weight, `0.14em` letter-spacing — mirroring `NO.00 — HOME` / `NO.04 — STREAM`:
     - `KPR.00 — DASHBOARD`
     - `KPR.01 — QUEUE`
     - `KPR.02 — NOTES`
     - `KPR.03 — WORD LIST`
     - `KPR.04 — VISITORS`
     - `KPR.05 — ARCHIVE INSIGHTS`
     - `KPR.06 — AUDIT LOG`
     - `KPR.07 — ERRORS`
     - `KPR.08 — SETTINGS`
     - `KPR.09 — ACCOUNT`
2. **Navy Display Ink on Key Anchors:**
   - Use `--navy` (`#3b4583`) for `<h1>` titles and primary KPI numerals (`.k-kpi__value`), and `--ink-soft` (`#4a5280`) for secondary copy, softening harsh `#111827` black into Aqua's deep harbour ink while maintaining `> 8:1` contrast on `#fffbfe`.

---

## §4 Data Visualizations Infused with Aqua Iro DNA

Bring the visual character of `streaming-first.png` (_Streams per Year_) into Keeper's charts while keeping every chart functionally superior:

1. **`lineChart` (Visitors Traffic Trend):**
   - Primary line (`Page views` / `Visits`): `#3b4583` (`2.25px` stroke) over a soft **Aqua-cyan-to-transparent vertical linear gradient** (`rgba(127, 217, 242, 0.22)` → `rgba(205, 184, 234, 0.04)` → `0`), giving the chart a subtle luminous water sheen beneath the curve.
   - Secondary line (`Visitors`): `--aqua-pink-deep` (`#c47fb6`, `1.8px` dashed or solid crisp stroke) — mirrors Aqua's pink + blue palette naturally!
2. **`barChart` (`Notes and reports`):**
   - Regular daily `Notes` bars: `--aqua-blue` (`#8ec9ee`, matching `streaming-first.png`).
   - **Peak day highlight:** Automatically tag the highest-note day with `.k-chart__bar--peak` (`--aqua-pink: #f2a7cf` or `#e68cc0`), directly quoting _Streams per Year_'s iconic pink peak bar!
   - Grouped `Reports` bars beside it: crisp amber (`#d97706`) so moderation spikes stand out immediately.
3. **Plausible Inline `barList` (Domain-Tinted Fills):**
   - Use soft pastel fills borrowed directly from `tokens.css`'s `--note-*` note-paper colors (keeping dark navy text `> 7:1` legible on top):
     - **Traffic (`Top pages`, `Referrers`):** Aqua sky `--note-sky` (`#e7f4fd`)
     - **Audience (`Countries`, `Devices`, `Browsers`, `OS`, `Languages`):** Soft lavender `--note-lav` (`#efe9fb`)
     - **Engagement / Archive Insights:** Soft pink `--note-pink` (`#fcebf4`) and mint `--note-mint` (`#e4f8f3`)
4. **7 × 24 Heatmap (`heatGrid`):**
   - Upgrade from a flat gray-indigo ramp to a **Harbour Water Ramp**: `#f3effa` (0 visits) → `#bde7f9` (low, Aqua cyan-blue) → `#8ec9ee` (mid) → `#3b4583` (peak, Deep Navy), with a matching 5-swatch `Less → More` legend.

---

## §5 Component Craft & Micro-Details

1. **Connected `.k-metrics` Strip:**
   - Top of the Dashboard **Traffic snapshot** and Visitors **Fixed snapshot** gets a refined `2px` `--crest` gradient top border (`pink → lavender → cyan`) as a quiet visual signature, while internal `1px` dividers stay warm lavender (`#e7dff1`).
2. **Segmented Controls (`.k-seg`):**
   - Active tab switches from plain white shadow to **solid `--navy` (`#3b4583`) pill with white text**, directly echoing the active icon pill in the public floating dock (`home-first.png`, `messages-first.png`).
3. **Archive Summary List (Dashboard Right Column):**
   - Give each of the 6 archive rows (`Streams`, `Clips`, `Songs`, `Art`, `Events`, `Talk scenes`) a soft pastel icon badge (`26px` rounded square) matching its chapter color in `tokens.css` (`--tint-stream`, `--tint-clips`, `--tint-disco`, `--tint-arts`, `--tint-events`, `--tint-home`) so the right-hand summary immediately connects visually to the public site's chapters!
4. **Sign-In / 2FA (`AuthCard.astro`):**
   - Clean `#fffbfe` pearl card over the subtle Aqua radial corner wash (`--wash` toned down to 45% opacity), topped by a `4px` `--crest` bar and the official `Minato Aqua Ch.` logo — warm, bespoke, and completely free of cartoon clutter.

---

## §6 File Impact & Zero-Backend Guarantee

| File                                   | Proposed Changes                                                                                                                                                                                                                                                                                        |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/styles/keeper.css`                | Swap cold gray tokens for warm pearl `#fffbfe` / lavender `#e7dff1`, add subtle workspace corner wash, Deep Harbour Navy left rail with faint seigaiha pattern, `--crest` accents, navy active segmented pills, Aqua chart/heatmap/inline-bar tints, and chapter icon badges on Dashboard Archive list. |
| `src/layouts/Keeper.astro`             | Keep exact `.k-shell` structure; adjust rail header badge & subtle footer contrast styling on dark navy rail.                                                                                                                                                                                           |
| `src/components/keeper/PageHead.astro` | Add optional `code?: string` prop rendering `<p class="k-eyebrow">{code}</p>` above `<h1>`.                                                                                                                                                                                                             |
| `src/pages/keeper/*.astro`             | Pass `code="KPR.00 — DASHBOARD"` … `code="KPR.09 — ACCOUNT"` to `<PageHead>`; add chapter-tint data attributes/classes on Dashboard's 6 Archive summary icons.                                                                                                                                          |
| `src/scripts/keeper/ui.ts`             | Add SVG `<defs><linearGradient>` area fill inside `lineChart`, and add `.k-chart__bar--peak` class to the maximum-value day in `barChart`.                                                                                                                                                              |

**Untouched:** `src/server/*`, `src/pages/api/*`, `src/actions/*`, database schemas, and public site stylesheets.

---

## §7 Contrast & Open Choices Before Coding

- **AA Contrast Guardrails:**
  - Deep Harbour Rail (`#2c3468` / `#3b4583`): `#ffffff` and `#dfe3f7` text (`> 7:1` contrast); active nav pill uses `#fffbfe` background with `#2c3468` text (`> 10:1` contrast) or frosted `#ffffff22` with crisp `#ffffff` text (`> 8:1`).
  - Workspace (`#fffbfe`): `--navy` (`#3b4583`) and `--ink-soft` (`#4a5280`) already verified at `8.66` and `7.29` contrast in `scripts/contrast-check.ts`.
  - Eyebrows (`--pink-ink: #9a4f8c` on `#fffbfe`): already verified at `5.29` contrast in `scripts/contrast-check.ts`.

### 2 Quick Choices for You Before I Implement

1. **Left rail tone:**
   - **Option A (Recommended):** **Deep Harbour Navy** (`#2c3468 → #3b4583` with faint 5% seigaiha waves + `--crest` top border, like the public site's deep band in `home-band.png`) — gives strong Aqua Iro identity while keeping the entire data workspace crisp and light.
   - **Option B:** **Light Pearl Rail** (`#fffbfe` with lavender border and `--crest` top edge) — lighter overall, less dramatic contrast between nav and content.
2. **Editorial eyebrows (`KPR.00 — DASHBOARD`):**
   - Keep them above `PageHead` headings (matching `NO.00 — HOME`), or omit them?
