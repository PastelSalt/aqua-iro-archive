/** Lightweight uptime & optional DB connectivity probe (no Better Auth import). */
import type { APIRoute } from 'astro';
import { sql } from 'drizzle-orm';
import { isCronAuthorized } from '../../server/cron-auth';
import { db } from '../../server/db/http';

export const prerender = false;

export const GET: APIRoute = async ({ url, request }) => {
  const ts = new Date().toISOString();
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  if (url.searchParams.get('db') !== '1') {
    return new Response(JSON.stringify({ ok: true, ts }), { headers });
  }
  if (!isCronAuthorized(request.headers.get('authorization'))) {
    return new Response(JSON.stringify({ ok: false }), { status: 401, headers });
  }
  const t0 = performance.now();
  try {
    await db().execute(sql`SELECT 1`);
    return new Response(JSON.stringify({ ok: true, dbMs: Math.round(performance.now() - t0), ts }), {
      headers,
    });
  } catch {
    return new Response(JSON.stringify({ ok: false, ts }), { status: 503, headers });
  }
};
