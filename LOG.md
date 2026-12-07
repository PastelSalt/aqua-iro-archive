# Development Log — Aqua Iro Archive

Chronological engineering log of audits, plans, changes, and verifications starting **2026-12-02**.

---

## 2026-12-07

### 1. Final Release & Maintenance-Mode Readiness (`v1.0.0` Prep)

- **Admin Passphrase Recovery (`src/server/admin-reset.ts`, `scripts/reset-password.ts`, `tests/integration/admin-reset.test.ts`):** Added `npm run admin:reset-password -- <email>` (prompts without echoing, enforces `14–256` chars, hashes via `better-auth/crypto`, revokes active sessions, logs audit row, optional Discord alert) and documented backup restore drills in `docs/RUNBOOK.md`.
- **Maintenance Dependabot Cadence (`.github/dependabot.yml`):** Switched npm and GitHub Actions checks from weekly to monthly, split `production`/`development` groups, ignored `semver-major` bumps, and capped open PRs at `3`.
- **Invisible Frontend & CDN Wins (Phase 2):**
  - Stopped Home's `2.5 s` hidden-outfit eager preloads (`src/pages/index.astro`).
  - Split compact per-month `/on-this-day/[month].json` endpoints (`src/pages/on-this-day/[month].json.ts`, shared `src/lib/aquatime-index.ts`, immutable CDN cache rule in `vercel.json`) so passive visits avoid downloading the full `131 KB` `/aqua-time.json` archive index.
  - Made `/talk.json` load lazily on pointer hover, focus, reopen, or click (`src/components/talk/DialogueBox.tsx`, updated `tests/e2e/features.spec.ts`).
  - Raised `/api/messages` page cap to `200`, skipped `boardCounts()` on paginated cursor loads, narrowed random `seed` to `1..10`, and removed `BoardApp`'s redundant `/api/messages/count` call.
- **Documentation Consolidation:** Archived `12` superseded historical plans to `docs/plans/archive/`, added `docs/MAINTENANCE.md`, and updated `README.md` (`Project status: Complete — maintenance mode (v1.0.0)`).

## 2026-12-03

### 1. Option 1 Yosegaki Wall Implementation on `/messages`

- Replaced the 2-column infinite-scroll layout on `/messages` (`src/components/board/BoardApp.tsx`, `src/styles/sections.css`) with a full-width Yosegaki Wall:
  - **Controls strip & modal composer:** Removed the permanent left-column composer form and `IntersectionObserver` auto-scroll `sentinel`, adding `.board__controls` with quick find (`#board-find-input`), `NEWEST` / `RANDOM` sort toggles, and a `Pin a note` trigger that opens `<dialog class="board-modal composer-modal">` (lazy-mounting Cloudflare Turnstile only when open).
  - **Responsive CSS Grid cards:** Switched `.notes` from CSS multi-column flow to left-to-right CSS Grid (`5` columns at `>= 1120px`, `4` at `<= 1119px`, `3` at `<= 859px`, `2` at `<= 599px`) with `.note--wall` line clamping (`4` lines on desktop/tablet, `3` lines on `<= 599px`), stretched-link `.note__trigger` cards, and pagination (`limit: 60`, `.board__more` with `Load 60 more` / `Show all`).
  - **Note Reader modal:** Added `<dialog class="board-modal note-reader">` showing full un-clamped note text, `← Prev` / `Next →` buttons and `ArrowLeft` / `ArrowRight` / `Escape` keyboard navigation, inline `ReportPopover`, author Undo action, and `document.body.classList.toggle('has-modal', ...)` so the fixed bottom dock slides out of the way while dialogs are open.
- Verified locally on `http://localhost:4322/messages` (`npm run keeper:preview` PGlite DB, 0 JS console/page errors):
  - Desktop (`1366x800`): `60` initial notes in `5` columns (`3,245.22 px`, `4.057x` viewport); `Show all` loaded `132` `article.note` items (`5,437.66 px`, `6.797x` viewport); Reader modal, Composer modal, and `#120` quick find verified.
  - Mobile (`390x844`): `60` initial notes in `2` columns (`6,445.23 px`, `7.637x` viewport), Note `#140` visible immediately below `.board__head` (plus a final `.board__find { flex: 1 1 100% }` mobile tweak afterwards).
- Post-edit checks: `npm run lint`, `npm run contrast`, `npm run typecheck` (`0` errors, `0` warnings, `0` hints across `188` files), and `npx vitest run --fileParallelism=false` (`7` test files, `76` tests passed).

### 2. Inline Top-of-Board Composer & Direct-View Full Notes on `/messages`

- Replaced the modal composer and click-to-open Note Reader on `/messages` (`src/pages/messages.astro`, `src/components/board/BoardApp.tsx`, `src/styles/sections.css`) with an inline composer and full-message wall:
  - **Inline top-of-board composer (`.board-composer`):** Switched `<BoardApp>` to `client:load` and placed an expandable prompt card directly below `.board__head` with an empty quick-input field that expands on focus/typing (lazy-mounting Turnstile only when expanded, collapsing via `Escape` or `Collapse`), paired with a scroll-triggered `.board-fab` return pill above `.dock`/`.bgm`.
  - **Immediate full-wall loading & direct-view notes:** Replaced paginated `load`/`loadAll` + `.board__more` (`Load 60 more` / `Show all`) with `loadAllNotes()` so all notes stream in immediately, removed `-webkit-line-clamp` truncation and `.note__trigger` / `<dialog class="board-modal note-reader">`, and adjusted masonry `.notes` columns (`4` at `>= 1120px`, `3` at `<= 1119px`, `2` at `<= 859px`, `1` at `<= 559px`).
  - **Footer actions & report dialog:** Kept author `Undo` and `.note__flag` directly in each note's footer, hosting `ReportPopover` inside `<dialog class="board-modal report-modal">`.
- Post-edit checks: `npm run lint`, `npm run contrast`, `npm run typecheck` (`0` errors, `0` warnings, `0` hints across `188` files), and `npx vitest run --fileParallelism=false` (`7` test files, `76` tests passed).
- Verified locally on `http://localhost:4322/messages` (`npm run keeper:preview` PGlite DB, `0` horizontal overflow, `0` console/page errors): all `132` `article.note` items (`129` visible + `3` under-review) loaded immediately in full across `4` desktop columns (`1366x800`, `283–287px`) and `1` mobile column (`390x844`, `316–320px`) with `0` `.note__trigger` / `.note-reader` elements, `.report-modal` Cancel/Escape focus return verified, and `.board-fab` clearing the mobile dock by `28px`.

### 3. Live Mobile (iOS + Chrome) Visual Audit & Improvements

- Audited the live deployed site (`https://aqua-iro-archive.vercel.app`) at `390×844` across all `8` public chapters and authored `docs/plans/MOBILE-IOS-CHROME-PLAN.md` targeting majority mobile visitors on iPhone (iOS Safari + Chrome on iOS WebKit) and mobile Chrome.
- Implemented Phases 1–3 (`src/styles/components.css`, `src/styles/sections.css`, `src/styles/fill.css`, `src/components/board/BoardApp.tsx`, `src/components/chrome/Footer.astro`):
  - **iOS WebKit auto-zoom prevention:** Set `font-size: max(16px, 1rem)` at `@media (max-width: 760px), (pointer: coarse)` on `.board-composer__ta`, `.board__find input`, `.report-pop__why`, `.search input`, `.select select`, and `.hero-outfit select`.
  - **Home (`/`) Talk box & outfit switcher:** Moved `.dialog-box__ctrls` into normal document flow on `<= 600px` (`36px` tall buttons, `25px` clearance below `.dialog-box__name`, `.dialog-box__cursor` kept at bottom-right) and tightened `<= 760px` Home hero spacing (`padding-top: 86px`, `.hero-circle` `min(62vw, 270px)`, single-line `white-space: nowrap` `40px` select) so `.hero-outfit` clears `.dock` at `scrollY = 0`.
  - **Mobile touch targets & WebKit frosted glass:** Bumped audited controls (`.chip`, `.topbar__more`, `#board-find-input`, `.board-composer__collapse`, `.search input`, `.select select`, `.record__label .btn`, `.talk__goto`, `.film__bgm`, `.ribbon-tab`, `.outfit-icon`, `.scroll-btn`) to `44px`, `.seg button` to `38px`, `.note__flag` hit area to `40×40px`, added footer text link touch padding, and added `-webkit-backdrop-filter` parity to `.logo-tab`, `.scrim`, `.bgm`, `.disco-bar`, `.stream-controls`, `.art-nav ul`, and `.lightbox__strip`.
  - **`/messages` FAB & footer polish:** Observed `<section class="board">` alongside `.board-composer` so `.board-fab` hides automatically upon entering `<footer>`, and placed non-breaking `\u00A0↗` inside `Footer.astro` language spans so `Kotoha` / `Hanon` sister-site cards never orphan `↗` on a separate line.
- Verification: `npm run lint`, `npm run contrast`, `npm run typecheck` (`0` errors, `0` warnings, `0` hints across `188` files), and `http://localhost:4322/` Talk hydration/cursor verification (`390×844`, `0` console errors, `0` Vite 504s) passed after the final CSS edit; `npx vitest run --fileParallelism=false` (`7` test files, `76` tests) and full multi-page `390×844` / `375×667` browser checks passed immediately prior to the final 1-line `.dialog-box__cursor` fix.

## 2026-12-02

### 1. Branch Sync (`claude/compassionate-hopper-uzzc03` → `main`)

- Fast-forwarded local `main` from `424f8ed` to `cfd2904` (`origin/main`), merged `origin/claude/compassionate-hopper-uzzc03` (`938f574` — Keeper visitors Overview heading, merged identical Today/Week/Month cards, trimmed empty leading days on long-range charts) via fast-forward, and pushed to `origin/main` (`cfd2904..938f574`).

### 2. Keeper (`/keeper`) Audit, Reorganization & GitHub `main` Protection Plan

- Audited `/keeper` frontend pages and charts, identifying time-scope/metric contradictions, nested bar Y-axis overflow when `reports > notes`, inverted Bounce rate delta colors, Sunday-first vs Monday-first heatmap mismatch, Dashboard duplication, 27-card Insights scroll wall, and Errors badge/default window mismatch.
- Authored `docs/plans/KEEPER-AUDIT-AND-REORG-PLAN.md` covering the zero-backend frontend reorganization (§0–§6) and step-by-step GitHub `main` branch protection ruleset + `production` environment lock (§7).
- Implemented the initial data/UX reorganization on the Keeper frontend and verified locally against the isolated PGlite preview DB (`npm run keeper:preview`, port `4322`, never touching Neon).

### 3. Dashboard UX Research & Instrument-Grade Redesign

- Researched dashboard UX standards (Nielsen Norman Group Operational vs. Analytical split, F-pattern scanning, Inverted Pyramid hierarchy, 5-second rule, 3-layer KPI context, 3-level progressive disclosure, and chart-type encoding) and authored `docs/plans/KEEPER-REDESIGN-PLAN.md`.
- Implemented the Keeper redesign across `Keeper.astro`, `PageHead.astro`, `AuthCard.astro`, `ui.ts`, `visitors.ts`, `index.astro`, `insights.astro`, `queue.astro`, and `keeper.css`:
  - Full-height left rail (`240px`) with footer account controls + slim `52px` sticky top utility bar.
  - Connected `.k-metrics` strips, SVG `lineChart()` for continuous traffic trends, grouped side-by-side `barChart()` (`Math.max(a, b)` Y-axis), Plausible-style single-row inline `barList()` with `%` shares and `Show all` expansion, Monday-first full-width `7 × 24` heatmap, and unified `.k-rows` list containers.

### 4. Public Site Visual Audit & Brand Harmony Integration

- Visually audited rendered public site pages (`home-first.png`, `home-band.png`, `messages-first.png`, `streaming-first.png`, `discography-first.png`) and `src/styles/tokens.css`, then authored `docs/plans/KEEPER-BRAND-HARMONY-PLAN.md`.
- Implemented Option A (**Deep Harbour Rail, Luminous Pearl Workspace**) with zero backend changes:
  - Deep Harbour Navy (`#2c3468 → #3b4583`) left rail with faint seigaiha waves, `--crest` top border, and `#fffbfe` active pill.
  - Warm pearl surfaces (`#fffbfe`), lavender hairlines (`#e6dcf0`), subtle corner atmospheric wash, and `KPR.00`–`KPR.09` editorial eyebrows in `--pink-ink` above `PageHead` headings.
  - Aqua Iro data-viz palette: cyan-to-lavender area wash + `--aqua-pink-deep` secondary line on `lineChart`, sky-blue note bars with pink peak-day bar on `barChart`, domain-tinted inline `barList` fills (`--note-pink`, `--note-lav`, `--note-sky`, `--note-mint`), harbour-water heatmap ramp, and chapter-tinted icons on Dashboard's Archive summary.
- **Verification & Commit:** Passed `npm run lint`, `npm run contrast`, `npm run typecheck` (0 errors across 188 files), `npx vitest run --fileParallelism=false` (76/76 tests across 7 files), and headless browser preview checks across `/keeper`, `/keeper/visitors`, `/keeper/insights`, and `/keeper/queue`. Committed and pushed to `origin/main` as `51e4b2c`.

### 5. Live `/messages` Audit & Option 1 Yosegaki Wall Plan

- Audited live production `https://aqua-iro-archive.vercel.app/messages` (`121` pinned notes) at desktop (`1366×800`) and mobile (`390×844`):
  - Measured `5,039 px` (`6.30×` viewport) initially → **`14,213 px`** (`17.77×`) after scroll auto-loads all 121 notes on desktop, and `11,367 px` (`13.47×`) → **`35,230 px`** (`41.74×`) on mobile.
  - Identified root causes: silent `IntersectionObserver` auto-scroll, permanent `400 px` sticky composer squeezing the board to 3 columns (and pushing Note #1 `~973 px` down on mobile), uncapped cards up to `715 px` tall, vertical CSS `columns` ordering, and fixed logo/dock overlaps.
- Authored `docs/plans/MESSAGES-WALL-PLAN.md` proposing **Option 1 (The True Yosegaki Wall)**:
  - Move the composer into a **`"Pin a note ⚓"`** modal (lazy-mounting Turnstile on open), freeing full `~1,200 px` width for a responsive **5-col desktop / 2-col mobile** left-to-right grid of compact 3–4 line cards.
  - Open full messages in a **Click-to-Read paper modal** with `← Prev / Next →` keyboard/touch flipping, Undo, and Report.
  - Remove silent infinite auto-scroll in favor of intentional `"Load more"` / `"Show all"` controls.

---

## Commit History (from Git)

Retrieved from `main` commit messages (`git log --date=short --no-merges`).

### 2026-12-02

- `51e4b2c` — Keeper UI/UX redesign and Aqua Iro brand harmony pass

### 2026-12-01

- `938f574` — Keeper visitors: Overview heading, merge identical Today/Week/Month cards, start long-range charts at the first day with traffic
- `cfd2904` — Phones: the first-visit tour no longer opens by itself (HELP replay still does) and its card stays clear of in-app browser bars
- `8a579b9` — Add /gift: a share link with its own preview card that redirects to Home (noindex, not in the sitemap)
- `ecb0b50` — Share image under a new filename so X refetches it instead of using its cached card
- `9d6cd4b` — Home and default share image: the collage card (art polaroids behind a navy title banner)

### 2026-11-26

- `424f8ed` — Model history strip: themed slim scrollbar and prev/next arrow buttons; matching scrollbars on other sideways strips
- `17f19e5` — Home: replace the scrolling ticker with an archive-in-numbers strip
- `65d869e` — Remove the rotating circular stamps site-wide
- `37ad674` — Revert "Arts: justified rows" - back to the masonry columns
- `57d2d81` — Home farewell: signature leads on the left, much larger, white ink with a soft glow for visibility
- `257669a` — Arts: justified rows - tiles sized by aspect ratio so each row fills the width at equal height, no stretching or cropping

### 2026-11-25

- `f3ef3ff` — Visual audit fixes: 12px type floor, darker soft text, firmer dock, calmer Home, denser Events, sticky Streaming years, clearer Arts banners, wrapped Discography tabs, Credits grid
- `9ac6bf7` — Sharper chapter hero images: larger source with responsive sizes, no blur filter, higher-res art for About, Clips and Arts
- `3685fb1` — Dock: put TIME before LOG
- `08f08ee` — Remove the footer signature and scrolling THANK YOU ticker
- `b1a09de` — Laptop and mobile fixes: Arts polaroids no longer overlap the policy note, footer signature stays centred on phones
- `ed7e833` — Pull back the minimalist pass: restore stickers, tape, pins, doodles and card tilts
- `42e36b0` — Tighten page spacing; About relationship map beside its list
- `cc48a99` — Restore the wave background and animations; arrow-chip hint on cards instead of the side highlight
- `4e58cc3` — Minimalist pass: flat ground, calmer title cards, no stickers, stamps, tape, doodles, marquees or footer ticker
- `04f6336` — Quieter chapter pages: remove decorative rails, ghost text, floating sprites and filler cards
- `0507b4c` — Seamless section dividers: fade waves and title cards into the page, drop the doubled seam
- `fbc8468` — Fix wave dividers; year groups and Show more on Streaming, Show more on Arts and Clips
- `45adb1e` — Shrink chapter title cards to ~52% of the viewport (About and Home unchanged)

### 2026-11-09

- `bd9e322` — Home: bilingual FAQ, also published as FAQPage structured data
- `f090293` — Add the IndexNow key file
- `8de987e` — SEO: link the archive to its maker and to Minato Aqua
- `ea02413` — Add Google Search Console verification file

### 2026-11-07

- `d764041` — README/NOTICE: the 190 artworks are official and collaboration art, not fan art
- `a8ab248` — LICENSE: plain MIT text so GitHub detects it; the content note moves to NOTICE.md
- `9a89a2a` — Repo: v1.0.0 — new README, MIT license (code only), SECURITY.md, docs tidy
- `2b358dd` — Board: Turnstile failures are honest, retried and logged
- `ab1d25a` — Analytics: visits to the site's own domain count as production; X-Track names the environment
- `bc6dfce` — Analytics rebuild: one source of truth, nothing dropped silently

### 2026-11-03

- `a143461` — Analytics migration: IF NOT EXISTS, so CI's production migrate job passes
- `3ce9f83` — Analytics: count visits ourselves (the Kotoha way) instead of Umami
- `1746ce3` — Keeper update: fixes from the preview pass, plan progress
- `59b9aea` — Keeper update K1–K5 (work in progress): new shell, dashboard, visitors, insights, restyled pages, account, sign-in/2FA
- `450c860` — docs: Keeper update plan (adapting the Kotoha admin), approved
- `5c59876` — Umami: a self-hosted v3 API key (umami_…) goes as a Bearer token
- `40b8166` — Umami: self-hosted defaults (script.js, /api/send), optional Umami Cloud API key
- `3e0ef66` — Keeper 2FA: backup codes can be submitted; a server failure no longer reads as a wrong code

### 2026-10-24

- `616052f` — Title screen: no menu, just her, the logo and PRESS START
- `9b87242` — Loading screen: her solo under-the-sea key visual, a tide gauge, and a title screen she fills
- `3dddb5f` — Shutter: the eyecatch drops her pose; the ticket, bubbles and studio credit carry it
- `52b263d` — e2e: axe waits only for running fade-ins, capped at 3 s (paused off-screen ones never finish)
- `6f149d7` — deps: patched undici (8.12.3) and zod for @vercel/cli-config (4.6.6), so npm audit passes
- `ac3488e` — e2e: the skippable-splash test covers the returning visitor's short splash
- `ce64f0c` — e2e: axe waits for hydration and finite fade-ins
- `16ae862` — Motion OFF: page changes skip the native view transition; dock e2e: 10 s trial clicks
- `7a16e0a` — Full update plan: Part A and Part B progress
- `e83d7c0` — Full update B: tide shutter, loading screen with a VN title screen, Moeko Works flower
- `3acf3f4` — Extra layout: Prettier formatting
- `d997dba` — Full update A2: in-page index on Credits and Privacy
- `8a04840` — e2e: run WebKit with reduced motion, so the dock is clickable there
- `2f9aa6a` — Talk e2e: expect the new opening greeting (こんあくあ)
- `0db9a71` — Full update: refresh the screenshot record to the reviewed "after" state; note progress
- `55d9b83` — Talk e2e: expect the new opening greeting (こんあくあ)
- `03060a0` — Full update A2: thumbnails on timeline entries that have a visual or a video
- `e6fb294` — Full update A2: outfit icons beside About's pose
- `871a2c7` — Full update A2: Clips art, records on phones, Home hero clear of the dock, 404 in the Talk style
- `3d62bea` — Full update A1: overlays in the system — tide edge on drawers, crest on the toast, deep lightbox
- `e9cfa6b` — Full update A2: Clips, Discography and Arts bands; designed covers; Arts banners on faces
- `61a81e1` — Full update A2: Home farewell and the message board in the deep
- `e03ce27` — Full update A1: the system — the deep, card family, Aqua talks, decoration rule
- `e2b8d48` — Guard rails for the full update: nothing-covers-content e2e, local screenshot record
- `d078065` — Mini update: Aqua states, contrast bands, quiet pages, sister cards; admin scripts load their env
- `fe0a04d` — Keeper: lift the main block above the fixed page wash
- `4af5d3b` — Talk with Aqua: rewrite the script in her own voice
- `1215eaf` — Frame chapter art on her face instead of the torso

### 2026-10-21

- `3cfdbcd` — Rebrand Moesoft to Moeko Works; removal requests via the contact form

### 2026-10-14

- `b1463a3` — Dock: one size, one button style, Phosphor icons (DOCK-PLAN v2)
- `09c742a` — Clips scrolling: stop repainting the whole window every frame
- `7c30728` — Odometer: fixed-height digit blocks and no preserved whitespace, so every digit lands exactly
- `5944984` — Improvement plan Phase 4: phone, Motion OFF and performance pass
- `db7df5d` — Aqua Time (あくあ時間): travel the archive to any day of her six years
- `2c9d2ea` — Improvement plan Phase 2 (2/2): Streaming, Events, Arts, Messages, Credits/Privacy, 404
- `22fc323` — Improvement plan Phase 2 (1/2): patterned ground, stronger key visuals, Home/About/Clips/Discography
- `8f66c46` — Dev: keep the screenshot helper as scripts/dev/look.mjs
- `42ccf41` — Improvement plan Phase 1: fillers, shutter page change, measuring tool
- `85f3986` — Docs: improvement plan with decisions (Part 1 approved, Part 2 A only)

### 2026-10-13

- `be23987` — Audit fixes: predictable dock, one filter-bar pattern, phone overflow, consistent first screen
- `7aeefcc` — Make the dock, page changes and filter bars behave predictably
- `e9c5a0c` — Dock: remove the double rule along the top of the full dock too
- `e49a9be` — Fix filter bars overlapping content, compact dock look, lightbox zoom
- `d55941e` — Performance: less work on load and while idle/scrolling, no visual change
- `b4a3843` — About: link the official hololive talent page (it is still online) instead of claiming it was removed
- `96049b7` — Home: outfit dropdown (Random by default, a pick stays) clear of the Talk box; vertical title like other chapters
- `39b1fe2` — Home hero fits 1366×768; fuller tour; more visible motion

### 2026-10-12

- `2aff878` — Fix outfit framing, clips sticker sliver, events rope; dock filter bars beside the logo; splash logos, first-visit tour and HELP
- `7d6313d` — Home hero: tighten copy on very short screens so the timeline clears the dock
- `44a7f09` — Fix visual bugs seen on a 1366×649 laptop
- `7bfa87b` — Stabilise WebKit e2e: wait for island hydration; give the Turnstile container a role
- `d8e480d` — fix(vercel): stub the build-only rolldown import leaked into the function
- `63d934b` — chore: trigger first Vercel deployment
- `4b72bad` — feat: Aqua Iro Archive v0.1 — phases 0–7 of the execution plan
