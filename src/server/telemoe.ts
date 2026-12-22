/**
 * TeleMoe (github.com/PastelSalt/telemoe), recording beside the site's own analytics (./analytics.ts) while the two are
 * compared. It writes only its own telemoe_* tables. Events are listed in telemoe.catalogue.json.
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
  // signed in to the Keeper: not counted, as in /api/hi
  exclude: (headers) => /aia-keeper\.session_token=/.test(headers.get('cookie') ?? ''),
  authorize: async (request) => {
    if (import.meta.env.DEV && keeperPreview()) return true;
    const session = await auth().api.getSession({ headers: request.headers });
    return Boolean((session?.user as { twoFactorEnabled?: boolean | null } | undefined)?.twoFactorEnabled);
  },
});
