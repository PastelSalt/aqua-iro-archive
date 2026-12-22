/**
 * TeleMoe (github.com/PastelSalt/telemoe): the site's visitor statistics, in its own telemoe_* tables. Events are
 * listed in telemoe.catalogue.json.
 */
import { createTeleMoe } from 'telemoe/server';
import catalogue from '../../telemoe.catalogue.json';
import { auth } from './auth';
import { db } from './db/http';
import { rows } from './db/types';
import { keeperPreview } from './dev/preview';
import { clientIp } from './ip';

type Client = { query(text: string, params: unknown[]): Promise<unknown> };

// a build where Vercel doesn't expose VERCEL_ENV is the live site, not a developer's machine
const environment =
  (['production', 'preview', 'development'] as const).find((e) => e === process.env.VERCEL_ENV) ??
  (import.meta.env.DEV ? 'development' : 'production');

export const telemoe = createTeleMoe({
  catalogue,
  // the driver's own parameterised query (Neon over HTTP; PGlite in tests and the Keeper preview)
  query: async (text, params) =>
    rows<Record<string, unknown>>(await (db() as unknown as { $client: Client }).$client.query(text, params)),
  timeZone: 'Asia/Manila',
  environment,
  visitors: true,
  clientIp: (headers) => clientIp(headers),
  country: (headers) => headers.get('x-vercel-ip-country'),
  // signed in to the Keeper: not counted
  exclude: (headers) => /aia-keeper\.session_token=/.test(headers.get('cookie') ?? ''),
  authorize: async (request) => {
    if (import.meta.env.DEV && keeperPreview()) return true;
    const session = await auth().api.getSession({ headers: request.headers });
    return Boolean((session?.user as { twoFactorEnabled?: boolean | null } | undefined)?.twoFactorEnabled);
  },
});

export const RANGE_DAYS = { today: 1, '7d': 7, '30d': 30, '90d': 90, '1y': 365 } as const;
export type RangeId = keyof typeof RANGE_DAYS;
export const rangeOf = (v: string | null | undefined, fallback: RangeId): RangeId =>
  v && v in RANGE_DAYS ? (v as RangeId) : fallback;

/** The totals of `days` days in the keeper's time zone, ending `ago` days back (0 = today). */
export function summaryOf(days: number, ago = 0) {
  // Asia/Manila is UTC+8 all year
  const day = (back: number) =>
    new Date(Date.now() + 8 * 3600_000 - back * 86_400_000).toISOString().slice(0, 10);
  return telemoe.summary({ from: day(ago + days - 1), to: day(ago) });
}
