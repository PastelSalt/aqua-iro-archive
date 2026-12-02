# Message Board — Option 1: The True Yosegaki Wall Plan

|                       |                                                                                                                                                                                                                      |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Status**            | **Proposal 2026-12-02 — awaiting approval (do not code yet)**                                                                                                                                                        |
| **Goal**              | Showcase every fan's note together on `/messages` like an authentic collective _yosegaki_ (寄せ書き) wall while cutting page length by **~75%**, eliminating mobile scroll fatigue, and fixing live layout overlaps. |
| **Audited Live Site** | `https://aqua-iro-archive.vercel.app/messages` (`1366×800` desktop & `390×844` mobile, 121 pinned notes).                                                                                                            |
| **Files in Scope**    | `src/components/board/BoardApp.tsx`, `src/pages/messages.astro`, `src/styles/sections.css` (plus optional `limit` adjustment in `src/pages/api/messages.ts` only if desired — works with zero backend changes).      |

---

## §0 Live Audit Findings (`https://aqua-iro-archive.vercel.app/messages`)

| Metric (Live Production)                         | Desktop (`1366 × 800`)                             | Mobile (`390 × 844`)                       |
| ------------------------------------------------ | -------------------------------------------------- | ------------------------------------------ |
| **Initial height (30 notes)**                    | `5,039 px` (`6.30×` viewport)                      | `11,367 px` (`13.47×` viewport)            |
| **Full height (all 121 notes auto-loaded)**      | **`14,213 px`** (`17.77×` viewport)                | **`35,230 px`** (**`41.74×` viewport**)    |
| **Hero banner (`NO.07 — MESSAGES`)**             | `385 px`                                           | `404 px`                                   |
| **Composer (`Pin a note`, `400 px` sticky col)** | `385–465 px`                                       | `398–478 px` (`~973 px` before Note #1)    |
| **Crew Board (`.notes`)**                        | `12,866 px` (3 skinny cols, `233–249 px` wide)     | `33,098 px` (1 column, `325–332 px` wide)  |
| **Note card heights**                            | Min `153 px` · Avg `288–335 px` · Max **`715 px`** | Min `154 px` · Avg `250 px` · Max `572 px` |

### Root Causes of Excessive Length & Friction

1. **Infinite auto-scroll (`BoardApp.tsx` lines 215–223):** When Motion is `on`, `IntersectionObserver` on `sentinel` silently fetches all remaining pages until all 121 notes are in the DOM, burying the footer and Prev/Next chapter navigation.
2. **Permanent `400 px` sticky composer:** Consumes ~34% of desktop width (forcing narrow 3-column wrapping) and pushes the first note **`~973 px` (`1.15×` screenfuls)** down on mobile.
3. **Uncapped note heights:** Long messages stretch up to **`715 px`** (nearly an entire screen), inflating column heights unevenly.
4. **CSS multi-column vertical ordering:** `.notes` uses CSS `columns`, so `NEWEST` flows down Column 1 (`#141 → #124`) before Column 2 instead of reading left-to-right across rows.
5. **Fixed chrome overlap & Turnstile shift:** The fixed top-left logo overlaps `"BEFORE YOU PIN"` on the sticky composer and `"PREV · NO.06"`, the fixed `60 px` bottom dock obscures the bottom of Turnstile (`1366×800`) and footer links, and Turnstile's load shifts composer height by `~80 px`.

---

## §1 Option 1 Architecture: "The True Yosegaki Wall"

Keep **everyone's note visibly pinned together on one wall**, styled like real compact _yosegaki_ shikishi slips, with full reading and pinning promoted to crisp modals.

### 1.1 Triggered Composer Modal (`"Pin a note ⚓"`)

- **Remove the permanent `400 px` left column** so `.board` spans the full `wrap-wide` container (`~1,200 px`).
- Add a prominent primary CTA button **`Pin a note ⚓`** in `.board__head` (and a compact sticky/floating pill on mobile if desired, or right at the top of `.board__head` above Note #1).
- Clicking **`Pin a note ⚓`** opens a focused `<dialog class="composer-modal">` containing the exact existing composer form (draft persistence in `KEYS.boardDraft`, `0 / 300` grapheme counter, `checkText()` validation, optimistic pin + `thunk` animation, 10-min Undo).
- **Turnstile improvement:** Mount Cloudflare Turnstile **only when the modal opens** (`mountTurnstile` inside the modal effect), eliminating the `~80 px` layout shift on initial page load and avoiding unnecessary Turnstile widget loads for readers who only visit to read notes.
- **Paused board handling:** When `paused === true`, show the existing `SleepyScene` resting notice cleanly in `.board__head` and disable the CTA.

### 1.2 Full-Width Compact Pinboard Grid (5 Cols Desktop · 2 Cols Mobile)

- Replace CSS `columns` on `.notes` (`src/styles/sections.css`) with a responsive **CSS Grid** so `NEWEST` reads naturally **left-to-right** across rows:
  - Desktop (`>= 1120 px`): **5 columns** (`repeat(5, minmax(0, 1fr))`)
  - Tablet (`760–1119 px`): **3–4 columns**
  - Mobile (`< 760 px`): **2 columns** (`repeat(2, minmax(0, 1fr))`, compact gap `10px`)
- Keep all signature visual craft: `--note-pink` / `--note-mint` / `--note-cream` / `--note-lav` / `--note-sky` paper backgrounds, gentle tilts (`--tilt`), tape & pushpin holders, and `Aqua Crew #N`.
- **Compact card sizing (`~125–145 px` height):**
  - Clamp `.note__body` to **4 lines** (`-webkit-line-clamp: 4`) on desktop and **3 lines** on mobile, with a subtle `"Read →"` indicator whenever text overflows (or consistent tap-to-read affordance on every note).
  - Keep compact footer: `#crewNo` + date + subtle Undo/Report actions (or move Undo/Report inside the Reader modal as well so cards stay ultra-clean!).
  - **Result for all 121 notes visible at once:**
    - Desktop (`5 cols × 25 rows`): **`~3,400–3,800 px`** board height (`~4.5×` viewport total instead of `17.8×`).
    - Mobile (`2 cols × 61 rows`): **`~8,000–9,500 px`** (down **~75%** from `35,230 px`), with Note #1 visible immediately below the hero!

### 1.3 Click-to-Read Reader Modal (`<dialog class="note-reader">`)

- Clicking/tapping (or pressing `Enter`/`Space` on) any note card opens a centered reader modal rendered on that note's exact `--note-bg` paper with its tape/pin accent:
  - Shows **full un-clamped message text**, `Aqua Crew #N`, full JST date, and status pill (`Held` / `Mine` if applicable).
  - **Keyboard & touch navigation:** **`← Prev`** and **`Next →`** buttons (`ArrowLeft` / `ArrowRight` / `Escape`) let visitors flip sequentially through the whole wall like turning pages of a _yosegaki_ book.
  - Includes **Undo (10 min)** (when `undoable`) and **Report** (`ReportPopover`) right inside the reader footer so compact wall cards stay uncluttered while keeping 100% of moderation/undo capabilities.

### 1.4 Intentional Loading (Stop Silent Infinite Scroll)

- **Remove the `IntersectionObserver` auto-load `sentinel`** (`BoardApp.tsx` lines 215–223) so the page never grows unexpectedly while someone tries to reach Prev/Next chapter cards or the footer.
- **Keep everyone showcase-ready:**
  - Load the first **60 notes** on open (two quick 30-note fetches or one `limit: 60` batch if `/api/messages` allows up to 60 — checking `src/pages/api/messages.ts` before coding; if capped at 30, fetch page 1 + page 2 cleanly or show an explicit **`Show all N notes`** / **`Load 30 more (60 of 121)`** button below the wall).
  - That gives visitors a rich **60-note collective wall (`~2.5` screenfuls desktop)** immediately, with **one deliberate click** to reveal everyone else (`121+`) without trapping anyone scrolling past the footer.

---

## §2 Additional Live-Audit Fixes Included

1. **Counter & `maxlength` alignment:** Check why `#note-body` has `maxlength="1200"` vs the `0 / 300` grapheme counter in `BoardApp.tsx` (likely intentional to allow multi-codepoint emoji/combining marks up to 300 graphemes, or tighten if needed) and clarify remaining characters when near 300.
2. **Clearance above fixed dock & top-left logo:**
   - Because the sticky left-hand composer is replaced by a modal, the `"BEFORE YOU PIN"` overlap with the fixed top-left logo disappears completely.
   - Ensure `.board-band` / footer bottom reserve (`--dock-reserve`) keeps footer links and `"Load more"` cleanly above the `60 px` bottom dock at `1366×800`.
3. **Optional `#crew` quick jump / filter:** Add a compact `#128` jump/search input in `.board__head` (only searches loaded notes or focuses matching `#crewNo`) if desired alongside `NEWEST / RANDOM`.

---

## §3 File Impact & Verification Plan (When Approved)

| File                                | Scope                                                                                                                                                                                                                                                                                                                |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/components/board/BoardApp.tsx` | Replace left-column composer with `"Pin a note ⚓"` button + Composer `<dialog>`; make each `.note` interactive (button/card trigger) opening the Reader `<dialog>` with `← Prev` / `Next →`, Undo & Report; remove `IntersectionObserver` auto-scroll; replace with explicit `"Load more"` / `"Show all"` controls. |
| `src/styles/sections.css`           | Update `.board`, `.notes` (5/4/2-column CSS Grid instead of `columns`), `.note` compact 3–4 line clamp, `.note-reader` paper modal, `.composer-modal`, and responsive spacing.                                                                                                                                       |
| `src/pages/messages.astro`          | Minor wrapper adjustment if needed (already uses `.wrap-wide.band.board-band`).                                                                                                                                                                                                                                      |

### Verification Checklist (Post-Implementation)

- `npm run lint`, `npm run contrast`, `npm run typecheck`, `npm run test` (including `tests/integration/board.test.ts` and `tests/integration/moderation.test.ts`), and `npm run build`.
- Browser QA on desktop (`1366×800`) and mobile (`390×844`): confirm initial height, full-wall height, modal open/close/Esc/`←`/`→`, composer submission + Turnstile mount, Undo, and Report popover.
