/** Daily cron (EXECUTIONPLAN §12.7). Vercel sends `Authorization: Bearer $CRON_SECRET`. */
import type { APIRoute } from 'astro';
import { DISCORD_WEBHOOK_URL } from 'astro:env/server';
import { db } from '../../../server/db/http';
import { runCleanup, digestText } from '../../../server/board/cleanup';
import { sendAlert } from '../../../server/alerts';
import { isCronAuthorized } from '../../../server/cron-auth';
import { logError } from '../../../server/log';
import { summaryOf, telemoe } from '../../../server/telemoe';

export const prerender = false;

export const GET: APIRoute = async ({ request }) => {
  if (!isCronAuthorized(request.headers.get('authorization')))
    return new Response('Unauthorized', { status: 401 });
  try {
    const out = await runCleanup(db());
    // finished days → daily totals, even on a quiet day; a failure never blocks the board clean-up
    await telemoe.maintain().catch((e) => logError(db(), 'cron/telemoe-maintain', e));
    const yesterday = await summaryOf(1, 1)
      .then(({ totals }) => ({
        visitors: totals.visitors ?? 0,
        visits: totals.visits,
        pageviews: totals.views,
      }))
      .catch(() => null);
    await sendAlert(DISCORD_WEBHOOK_URL, digestText(out.counts, yesterday));
    if (out.resumed)
      await sendAlert(
        DISCORD_WEBHOOK_URL,
        '⚓ Newcomer hold switched off by the daily cleanup (24 h quiet, nothing held).',
      );
    return Response.json({ ok: true, counts: out.counts });
  } catch (e) {
    await logError(db(), 'cron/cleanup', e);
    await sendAlert(DISCORD_WEBHOOK_URL, `🛠 Cron cleanup failed: ${(e as Error).message}`);
    return Response.json({ ok: false }, { status: 500 });
  }
};
