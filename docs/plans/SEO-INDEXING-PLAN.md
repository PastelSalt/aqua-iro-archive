# SEO & Google Search Console Indexing Recovery Plan

**Date:** 2026-12-04  
**Source Data:** Google Search Console Coverage export (`Chart.csv`, `Critical issues.csv`, `Metadata.csv`, Nov 8 – Nov 30, 2026) + codebase inspection at `main` (`b1ac4db`).

---

## Executive Summary

Your uploaded Google Search Console (GSC) export shows **0 indexed pages**, **11 non-indexed pages**, and **0 search impressions** across the entire tracking window (`2026-11-08` to `2026-11-30`):

| Coverage Reason                    | Source         | Validation  | Pages | Meaning                                                                      |
| :--------------------------------- | :------------- | :---------- | ----: | :--------------------------------------------------------------------------- |
| Excluded by `'noindex'` tag        | Website        | Not Started |     1 | Expected for intentional `noindex` routes (`/gift`, `/404`, `/keeper/login`) |
| Crawled - currently not indexed    | Google systems | Started     |     5 | Googlebot fetched & rendered 5 pages, then **rejected them for indexing**    |
| Discovered - currently not indexed | Google systems | Started     |     5 | Google found the remaining 5 sitemap URLs but **paused crawling**            |

Your [sitemap-0.xml](../../dist/client/sitemap-0.xml) lists all `10` public pages (`/`, `/about`, `/arts`, `/clips`, `/credits`, `/discography`, `/events`, `/messages`, `/privacy`, `/streaming`). Notice that `5 crawled + 5 discovered = 10`, plus `1` `noindex` URL = `11`.

**Why this happened:** Googlebot's Web Rendering Service (mobile-first Chromium) renders every URL in a **clean, stateless session** (empty `localStorage` and `sessionStorage`) and **never clicks interactive UI buttons**. Currently, it hits **two sequential full-screen blocking modals** across all 10 routes:

1. `<Splash />` ([Base.astro:193](../../src/layouts/Base.astro#L193), [Splash.astro](../../src/components/chrome/Splash.astro)) waits `2.82 s` and then **permanently locks 100% of the viewport** inside `role="dialog" aria-modal="true"` (`AQUA IRO ARCHIVE / PRESS START`) until clicked.
2. `<Tour />` ([Base.astro:203](../../src/layouts/Base.astro#L203), [Tour.tsx](../../src/components/chrome/Tour.tsx)) auto-launches a second full-screen spotlight overlay (`Welcome aboard ⚓`) whenever `!localStorage['aia:tour.done']`.

To Googlebot, **all 10 pages visually render as the exact same locked modal overlay**, hiding each page's `<h1>`, editorial copy, structured data context, and unique content underneath. That triggers near-duplicate / thin-interstitial rejection (`Crawled - currently not indexed`) and stops Google from crawling the remaining 5 URLs.

_(Bonus: removing the permanent `2.82 s` Splash block also fixes the **2.84 s** mobile load latency identified in [BACKEND-PERF-CDN-AUDIT.md](./BACKEND-PERF-CDN-AUDIT.md).)_

---

## Root-Cause Analysis

### 1. Permanent Full-Screen Splash Interstitial on Every Page (Critical Blocker)

- **Locations:** [src/layouts/Base.astro:193](../../src/layouts/Base.astro#L193), [src/components/chrome/Splash.astro:146-248](../../src/components/chrome/Splash.astro#L146-L248), [src/styles/components.css:1560-1572](../../src/styles/components.css#L1560-L1572)
- **Behavior for Googlebot / New Visitors:**
  - `sessionStorage` and `localStorage` are empty (`html[data-splash]` is unset; `full = true`).
  - `.splash` covers `position: fixed; inset: 0; z-index: var(--z-splash)`.
  - After `STUDIO_MS` (`600 ms`) + `MIN_MS` (`1600 ms`) + `240 ms` + `380 ms` = **`2,820 ms`**, `showTitle()` sets `title.hidden = false`, opens `<div class="splash__title" role="dialog" aria-modal="true">`, focuses `PRESS START`, and **never dismisses without a click/Enter/Esc**.
  - Because `<Splash />` is inside `Base.astro`, `/about`, `/streaming`, `/arts`, `/discography`, `/events`, `/clips`, and `/messages` all lock identically on `PRESS START`.

### 2. Auto-Launching Blocking Onboarding Tour (`Tour.tsx`)

- **Locations:** [src/layouts/Base.astro:203](../../src/layouts/Base.astro#L203), [src/components/chrome/Tour.tsx:1-90](../../src/components/chrome/Tour.tsx#L1-L90)
- **Behavior:** Whenever `localStorage['aia:tour.done']` is unset, closing or bypassing Splash immediately pops up a full-screen `.tour` spotlight scrim (`Welcome aboard ⚓`) across every page. Even if Splash auto-dismisses, `.tour` re-covers the rendered viewport unless converted to opt-in / non-blocking.

### 3. Bilingual Markup & `notranslate` Signals

- **Locations:** [src/layouts/Base.astro:114-118](../../src/layouts/Base.astro#L114-L118), [src/styles/base.css:162-164](../../src/styles/base.css#L162-L164)
- **Observation:**
  - Global `<html lang="ja" translate="no">` + `<meta name="google" content="notranslate" />` prevents Google from translating snippets or offering English/Japanese searchers localized previews.
  - Because Japanese text is visible by default (`data-lang="ja"`) while English spans (`[data-l="en"]`) are `display: none !important`, all URLs index primarily under Japanese UI labels while keeping English text hidden in CSS (`display: none`), which can weaken English query relevance unless handled intentionally.

### 4. Sitemap Metadata, Thin `/messages` Static Shell & Mobile Render Budget

- **No `<lastmod>` in sitemap:** [astro.config.ts:18-20](../../astro.config.ts#L18-L20) uses `@astrojs/sitemap` with default settings, emitting `<url><loc>...</loc></url>` with no `<lastmod>` hints, and GSC `Metadata.csv` reports `All known pages` (verify `https://aqua-iro-archive.vercel.app/sitemap-index.xml` is submitted in GSC → Sitemaps).
- **Thin static HTML on `/messages`:** [src/pages/messages.astro](../../src/pages/messages.astro) renders `<BoardApp client:load />` plus a 2-line `<noscript>` message; notes are fetched asynchronously via `/api/messages` (which correctly carries `X-Robots-Tag: noindex`). Adding richer static descriptive context (e.g., archive rules, what the Yosegaki board represents, and static guidelines) helps `/messages` stand on its own text content.
- **Heavy mobile payloads:** As audited in [BACKEND-PERF-CDN-AUDIT.md](./BACKEND-PERF-CDN-AUDIT.md), `/streaming` (`511.6 KB` HTML), `/arts` (`393.6 KB` HTML), and `/fonts/jp.css` (`273.6 KB` / `359` `.woff2` requests) tax Googlebot's mobile render budget.
- **Cold `.vercel.app` subdomain authority:** Shared `.vercel.app` domains receive conservative crawl & quality thresholds until genuine external links (e.g., from `moekoworks.vercel.app` and GitHub) point to the site.

> **Important Anti-Pattern Warning — Never Cloak for Bots:** Do **not** conditionally hide `<Splash />` or `<Tour />` based on `navigator.userAgent` (`Googlebot`). Showing content to Googlebot that human first-time visitors cannot see violates Google Search Spam Policies (cloaking) and risks manual de-indexing. Fix the initial arrival experience for **all** users.

---

## UX Decisions Required Before Implementation

1. **Splash Screen Behavior (`Base.astro`, `Splash.astro`):**
   - **Option A (Recommended):** Keep `<Splash />` **only on Home (`/`)**, make initial load auto-dismiss cleanly (`< 700 ms`, **no permanent `PRESS START` gate** locking `/`), and keep the full cinematic `Studio → Harbour → PRESS START` title screen available on demand via **`Help → Replay intro / tour`**. Inner chapter pages (`/about`, `/arts`, `/streaming`, etc.) load content immediately with zero Splash.
   - **Option B:** Remove auto-running `<Splash />` from first arrival altogether (even on `/`) and launch it strictly via **`Help → Replay intro / tour`**.
2. **Onboarding Tour (`Tour.tsx`):**
   - **Option A (Recommended):** Replace automatic full-screen `.tour` popup on fresh sessions with a small, non-blocking dismissible prompt pill in the corner (`"First visit? Take a 30s tour"`) or launch purely from **`Help → Tour`**.
   - **Option B:** Trigger `.tour` strictly on demand from **`Help → Replay the tour`**.

---

## Phased Implementation Plan

### Phase 1 — Unblock First-Visit & Googlebot Rendering (Highest Priority)

1. **Restrict & Unblock `<Splash />` ([Base.astro](../../src/layouts/Base.astro), [Splash.astro](../../src/components/chrome/Splash.astro)):**
   - Render `<Splash />` only when `chapter === 'home'` (or only mount its dialog markup on Home / `aia:replay=1`), so all 9 chapter/utility routes (`/about`, `/arts`, `/clips`, `/discography`, `/streaming`, `/events`, `/messages`, `/credits`, `/privacy`) immediately expose their `<h1>` and full page content with zero full-screen overlay and zero eager Splash image downloads.
   - On `/`, replace the permanent `PRESS START` block on first load with an auto-completing brief transition (`<= 600–700 ms`, auto-calling `leave()` without waiting for a button click) while keeping `PRESS START` title-screen playback intact whenever `sessionStorage.getItem('aia:replay') === '1'` is triggered from `Help`.
2. **Make Onboarding Tour Non-Blocking ([Tour.tsx](../../src/components/chrome/Tour.tsx)):**
   - Remove the automatic `client:idle` full-screen `.tour` modal launch on fresh `localStorage` sessions, replacing it with either opt-in `Help → Replay the tour` or a compact, non-modal corner invitation chip (`role="status"`, never `aria-modal="true"` or full-screen scrim on initial page load).
3. **Update E2E Specs ([tests/e2e/chrome.spec.ts](../../tests/e2e/chrome.spec.ts#L62-L155)):**
   - Update `first visit shows the splash` (which currently tests `/about` assuming Splash runs there) and `first-ever visit ends on the title screen` to test `/` non-blocking arrival + `Help → Replay` full title-screen playback cleanly.

### Phase 2 — Sitemap, Crawl Metadata & Indexable Content Signals

1. **Add `<lastmod>` to Sitemap ([astro.config.ts](../../astro.config.ts#L18-L20)):**
   - Configure `@astrojs/sitemap`'s `serialize(item)` hook to include `lastmod: new Date().toISOString()` on build so search engines detect fresh deployments reliably.
2. **Refine Translation & Language Metadata ([Base.astro](../../src/layouts/Base.astro#L114-L143)):**
   - Review whether `<html translate="no">` and `<meta name="google" content="notranslate" />` should remain global or be scoped specifically to brand/UI elements (`class="notranslate"` on hero titles, proper nouns, and interactive controls), allowing Google Translate and search snippets to serve wider queries safely.
   - Confirm every page in `sitemap-0.xml` renders unique `<title>`, `<meta name="description">`, `<link rel="canonical">`, `og:*` metadata, and JSON-LD `@graph` cleanly.
3. **Enrich Static Shell Copy on `/messages` ([src/pages/messages.astro](../../src/pages/messages.astro)):**
   - Add concise static bilingual introduction & Yosegaki guidelines above/below the board container so `/messages` has substantial, unique indexable text even before `BoardApp` fetches live notes.

### Phase 3 — Mobile Googlebot Render Budget (Cross-Reference Performance Plan)

Align with the frontend optimization items documented in [BACKEND-PERF-CDN-PLAN.md](./BACKEND-PERF-CDN-PLAN.md) Phases 1–2 (subject to your approval):

- Reduce `/streaming` initial HTML (`511.6 KB`) and optimize `/fonts/jp.css` (`273.6 KB` / `359` `.woff2` slices) so Googlebot's mobile Chromium render finishes fast without hitting per-page resource caps.
- Stop eager preloading of all 5 hidden Home hero outfits (`354 KB`) at `2.5 s`.

### Phase 4 — Post-Deploy Google Search Console Recovery Playbook

Execute in order after deploying Phases 1–2 to `aqua-iro-archive.vercel.app`:

1. **Verify `sitemap-index.xml` Submission:** In GSC → **Sitemaps**, submit `https://aqua-iro-archive.vercel.app/sitemap-index.xml` (Status should show `Success` and `10` discovered URLs).
2. **Confirm the 1 `noindex` Exclusion:** Inspect the `Excluded by 'noindex' tag` item in GSC Pages report to confirm it is only `/gift` or `/keeper/login` (not a content page).
3. **Run Live URL Inspection (`Test Live URL`):**
   - Inspect `https://aqua-iro-archive.vercel.app/` and `https://aqua-iro-archive.vercel.app/about`, then click **Test Live URL → View Tested Page**.
   - Check the **Screenshot** tab and **HTML** tab: verify the hero `<h1>Aqua Iro Archive</h1>` / page content is **100% visible** with zero `PRESS START` or `.tour` modal covering it.
4. **Trigger Re-Crawling & Validation:**
   - Click **Request Indexing** on `/` and top chapter pages (`/about`, `/discography`, `/streaming`, `/arts`, `/events`, `/clips`).
   - Open both `Crawled - currently not indexed` and `Discovered - currently not indexed` issues in GSC and click **Validate Fix**.
5. **Strengthen External Discovery Signals:**
   - Ensure `https://aqua-iro-archive.vercel.app/` is linked with descriptive anchor text from your main portfolio (`https://moekoworks.vercel.app`), the GitHub README/repo website field, and social profiles (new `.vercel.app` sites typically take 1–3 weeks after unblocking + initial backlinks to populate the index).

---

## Verification Criteria (Before Marking Complete)

1. `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd run contrast`, and `npm.cmd run build` pass with `0` errors.
2. Fresh headless Chromium load (clean `localStorage` & `sessionStorage`, zero clicks) on `/` and `/about`:
   - `<h1>` is visible (`isVisible() === true`) within `< 1 s` without dismissing any modal.
   - Zero `[role="dialog"][aria-modal="true"]` blocking elements open on initial load.
3. `dist/client/sitemap-0.xml` includes `<lastmod>` timestamps and lists all 10 indexable routes cleanly (excluding `/keeper`, `/api/`, `/gift`, `/404`).
4. Playwright desktop & mobile checks (`tests/e2e/pages.spec.ts`, `tests/e2e/chrome.spec.ts`) pass with the updated non-blocking Splash/Tour behavior.
