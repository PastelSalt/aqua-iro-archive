/** GET /api/admin/stats: the dashboard's notes-and-reports chart, the last 30 days. Admin only. */
import type { APIRoute } from 'astro';
import { dbTx } from '../../../server/db/pool';
import { boardStats } from '../../../server/board/moderation';

export const prerender = false;

export const GET: APIRoute = async ({ locals }) => {
  if (!locals.admin) return new Response('Unauthorized', { status: 401 });
  return Response.json({ board: await boardStats(dbTx() as never, 30) });
};
