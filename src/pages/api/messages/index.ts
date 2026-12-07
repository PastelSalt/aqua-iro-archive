/** GET /api/messages (EXECUTIONPLAN §12.3): edge-cached list. Never reads cookies, never returns hashes or held notes. */
import type { APIRoute } from 'astro';
import { db } from '../../../server/db/http';
import { listNotes, boardCounts } from '../../../server/board/list';
import { getSettings } from '../../../server/settings';
import { logError } from '../../../server/log';

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  const sort = url.searchParams.get('sort') === 'random' ? 'random' : 'new';
  const cursorRaw = url.searchParams.get('cursor');
  const cursor = cursorRaw && /^\d{1,9}$/.test(cursorRaw) ? Number(cursorRaw) : null;
  const seed = Math.min(10, Math.max(1, Number(url.searchParams.get('seed')) || 1));
  const limit = Math.min(200, Math.max(1, Number(url.searchParams.get('limit')) || 30));
  const database = db();
  try {
    const [page, counts, settings] = await Promise.all([
      listNotes(database, { sort, cursor, seed, limit }),
      cursor === null ? boardCounts(database) : Promise.resolve(null),
      getSettings(database),
    ]);
    const cacheS = settings.board_cache_s;
    const cacheControl =
      cacheS > 0
        ? `public, max-age=0, s-maxage=${cacheS}, stale-while-revalidate=${Math.max(60, cacheS * 5)}`
        : 'no-store';
    return new Response(JSON.stringify({ ...page, ...(counts ?? {}), paused: settings.posting_paused }), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': cacheControl,
        'X-Robots-Tag': 'noindex',
      },
    });
  } catch (e) {
    await logError(database, 'api/messages', e);
    return new Response(JSON.stringify({ error: 'unavailable' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }
};
