# Mobile iOS & Chrome UX Improvement Plan

**Date:** 2026-12-03
**Target audience:** Majority mobile visitors on **iPhone (iOS WebKit: Safari & Chrome on iOS)** and **mobile Chrome** (`390×844` baseline, plus `375×667` compact and `430×932` large phones)
**Source:** Live mobile audit of `https://aqua-iro-archive.vercel.app` (`390×844`) across all 8 public chapters (`/`, `/about`, `/clips`, `/discography`, `/streaming`, `/events`, `/arts`, `/messages`) + static CSS review of `src/styles/`

---

## 1. Context & Baseline Summary

The live mobile site already gets several fundamentals right:

- **Zero horizontal overflow** across all 8 public chapters (`html` width `375px` inside `390×844` viewport).
- **Zero failed site HTTP requests** (`status >= 400`) across every chapter.
- **Clean top chrome & docked bars:** `.logo-tab` clears every page `<h1>`, and `[data-topbar].is-docked` (`/discography`, `/streaming`, `/arts`) docks cleanly at `y = 63px` directly beneath the shrunken `.logo-tab` (`55.3px` tall) with zero overlap.
- **Clean mobile sheets & lightbox:** The mobile `.dock` + `MORE` drawer (`dock-sheet`) fit all 8 chapters and 6 system buttons without clipping; the `/arts` lightbox controls and credit pill fit cleanly on phone screens.

However, live testing and WebKit CSS inspection exposed **6 concrete mobile issues** that disproportionately affect iPhone + Chrome users:

1. **iOS WebKit forced pinch-zoom** on every `<input>`, `<textarea>`, and `<select>` under `16px` font size.
2. **Talk box button collision on Home (`/`)** (`SKIP ▸▸` overlaps the `"あくあ AQUA"` nameplate).
3. **`.hero-outfit` hidden behind `.dock` at `scrollY = 0` & wrapping across 3 lines on Home (`/`)**.
4. **Sub-44px mobile touch targets** on interactive pills, sort controls, search inputs, and report flags.
5. **Missing `-webkit-backdrop-filter`** on 7 frosted-glass surfaces (`.logo-tab`, `.scrim`, `.bgm`, `.disco-tabs`, `.stream-controls`, `.art-nav ul`, `.lightbox__strip`).
6. **`/messages` `.board-fab` overlapping footer fine print** once scrolled past the board into `<footer>`, plus minor `↗` orphan wrapping in the `Kotoha` footer card.

---

## 2. Phase 1 — Critical iOS WebKit & Home Hero Fixes (P0)

### 2.1 Eliminate iOS WebKit Auto-Zoom on All Form Controls (`>= 16px` on Phones)

- **Root cause:** Both Safari and Chrome on iOS run WebKit, which automatically zooms the viewport whenever a visitor focuses an `<input>`, `<textarea>`, or `<select>` whose computed `font-size` is `< 16px` — leaving users zoomed in after closing the keyboard. Right now `--step--1` (`~13.5px` at `390px`) and explicit `12–12.5px` sizes trigger zoom across every form field:
  - `.board-composer__ta` (`#note-body` on `/messages`, `~13.5px`) — `src/styles/sections.css`
  - `.board__find input` (`#board-find-input` on `/messages`, `12.5px`) — `src/styles/sections.css`
  - `.report-pop__why` (report memo `<textarea>` on `/messages`, `12px`) — `src/styles/sections.css`
  - `.search input` (`/discography` & `/streaming`, `~13.5px`) — `src/styles/sections.css`
  - `.select select` (sort/filter `<select>` on `/streaming`, `~13.5px`) — `src/styles/sections.css`
  - `.hero-outfit select` (outfit `<select>` on `/`, `12px`) — `src/styles/sections.css`
- **Plan:** Add a scoped mobile/coarse-pointer override in `src/styles/base.css` (or bottom of `src/styles/sections.css`):
  ```css
  @media (max-width: 760px), (pointer: coarse) {
    :is(
      .board-composer__ta,
      .board__find input,
      .report-pop__why,
      .search input,
      .select select,
      .hero-outfit select
    ) {
      font-size: max(16px, 1rem);
    }
  }
  ```
- **Guardrails:** Tune vertical padding on `.board__find input` and `.hero-outfit select` so the larger `16px` text centers cleanly without inflating line wrapping.

### 2.2 Fix Home (`/`) Talk Box Overlap (`SKIP ▸▸` vs. `"あくあ AQUA"` Nameplate)

- **Root cause:** In `src/components/talk/DialogueBox.tsx` and `src/styles/components.css`, both `.dialog-box__name` (`left: 22px`) and `.dialog-box__ctrls` (`right: 18px`, containing `SKIP ▸▸`, `AUTO`, `LOG`, `✕`) sit absolutely positioned on the top border (`top: -16px` / `-13px`). Their combined width exceeds the `~343px` mobile `.dialog-box`, causing `SKIP ▸▸` to sit visibly on top of the nameplate and emote badge.
- **Plan (`src/styles/components.css`, `@media (max-width: 600px)`):**
  - Move `.dialog-box__ctrls` out of absolute top-edge positioning into normal document flow below `.dialog-box__text`:
    ```css
    @media (max-width: 600px) {
      .dialog-box {
        padding: 24px 18px 14px;
      }
      .dialog-box__ctrls {
        position: relative;
        top: auto;
        right: auto;
        z-index: 2;
        justify-content: flex-end;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 12px;
      }
      .dialog-box__ctrls button {
        min-height: 36px;
        padding: 8px 12px;
      }
      .dialog-box__cursor {
        right: 18px;
        bottom: 56px;
      }
    }
    ```
  - Keep `.dialog-box__open` (`position: absolute; inset: 0; z-index: 1`) untouched so tapping dialogue text still advances lines while `.dialog-box__ctrls` at `z-index: 2` remain independently tappable.

### 2.3 Fix Home (`/`) `.hero-outfit` Dock Occlusion & 3-Line Select Wrapping

- **Root cause:** `src/styles/sections.css` (`@media (max-width: 1180px)`) places `.hero-outfit` at `bottom: -4%` inside `.hero-circle`, which lands at `y = 820.9px` directly underneath `.dock` (`y = 776–836px`) at initial `scrollY = 0` on `390×844`. At the same time `.hero-outfit select` (`max-width: 158px`, `font: 700 12px`, missing `white-space: nowrap`) wraps `"ランダム · Random"` onto 3 lines.
- **Plan (`src/styles/sections.css`, `@media (max-width: 760px)`):**
  - Move `.hero-outfit` from overlay positioning onto a centered normal-flow row directly underneath `.hero-circle`:
    ```css
    @media (max-width: 760px) {
      .hero-outfit {
        position: relative;
        left: auto;
        top: auto;
        bottom: auto;
        translate: none;
        rotate: 0deg;
        margin: 14px auto 0;
        width: fit-content;
        max-width: calc(100vw - 2 * var(--gutter));
      }
      .hero-outfit select {
        max-width: min(220px, 58vw);
        min-height: 40px;
        white-space: nowrap;
      }
      .home-hero__dialog {
        margin-top: var(--s-4);
      }
    }
    ```
  - Also add `white-space: nowrap;` on `.hero-outfit select` globally so option text truncates cleanly rather than inflating the pill vertically.

---

## 3. Phase 2 — Touch Ergonomics, iOS Frosted Glass & `/messages` FAB Boundaries (P1)

### 3.1 Upgrade Sub-44px Mobile Tap Targets

Apply scoped `@media (max-width: 760px), (pointer: coarse)` sizing so primary interactive controls meet mobile touch ergonomics without bloating desktop layouts:

| Page(s)                     | Control / Selector                                   | File                                         | Audited Mobile Size   | Target Mobile Size                                                  |
| --------------------------- | ---------------------------------------------------- | -------------------------------------------- | --------------------- | ------------------------------------------------------------------- |
| `/clips`                    | `.chip` filter pills                                 | `src/styles/components.css`                  | `34px` high           | `min-height: 44px; padding-block: 8px;`                             |
| `/discography`, `/messages` | `.seg button` (`GRID`/`TIMELINE`, `NEWEST`/`RANDOM`) | `src/styles/components.css`                  | `30px` high           | `min-height: 38px` (outer `.seg` `>= 46px`)                         |
| `/`                         | `.talk__goto` & `.film__bgm`                         | `src/styles/sections.css`                    | `38px` / `26–38px`    | `min-height: 44px` on `<= 760px`                                    |
| `/discography`              | `"Watch the MV"` `.btn`                              | `src/styles/sections.css`                    | `38px` high           | `min-height: 44px` on `<= 760px`                                    |
| `/streaming`                | `.topbar__more` & `[data-stream-search]`             | `src/styles/components.css` / `sections.css` | `40px` / `42px`       | `min-height: 44px` on `<= 760px`                                    |
| `/arts`                     | `.art-nav .ribbon-tab`                               | `src/styles/sections.css`                    | `43px` high           | `min-height: 44px`                                                  |
| `/about`                    | `.outfit-icon` & `.scroll-btn`                       | `src/styles/sections.css`                    | `42×42px` / `40×40px` | `44×44px` on `<= 760px`                                             |
| `/messages`                 | `#board-find-input` & `.board-composer__collapse`    | `src/styles/sections.css`                    | `38px` / `38px`       | `min-height: 44px`                                                  |
| `/messages`                 | `.note__flag` report trigger                         | `src/styles/sections.css`                    | `28×28px`             | `width: 40px; height: 40px;` (or `44×44px` negative-margin hit box) |

### 3.2 Add `-webkit-backdrop-filter` Parity for iOS WebKit

Add matching `-webkit-backdrop-filter` declarations right beside `backdrop-filter` on all 7 frosted surfaces currently missing the vendor prefix:

- `src/styles/components.css`: `.logo-tab` (`blur(8px)`), `.scrim` (`blur(2px)`), `.bgm` (`blur(10px)`)
- `src/styles/sections.css`: `.disco-tabs` (`blur(10px)`), `.stream-controls` (`blur(10px)`), `.art-nav ul` (`blur(10px)`)
- `src/styles/fill.css`: `.lightbox__strip` (`blur(8px)`)

### 3.3 Hide `/messages` `.board-fab` Once Scrolled Past `<section class="board">`

- **Root cause:** `src/components/board/BoardApp.tsx` currently only observes `.board-composer` (`composeBarRef`). Once a mobile visitor scrolls past the notes into `<footer>`, `.board-fab` (`bottom: calc(var(--dock-reserve) + 4px)`) stays fixed at `y = 702–748px` and overlaps `"Made by Moeko Works, as a fan · 2026 ↗"`.
- **Plan (`src/components/board/BoardApp.tsx`):**
  - Add `const boardSectionRef = useRef<HTMLElement>(null);` on `<section class="board">`.
  - Observe both `composeBarRef` and `boardSectionRef` with `IntersectionObserver` (matching `src/scripts/topbar.ts`'s section-scoped pattern), setting `showFab` to `true` only when `pastComposer && boardInView` (i.e., composer is scrolled above the viewport **and** `<section class="board">` still intersects the viewport above `.dock`), automatically hiding `.board-fab` when entering `<footer>`.

---

## 4. Phase 3 — Footer Typography, Spacing & Monitoring (P2)

### 4.1 Keep `↗` Inline on the `Kotoha` Sister-Site Card (`src/components/chrome/Footer.astro`)

- **Root cause:** `Footer.astro` currently writes `</span>{' '}↗` inside `.sister-card small` and `.maker-card__go`, allowing `Kotoha fan site ↗` to wrap the trailing `↗` onto an orphan 3rd line at `390px`.
- **Plan:** Replace the breakable space before `↗` with a non-breaking space (`\u00A0↗` or `&nbsp;↗`), keeping `site&nbsp;↗` glued together cleanly across `SISTER_SITES`, `PORTFOLIO`, and `maker-card__go`.

### 4.2 Improve Footer Link Touch Spacing on Phones (`src/styles/components.css`)

- **Plan:** Inside `@media (max-width: 760px)`, add comfortable vertical hit padding (`display: inline-block; padding-block: 5px;`) on `.footer nav a` and `.footer div > ul:not(.sister-cards) a` so archive/policy links aren't crammed to `20px` tap targets.

### 4.3 Third-Party Cloudflare Turnstile Console Noise (`/messages`)

- Expanding `.board-composer` emits 2 Cloudflare Turnstile (`challenges.cloudflare.com`) console logs (`%c%d`/`%c%o`) with zero functional or layout impact. No application workaround is needed; monitor only.

---

## 5. Implementation Order & Risks

1. **Pass 1 (P0):** `font-size: 16px` mobile override, Home `/` `.dialog-box__ctrls` flow fix, Home `/` `.hero-outfit` positioning & `select` `white-space: nowrap` -> verify Home `/` & all inputs first.
2. **Pass 2 (P1):** Sub-44px tap targets, `-webkit-backdrop-filter` parity across CSS files, `<section class="board">` boundary for `.board-fab`.
3. **Pass 3 (P2):** `Footer.astro` `&nbsp;↗` non-breaking arrow + mobile footer link padding.

**Risks / Side effects to watch:**

- Playwright visual snapshots (`tests/e2e/__screenshots__/visual-phone/`) for `home-first.png`, `messages-first.png`, and possibly chip/filter pages will change slightly once touch targets and Home Talk/outfit placement move cleanly into flow; update phone baseline snapshots intentionally if `npm run test:visual` is run later.
- Re-run `npm.cmd run contrast` and Axe checks (`tests/e2e/pages.spec.ts`) to guarantee no overlapping or focusable-hidden regressions.

---

## 6. Verification Checklist

1. **Automated static & unit checks:**
   - `npx.cmd prettier --write ... && npm.cmd run lint`
   - `npm.cmd run contrast`
   - `npm.cmd run typecheck` (`0` errors, `0` warnings, `0` hints)
   - `npx.cmd vitest run --fileParallelism=false` (`7` files / `76` tests pass)
2. **Local mobile browser preview (`http://localhost:4322`, `390×844` + `375×667`):**
   - Computed `font-size >= 16px` verified on `.board-composer__ta`, `#board-find-input`, `.report-pop__why`, `.search input`, `.select select`, and `.hero-outfit select`.
   - Home `/`: `.dialog-box__ctrls` clears `.dialog-box__name`; `.hero-outfit` sits cleanly above `.dock` at `scrollY = 0` with single-line option text.
   - All audited P1 touch controls measure `>= 40–44px` high with `0` horizontal overflow (`scrollWidth <= innerWidth`).
   - `/messages`: `.board-fab` appears while scrolling notes (`>= 28px` above `.dock`), lifts when BGM is active, and hides when scrolled into `<footer>` (`0` footer text overlap).
   - Footer: `Kotoha fan site ↗` keeps `↗` inline.
3. **Post-deploy iPhone hardware spot-check (iOS Safari + Chrome on iOS):**
   - Tap `#note-body`, `#board-find-input`, `/streaming` search, and Home outfit selector to confirm zero WebKit auto-zoom and clean keyboard dismissal.
