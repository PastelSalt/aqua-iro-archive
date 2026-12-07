/**
 * Aqua Time date index (IMPROVEMENT-PLAN Part 2 A). Everything dated in the archive, re-indexed by day:
 * streams, timeline events, songs, art and outfits. Built at compile time and fetched when Aqua Time opens.
 */
import type { APIRoute } from 'astro';
import { buildAquaTimeIndex } from '../lib/aquatime-index';

export const GET: APIRoute = async () => {
  const index = await buildAquaTimeIndex();
  return new Response(JSON.stringify(index), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
