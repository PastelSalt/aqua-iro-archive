/**
 * Compact per-month MM-DD map (<= 3 top highlights per day, ~10 KB raw / ~3 KB gz per month) used by the
 * passive "On this day" toast so first-visit pages avoid downloading the 131 KB /aqua-time.json index.
 */
import type { APIRoute, GetStaticPaths } from 'astro';
import type { OnThisDayItem } from '../../lib/aquatime';
import { buildAquaTimeIndex } from '../../lib/aquatime-index';

export const getStaticPaths: GetStaticPaths = () =>
  Array.from({ length: 12 }, (_, i) => ({ params: { month: String(i + 1).padStart(2, '0') } }));

export const GET: APIRoute = async ({ params }) => {
  const month = params.month!;
  const ix = await buildAquaTimeIndex();
  const order = { event: 0, song: 1, art: 2, stream: 3 } as const;
  const all: OnThisDayItem[] = [
    ...ix.events.map((r) => ({ ...r, kind: 'event' as const })),
    ...ix.songs.map((r) => ({ ...r, kind: 'song' as const })),
    ...ix.arts.map((r) => ({ ...r, kind: 'art' as const })),
    ...ix.streams.map((r) => ({ ...r, kind: 'stream' as const })),
  ];
  const byDay: Record<string, OnThisDayItem[]> = {};
  for (const item of all) {
    const md = item.d.slice(5);
    if (!md.startsWith(`${month}-`)) continue;
    (byDay[md] ??= []).push(item);
  }
  const compact: Record<string, OnThisDayItem[]> = {};
  for (const [md, list] of Object.entries(byDay)) {
    compact[md] = list.sort((a, b) => b.d.localeCompare(a.d) || order[a.kind] - order[b.kind]).slice(0, 3);
  }
  return new Response(JSON.stringify(compact), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
