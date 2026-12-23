/**
 * The page side of TeleMoe (github.com/PastelSalt/telemoe): page views and `track`, sent to /api/hi
 * (src/server/telemoe.ts). Events are listed in telemoe.catalogue.json. Never send personal data or note text.
 *
 * Not counted: browsers signed in to the Keeper (the server sees its cookie), and browsers that opted out on
 * Keeper → My account (src/lib/analytics-optout.ts: nothing leaves the browser).
 * Debugging: open any page with `?debug-analytics` (or `?debug-analytics=off` to stop) and every batch sent is
 * logged to the console (level "Verbose"); the server's answer is the `x-telemoe` header in the Network tab.
 */
import { init, type Tracker } from 'telemoe/browser';
import { isOptedOut } from './analytics-optout';
import type { EventName } from './analytics-events';

export type { EventName };

type Props = Record<string, string | number | boolean | undefined>;

const DEBUG_KEY = 'aia-debug-analytics';
const browser = typeof window !== 'undefined';
const store = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string | null) => {
    try {
      if (v === null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch {
      /* private mode */
    }
  },
};
if (browser) {
  const q = new URLSearchParams(location.search).get('debug-analytics');
  if (q !== null) store.set(DEBUG_KEY, q === 'off' ? null : '1');
}
const debug = browser && store.get(DEBUG_KEY) === '1';
export const countingOn = () => !isOptedOut();

/** TeleMoe's event list has no property that is sometimes a word and sometimes true or false: send words. */
export const forTeleMoe = (props: Record<string, string | number | boolean>) =>
  Object.fromEntries(Object.entries(props).map(([k, v]) => [k, typeof v === 'boolean' ? String(v) : v]));

let tele: Tracker | null = null;

export function track(name: EventName, props: Props = {}): void {
  try {
    if (!browser || isOptedOut()) return;
    const x: Record<string, string | number | boolean> = {};
    for (const [k, v] of Object.entries(props))
      if (v !== undefined) x[k] = typeof v === 'string' ? v.slice(0, 60) : v;
    tele?.track(name, forTeleMoe(x));
  } catch {
    /* analytics must never break the page */
  }
}

if (browser) {
  // a page view on the first load and on every page change (ClientRouter fires astro:page-load for both)
  document.addEventListener('astro:page-load', () => {
    if (!isOptedOut()) tele?.view();
  });
  tele = init({ endpoint: '/api/hi', enabled: !isOptedOut(), debug });
}

/** Debounce helper for filter events (§16.2: stream_filter debounced 1 s). */
export function debounced<A extends unknown[]>(fn: (...a: A) => void, ms: number) {
  let t: ReturnType<typeof setTimeout> | undefined;
  return (...a: A) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
}
