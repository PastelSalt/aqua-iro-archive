/** Build-time generator shared by /aqua-time.json and /on-this-day.json. */
import { getCollection } from 'astro:content';
import streamsFile from '../content/streams/streams.json';
import type { Index, Row } from './aquatime';

/** Collect and chronologically sort all dated archive rows at build time. */
export async function buildAquaTimeIndex(): Promise<Index> {
  const streams: Row[] = (
    streamsFile.streams as { id: string; date: string; title: string; durationSec: number }[]
  )
    .map((s) => ({ d: s.date, t: s.title.slice(0, 70), u: s.id, s: s.durationSec }))
    .sort((a, b) => a.d.localeCompare(b.d));

  const events: Row[] = (await getCollection('events'))
    .map((e) => ({
      d: e.data.date,
      t: e.data.title.ja ?? e.data.title.en ?? '',
      e: e.data.title.en ?? '',
      k: e.data.type,
    }))
    .sort((a, b) => a.d.localeCompare(b.d));

  const songColls = ['originals', 'units', 'coversSolo', 'coversCollab', 'releases'] as const;
  const songs: Row[] = (
    await Promise.all(
      songColls.map(async (c) =>
        (await getCollection(c)).map((s) => ({
          d: s.data.date,
          t: s.data.title,
          e: s.data.titleEn ?? '',
          u: s.data.youtube ?? '',
          c,
        })),
      ),
    )
  )
    .flat()
    .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s.d))
    .sort((a, b) => a.d.localeCompare(b.d));

  const arts: Row[] = (await getCollection('arts'))
    .filter((a) => a.data.date && /^\d{4}-\d{2}-\d{2}$/.test(a.data.date))
    .map((a) => ({
      d: a.data.date!,
      t: a.data.title.ja ?? a.data.title.en ?? '',
      e: a.data.title.en ?? '',
      u: a.id,
    }))
    .sort((a, b) => a.d.localeCompare(b.d));

  return { start: '2018-08-08', end: '2024-08-28', streams, events, songs, arts };
}
