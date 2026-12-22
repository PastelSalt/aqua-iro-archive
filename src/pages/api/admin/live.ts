/** GET /api/admin/live: visits that sent anything in the last 5 minutes, for the Keeper's top bar. Admin only. */
import type { APIRoute } from 'astro';
import { summaryOf } from '../../../server/telemoe';

export const prerender = false;

export const GET: APIRoute = async ({ locals }) => {
  if (!locals.admin) return new Response('Unauthorized', { status: 401 });
  const active = await summaryOf(1)
    .then((s) => s.activeNow)
    .catch(() => null);
  return Response.json({ active });
};
