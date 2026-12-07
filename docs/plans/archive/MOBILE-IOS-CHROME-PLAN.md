# Mobile iOS & Chrome UX Improvement Plan

**Date:** 2026-12-03
**Status:** Phases 1–3 implemented in `26603eb`; Sections 7–8 capture deeper iOS WebKit (`Safari` + `CriOS`) & Mobile Chrome findings not yet implemented.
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

---

## 7. Deep-Dive Research: iOS WebKit & Mobile Chrome Gaps Missed in Phases 1–3

A follow-up code + browser-architecture review (`Base.astro`, `src/styles/*.css`, `src/scripts/*.ts`, `BgmCapsule.tsx`, `BoardApp.tsx`) identified **9 additional iOS WebKit (`Safari` + Chrome `CriOS`) and mobile Chrome edge cases** not covered by Phases 1–3.

### 7.1 Virtual Keyboard Collisions with Fixed Bottom Chrome (P0)

- **Root cause:** On iOS Safari & Chrome on iOS (`CriOS`), opening the virtual keyboard shrinks the **Visual Viewport**, **not** the CSS Layout Viewport (`100dvh` stays full height). Meanwhile, `body.has-modal` (`src/styles/dock.css`, `src/styles/sections.css`) only triggers when `<dialog>` or drawers open — **not** when a visitor focuses inline inputs like `/messages` `.board-composer__ta` (`#note-body`), `#board-find-input`, or `/streaming` / `/discography` `.search input`.
- **Impact:** While typing on a phone, `.dock-host`, `.board-fab`, `.bgm`, `.time-badge`, and `.otd` stay `position: fixed; bottom: ...` inside the layout viewport — covering the lower portion of the screen or jumping mid-viewport above/behind the keyboard.
- **Files:** `src/layouts/Base.astro`, `src/scripts/global.ts`, `src/styles/dock.css`, `src/styles/sections.css`, `src/styles/components.css`, `src/styles/aquatime.css`
- **Plan:**
  - Add a lightweight coarse-pointer keyboard listener in `src/scripts/global.ts` using `focusin`/`focusout` on text inputs (`input:not([type='radio']):not([type='checkbox']):not([type='range']), textarea`) plus `window.visualViewport` height delta (`visualViewport.height < window.innerHeight * 0.75`) toggling `body.has-keyboard`.
  - Reuse the `body.has-modal` hide transition for `body.has-keyboard` on `.dock-host`, `.board-fab`, `.bgm`, `.time-badge`, and `.otd`.
  - Test `interactive-widget=resizes-visual` in `Base.astro` `<meta name="viewport">` to avoid full-document layout shifts on Android Chrome without breaking iOS fixed chrome.

### 7.2 `100dvh` Address-Bar Scroll Jumps vs. `100svh` & `100vw` Modal Sizing (P0)

- **Root cause:** Static document sections (`body` in `src/styles/base.css`, `.site` & `[data-chapter='about'] .page-head` in `src/styles/layout.css`, and `.home-hero` / page heads in `src/styles/sections.css`) use `100dvh`. On iOS Safari, iOS Chrome, and Android Chrome, `100dvh` recalculates dynamically every time the bottom/top URL bar collapses or re-expands on scroll — triggering sudden vertical layout jumps and background wave repaints. Meanwhile `.lightbox`, `.board-modal`, and `.drawer` use `width: 100vw`, which can momentarily overshoot during pinch/scrollbar transitions.
- **Files:** `src/styles/base.css`, `src/styles/layout.css`, `src/styles/components.css`, `src/styles/sections.css`
- **Plan:**
  - Switch static page shells (`body`, `.site`, `.page-head`, `.home-hero`, keeper pages) from `100dvh` to `100svh` (small viewport height) so scroll-triggered address-bar transitions never jump document heights.
  - Keep `100dvh` strictly on full-screen fixed overlays (`.lightbox`, `.board-modal`, `.timedeck` max-height) and change modal/drawer `width: 100vw` to `width: 100%` (matching `inset: 0`).

### 7.3 Missing Background Scroll-Lock & Scroll-Chaining on Overlays (P0)

- **Root cause:** Only `.lightbox__stage.is-zoomed .lightbox__pan` sets `overscroll-behavior: contain` (`src/styles/components.css`). Scrollable overlays — `.dock-sheet` (`src/styles/dock.css`), `.drawer` / `.drawer__panel` (`src/styles/components.css`), `.timedeck` / `.timedeck__list` (`src/styles/aquatime.css`), and `.board-modal` (`src/styles/sections.css`) — allow iOS momentum scroll-chaining into the background document, and `body.has-modal` does not lock background scrolling.
- **Files:** `src/styles/dock.css`, `src/styles/components.css`, `src/styles/aquatime.css`, `src/styles/sections.css`
- **Plan:**
  - Add `overscroll-behavior: contain` (and `-webkit-overflow-scrolling` hygiene via standard overflow containers) to `.dock-sheet`, `.drawer`, `.drawer__panel`, `.timedeck`, `.timedeck__list`, and `.board-modal`.
  - Add scroll lock when `body.has-modal` is active (`html:has(body.has-modal), body.has-modal { overflow: hidden; overscroll-behavior: none; }`), verifying that `Dock.tsx` `MORE` sheet (`dock-host.has-sheet`) also sets/respects scroll lock and native `<dialog>` elements remain internally scrollable on short screens.

### 7.4 Missing Top & Horizontal Safe-Area Insets for Notch / Dynamic Island & Landscape (P1)

- **Root cause:** `src/layouts/Base.astro` declares `viewport-fit=cover`, but `src/styles/tokens.css` and `src/styles/dock.css` only consume `env(safe-area-inset-bottom)`. Top and left/right fixed chrome ignore `env(safe-area-inset-top)`, `env(safe-area-inset-left)`, and `env(safe-area-inset-right)`.
- **Impact:** In iPhone landscape orientation (common when viewing `/clips`, `/arts`, or `/events`) or iOS Add-to-Home-Screen PWA mode, the Dynamic Island / sensor housing overlaps `.logo-tab` or fixed lightbox edges.
- **Files:** `src/styles/components.css`, `src/styles/dock.css`, `src/styles/sections.css`, `src/styles/layout.css`
- **Plan:**
  - Apply safe-area padding/offsets:
    - `.logo-tab`: `top: env(safe-area-inset-top, 0px);` and `left: max(clamp(12px, 1.6vw, 26px), env(safe-area-inset-left));`
    - `.dock-host`: `padding-inline: max(12px, env(safe-area-inset-left)) max(12px, env(safe-area-inset-right));`
    - `.lightbox__top`, `.lightbox__nav--prev/next`, `.drawer`, `.board-fab`, `.bgm`, `.otd`: incorporate `safe-area-inset-top` / `safe-area-inset-left` / `safe-area-inset-right`.
    - `.wrap` / `.wrap-wide`: ensure landscape side gutters honor `max(var(--gutter), env(safe-area-inset-left/right))`.

### 7.5 iOS WebKit First-Tap Audio Block & Small Controls in `BgmCapsule.tsx` (P1)

- **Root cause:** In `src/components/chrome/BgmCapsule.tsx`, pressing Play calls `async start(id)` which awaits `loadApi()` (loading `https://www.youtube.com/iframe_api` over the network) _before_ creating `YT.Player` and invoking `playVideo()`. On iOS Safari and iOS Chrome, user-gesture audio activation expires during that async `<script>` load, silently blocking playback on the first tap. In addition, WebKit ignores programmatic `setVolume(40)` on iOS hardware, and `.bgm__btn` is `34×34px` (`components.css`).
- **Files:** `src/components/chrome/BgmCapsule.tsx`, `src/styles/components.css`
- **Plan:**
  - Preload `loadApi()` opportunistically on idle / first pointer interaction (so the script is ready before the BGM tap — no `YT.Player` or embed iframe is created until explicitly requested, preserving privacy).
  - Add a timeout check (~1.5s after `start` if `PlayerState` hasn't entered `BUFFERING`/`PLAYING`) showing a subtle "Tap ▶ again on iOS" / active Play affordance rather than spinning indefinitely.
  - Bump `.bgm__btn` to `44×44px` on `@media (max-width: 760px), (pointer: coarse)` and cap `.bgm__menu` with `max-width: calc(100vw - 24px)`.

### 7.6 Touch-Scroll Sparkle Burst Spam (`sparkle.ts`), `touch-action`, Tap Highlight & Sticky `:hover` (P1)

- **Root cause:**
  1. `src/scripts/sparkle.ts` listens to global `pointerdown` without checking `e.pointerType`. On phones, every thumb scroll swipe triggers `pointerdown`, spawning 10 animated DOM `<span>` nodes per swipe across every page.
  2. `src/styles/base.css` does not set `touch-action: manipulation` on interactive controls or `-webkit-tap-highlight-color: transparent`.
  3. Only `src/styles/dock.css` wraps hover states in `@media (hover: hover)`. Hover transforms/backgrounds in `src/styles/components.css`, `sections.css`, and `aquatime.css` (`.btn`, `.chip`, `.banner-card`, `.choice`, `.scroll-btn`, `.jacket__link`, `.print__link`) trigger "sticky hover" on iOS until the user taps elsewhere.
- **Files:** `src/scripts/sparkle.ts`, `src/styles/base.css`, `src/styles/components.css`, `src/styles/sections.css`
- **Plan:**
  - In `sparkle.ts`, skip `pointerdown` for `e.pointerType === 'touch'` (listen to `click` for deliberate touch taps only, keeping `pointerdown` for mouse/pen).
  - In `base.css`, add `-webkit-tap-highlight-color: transparent` and `touch-action: manipulation` on `a, button, input, select, textarea, summary, [role='button'], [role='tab']`.
  - Wrap hover-only scale/lift/tint rules inside `@media (hover: hover)` while keeping explicit `:active` press feedback for touch users.

### 7.7 Native iOS Search Chrome (`-webkit-appearance: none`) & Keyboard Hints (`enterkeyhint`) (P1)

- **Root cause:** Mobile WebKit renders beveled inner shadows and a competing native clear icon inside `<input type='search'>` (`.search input`, `.board__find input`) unless `-webkit-appearance: none; appearance: none;` and `::-webkit-search-cancel-button` normalization are applied. Similarly `.select select` (`src/styles/sections.css`) uses default browser dropdown chrome, and `.hero-outfit select` sets `appearance: none` without `-webkit-appearance: none`. None of the search inputs set `enterkeyhint="search"`.
- **Files:** `src/styles/base.css`, `src/styles/sections.css`, `src/components/board/BoardApp.tsx`, `src/pages/streaming.astro`, `src/pages/discography.astro`
- **Plan:**
  - Normalize `input[type='search']` (`-webkit-appearance: none; appearance: none;`) and style `.select select` consistently with `.hero-outfit select` (adding `-webkit-appearance: none` + custom SVG chevron).
  - Add `enterkeyhint="search"` to `#board-find-input` (`BoardApp.tsx`), `[data-stream-search]` (`streaming.astro`), and `.search input` (`discography.astro`), plus `enterkeyhint="done"` on `.report-pop__why`.

### 7.8 Unaudited Mobile Overlays: `AquaTime`, `On This Day` Toast & `BgmCapsule` Layering (P2)

- **Root cause:** Code inspection of `src/styles/aquatime.css` and `src/layouts/Base.astro` surfaced 4 mobile overlay collisions not exercised in the Phase 1–3 audit:
  1. **`.time-badge` bottom collision:** On `<= 760px`, `.time-badge` (`aquatime.css`) moves to `bottom: calc(var(--dock-reserve) + 8px)` centered — colliding directly with `.bgm` (`bottom: calc(var(--dock-reserve) + 4px)`) and `/messages` `.board-fab` (`+ 4px`).
  2. **`.timedeck__btns .chip` CSS cascade regression:** `Base.astro` imports `aquatime.css` _after_ `components.css`, so `.timedeck__btns .chip { min-height: 32px; }` overrides the mobile `44px` `.chip` touch-target upgrade.
  3. **Tiny native range slider thumb:** `.timedeck__track input[type='range']` renders WebKit's small default thumb on iOS/Chrome (`< 44px` swipe height).
  4. **`.otd` toast vs. `.board-fab.has-bgm` collision:** `.otd` sits at `bottom: calc(var(--dock-reserve) + 70px)`, colliding with `.board-fab.has-bgm` (`+ 64px`) on `/messages`.
- **Files:** `src/styles/aquatime.css`, `src/styles/sections.css`, `src/styles/components.css`
- **Plan:**
  - Move `.time-badge` on mobile to the top-right corner (`top: max(10px, env(safe-area-inset-top)); right: max(12px, env(safe-area-inset-right)); bottom: auto; left: auto; translate: none;`), leaving bottom corners free for `.bgm`, `.board-fab`, and `.otd`. Note `html.has-topbar .time-badge { display: none; }` already hides it when docked filter bars occupy the top strip.
  - Bump `.timedeck__btns .chip` and `.time-badge__x` to `min-height: 44px` on `<= 760px, (pointer: coarse)`, and enlarge `input[type='range']::-webkit-slider-thumb` to `28×28px` inside a `44px` vertical track wrapper.
  - Shift `.otd` on `/messages` (or when `.board-fab.is-shown` / BGM is active) upward cleanly (`--otd-bottom` or hiding `.otd` behind active composer expansion).

### 7.9 iOS GPU Compositing Budget & Rubber-Band Overscroll Ground Color (P2)

- **Root cause:** Scrolling `/discography`, `/streaming`, or `/arts` on iPhone stacks up to **4 simultaneous fixed `backdrop-filter: blur(...)` layers** (`.logo-tab` + `[data-topbar].is-docked` + `.dock` + `.bgm`) over fixed multi-stop gradients (`body::before`) and `.waves`. Additionally, `background: var(--paper)` is set on `body` (`src/styles/base.css`) rather than `html`, so pulling past the top/bottom rubber-band limit on iOS reveals stark white `#fff` instead of `--paper` (or seasonal wash).
- **Files:** `src/styles/base.css`, `src/styles/components.css`, `src/styles/sections.css`
- **Plan:**
  - Apply `background: var(--paper)` to `html` as well as `body` so iOS rubber-band overscroll seamlessly matches the warm sakura-white canvas.
  - On `@media (max-width: 760px)`, trim blur radius slightly (`blur(6px)`) with higher surface opacity (`0.96–0.98`) so older iPhones (iPhone SE / 11 / 12) hold 60fps during rapid flick scrolling.

---

## 8. Follow-Up Roadmap (Phases 4 & 5) & Extended Verification

### Phase 4 — Core Mobile Runtime & Interaction Fixes (P0–P1)

1. **7.1** Keyboard collision guard (`body.has-keyboard`) hiding bottom chrome while typing.
2. **7.2** `100svh` for static pages/heroes + `width: 100%` on modals/lightboxes.
3. **7.3** `overscroll-behavior: contain` + `body.has-modal` background scroll lock across `.dock-sheet`, `.drawer`, `.timedeck`, and `.board-modal`.
4. **7.4** Top & landscape `env(safe-area-inset-*)` support on chrome, lightboxes, and `.wrap` gutters.
5. **7.5** `BgmCapsule.tsx` idle API preload + stalled playback hint + `44px` `.bgm__btn` mobile buttons.
6. **7.6** `sparkle.ts` touch-swipe fix, `touch-action: manipulation`, `-webkit-tap-highlight-color: transparent`, and `@media (hover: hover)` guards.
7. **7.7** Native iOS search/select normalization (`-webkit-appearance: none`) and `enterkeyhint`.

### Phase 5 — Multi-Overlay Stacking & Mobile Perf Polish (P2)

1. **7.8** Reposition mobile `.time-badge`, upgrade `.timedeck__btns .chip` & range scrubber to `44px`, cap `.bgm__menu` width, and clear `.otd` toast collisions.
2. **7.9** `html` rubber-band background color + toned mobile `backdrop-filter` blur radius.

### Extended Mobile Verification Checklist (Phases 4 & 5)

1. **Virtual keyboard test (real iOS Safari + iOS Chrome):** Tap `#note-body` and `#board-find-input` on `/messages` and search on `/streaming` -> zero auto-zoom, `.dock-host` / `.board-fab` / `.bgm` slide away cleanly while typing, and return on keyboard dismiss.
2. **Address-bar scroll & rubber-band test (real iOS):** Scroll `/` and `/messages` fast up/down -> no layout jump from `100svh`, top/bottom overscroll shows `--paper` instead of white, and zero sparkle bursts appear while dragging a finger to scroll (`click` still sparkles on tap).
3. **Overlay scroll-lock & landscape safe-area test (`390×844` + `844×390` landscape):** Open `.dock-sheet`, `LogDrawer`, `/messages` `.report-modal`, `AquaTime` `.timedeck`, and `/arts` `.lightbox` -> background page does not scroll behind overlays; Dynamic Island / notch never clips `.logo-tab` or `.lightbox__close` in landscape.
4. **Audio & multi-overlay test (real iOS):** First tap on BGM plays audio or surfaces clear gesture prompt; `AquaTime` `.time-badge` + `BgmCapsule` + `/messages` `.board-fab` + `.otd` never overlap simultaneously.
