/**
 * POST /api/hi (docs/plans/ANALYTICS-REBUILD-PLAN.md): the site's own cookieless analytics beacon. A neutral path on
 * purpose: tracker blockers drop requests to paths like /track or /collect before they reach us.
 *
 * Always answers 204 so tracking can never break a page, with an `X-Track` header saying what happened:
 * `ok:<n>; env=<environment>` (n events stored) or `dropped:<reason>`, so DevTools (or the ?debug-analytics console log) shows at
 * once why a visit didn't count. Not counted: bots, browsers signed in to the Keeper, browsers that opted out
 * (Keeper → My account), other sites and floods. The IP is only used for the daily-changing hash.
 */
import type { APIRoute } from 'astro';
import { db } from '../../server/db/http';
import {
  BOT_UA,
  insertEvents,
  ipHash,
  localDay,
  parseBeacon,
  saltFor,
  visitorHash,
} from '../../server/analytics';
import { clientIp } from '../../server/ip';

export const prerender = false;

const WINDOW_MS = 5 * 60_000;
const MAX_EVENTS_PER_WINDOW = 200; // per visitor IP per function instance (best effort)
const buckets = new Map<string, { start: number; count: number }>();
export const _resetHiBuckets = () => buckets.clear();
function overLimit(key: string, n: number) {
  const now = Date.now();
  if (buckets.size > 5000) for (const [k, b] of buckets) if (now - b.start > WINDOW_MS) buckets.delete(k);
  const b = buckets.get(key);
  if (!b || now - b.start > WINDOW_MS) {
    buckets.set(key, { start: now, count: n });
    return n > MAX_EVENTS_PER_WINDOW;
  }
  b.count += n;
  return b.count > MAX_EVENTS_PER_WINDOW;
}
export type Outcome = 'bot' | 'keeper' | 'optout' | 'origin' | 'body' | 'empty' | 'limit' | 'error';
const answer = (what: string) =>
  new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store', 'X-Track': what } });
const dropped = (why: Outcome) => answer(`dropped:${why}`);
const SITE_HOST = new URL(import.meta.env.SITE ?? 'https://aqua-iro-archive.vercel.app').host;
/**
 * Which traffic this is. Vercel's VERCEL_ENV when the function can see it; otherwise a request to the site's own
 * domain is production (without this fallback, a project that doesn't expose system variables to functions
 * stores every real visit as "development", which the Keeper hides).
 */
export function environmentOf(host: string, vercelEnv = process.env.VERCEL_ENV) {
  if (vercelEnv === 'production' || vercelEnv === 'preview') return vercelEnv;
  return host.split(':')[0] === SITE_HOST ? 'production' : 'development';
}
function sameHost(rawUrl: string | null, host: string): boolean {
  if (!rawUrl) return false;
  try {
    return new URL(rawUrl).host === host;
  } catch {
    return false; // "null" (sandboxed frames, file://) or junk
  }
}
function sameSite(request: Request, host: string) {
  const origin = request.headers.get('origin');
  if (origin) return sameHost(origin, host);
  // Older browsers may omit Origin on beacons, but still send Sec-Fetch-Site and/or same-origin Referer
  if (request.headers.get('sec-fetch-site') === 'same-origin') return true;
  return sameHost(request.headers.get('referer'), host);
}

export const POST: APIRoute = async ({ request, clientAddress }) => {
  try {
    const ua = request.headers.get('user-agent') ?? '';
    const cookies = request.headers.get('cookie') ?? '';
    const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? '';
    const env = environmentOf(host);
    if (!ua || BOT_UA.test(ua)) return dropped('bot');
    // signed in to the Keeper (better-auth session cookie, with or without the __Secure- prefix)
    if (/aia-keeper\.session_token=/.test(cookies)) return dropped('keeper');
    if (!sameSite(request, host)) return dropped('origin');
    const text = await request.text();
    if (text.length > 16 * 1024) return dropped('body');
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return dropped('body');
    }
    if ((body as { nt?: unknown } | null)?.nt === 1) return dropped('optout');
    const list = parseBeacon(body, {
      ua,
      visitorHash: '',
      country: request.headers.get('x-vercel-ip-country'),
      environment: env,
      ownHost: host.split(':')[0] ?? '',
    });
    if (!list.length) return answer(`dropped:empty; env=${env}`);
    const ip = clientIp(request.headers, clientAddress);
    const d = db();
    const salt = await saltFor(d, localDay());
    if (overLimit(ipHash(salt, ip), list.length)) return dropped('limit');
    const vh = visitorHash(salt, ip, ua);
    for (const row of list) row.visitorHash = vh;
    await insertEvents(d, list);
    return answer(`ok:${list.length}; env=${env}`);
  } catch (e) {
    console.error('[hi] error:', e);
    return dropped('error');
  }
};
