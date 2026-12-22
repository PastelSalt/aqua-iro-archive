/** TeleMoe records beside the site's own analytics: same events, same exclusions, its own tables only. */
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sql } from 'drizzle-orm';
import { freshDb } from './helpers';
import { EVENT_NAMES, EVENT_PROPS, cleanProps, type EventName } from '../../src/lib/analytics-events';
import { forTeleMoe } from '../../src/lib/analytics';
import { CHAPTER_IDS } from '../../src/lib/chapters';
import { rows, type DB } from '../../src/server/db/types';

let db: DB;
vi.mock('../../src/server/db/http', () => ({ db: () => db }));
vi.mock('../../src/server/auth', () => ({
  auth: () => ({
    api: {
      getSession: async ({ headers }: { headers: Headers }) => {
        const cookie = headers.get('cookie') ?? '';
        if (cookie.includes('token=ok')) return { user: { twoFactorEnabled: true } };
        if (cookie.includes('token=half')) return { user: { twoFactorEnabled: false } };
        return null;
      },
    },
  }),
}));
const { ALL } = await import('../../src/pages/api/t');

const HOST = 'aqua-iro-archive.vercel.app';
const UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1';
const call = (request: Request) => ALL({ request } as Parameters<typeof ALL>[0]) as Promise<Response>;

const send = async (events: object[], headers: Record<string, string> = {}) => {
  const res = await call(
    new Request(`https://${HOST}/api/t`, {
      method: 'POST',
      headers: {
        host: HOST,
        origin: `https://${HOST}`,
        'user-agent': UA,
        'x-real-ip': '203.0.113.7',
        'x-vercel-ip-country': 'JP',
        ...headers,
      },
      body: JSON.stringify({ v: 1, session: 'a'.repeat(32), context: { locale: 'ja' }, events }),
    }),
  );
  return res.headers.get('x-telemoe');
};
const stats = async (cookie = '') =>
  (await call(new Request(`https://${HOST}/api/t?stats&days=7`, { headers: { host: HOST, cookie } }))).status;
const stored = async (table: 'telemoe_events' | 'analytics_events') =>
  rows<Record<string, unknown>>(await db.execute(sql.raw(`select * from ${table} order by id`)));

/** One value for every property the old tracker allowlists. */
const SAMPLES: Record<EventName, Record<string, string | number | boolean>> = {
  dock_nav: { to: CHAPTER_IDS[1]!, via: 'talk' },
  sys_toggle: { what: 'motion', value: true },
  log_open: { tab: 'shortcuts' },
  moment_open: { id: 'moment-1' },
  chapter_card: { to: CHAPTER_IDS[0] },
  embed_play: { id: 'dQw4w9WgXcQ', page: '/clips/' },
  bgm_play: { id: 'track_2' },
  clip_open: { id: 'dQw4w9WgXcQ', rank: '12' },
  clip_filter: { tag: 'animated' },
  song_play: { id: 'song-a' },
  disco_tab: { tab: 'covers-collab' },
  disco_view: { mode: 'timeline' },
  stream_open: { id: 'abc123', year: '2020' },
  stream_filter: { year: 'all', tag: 'karaoke,3d', sort: 'date-asc' },
  stream_search: { len: 7 },
  event_open: { id: 'live-2021' },
  art_open: { id: 'kv-1' },
  art_section: { section: '3d' },
  talk_start: { conv: 'hello' },
  talk_choice: { conv: 'hello', choice: 'yes' },
  talk_end: { conv: 'hello' },
  talk_goto: { to: CHAPTER_IDS[2]! },
  talk_hide: {},
  album_open: { found: 3, total: 12 },
  note_post: { status: 'error:BOTCHECK:600010' },
  note_undo: {},
  note_report: { reason: 'personal_info' },
  board_sort: { mode: 'random' },
  board_more: {},
  outbound: { host: 'www.youtube.com' },
  help_open: {},
  tour: { done: 'skip@board-intro' },
  tour_replay: {},
  outfit_pick: { outfit: 'random' },
  time_open: {},
  time_travel: { to: '2020-08', how: 'onthisday' },
  cwv: { name: 'LCP', rating: 'needs-improvement', page: '(other)' },
  not_found: { path: '/nope' },
};

beforeEach(async () => {
  ({ db } = await freshDb());
});

describe('TeleMoe beside the old tracker', () => {
  it('accepts every event and property the old tracker records', async () => {
    expect(Object.keys(SAMPLES).sort()).toEqual([...EVENT_NAMES].sort());
    for (const name of EVENT_NAMES)
      expect(Object.keys(SAMPLES[name]).sort()).toEqual(Object.keys(EVENT_PROPS[name]).sort());
    for (let i = 0; i < EVENT_NAMES.length; i += 20)
      await send(
        EVENT_NAMES.slice(i, i + 20).map((name) => ({
          name,
          location: '/',
          props: forTeleMoe(SAMPLES[name]),
        })),
      );
    const list = await stored('telemoe_events');
    expect(list.map((r) => r.name)).toEqual([...EVENT_NAMES]);
    for (const row of list) {
      const old = cleanProps(row.name as string, SAMPLES[row.name as EventName]);
      expect([row.name, row.props]).toEqual([row.name, old && forTeleMoe(old)]);
    }
  });

  it('drops what the old tracker would not keep', async () => {
    await send([{ name: 'outbound', location: '/', props: { host: 'not a host', extra: 'x' } }]);
    expect((await stored('telemoe_events'))[0]?.props).toBeNull();
  });

  it('does not keep a long number typed into an address, as the old tracker does not', async () => {
    await send([
      { name: 'not_found', location: '/', props: { path: '/call/0917-123-4567' } },
      { name: 'cwv', location: '/', props: { name: 'LCP', rating: 'good', page: '/order/1234567890' } },
      { name: 'not_found', location: '/', props: { path: '/events/2021' } },
    ]);
    expect((await stored('telemoe_events')).map((r) => r.props)).toEqual([
      null,
      { name: 'LCP', rating: 'good' },
      { path: '/events/2021' },
    ]);
  });

  it('records a visit with a daily visitor code, in its own tables only', async () => {
    await send([{ name: 'view', location: '/streaming/' }]);
    const [row] = await stored('telemoe_events');
    expect(row).toMatchObject({
      app: 'aqua-iro-archive',
      location: '/streaming',
      country: 'JP',
      browser: 'Safari',
    });
    expect(row!.visitor).toMatch(/^[0-9a-f]{32}$/);
    expect(await stored('analytics_events')).toEqual([]);
  });

  it('does not count the keeper', async () => {
    const answer = await send([{ name: 'view', location: '/' }], {
      cookie: '__Secure-aia-keeper.session_token=ok',
    });
    expect(answer).toBe('dropped:excluded');
    expect(await stored('telemoe_events')).toEqual([]);
  });

  it('shows the numbers only to a keeper who passed two-factor', async () => {
    expect(await stats()).toBe(403);
    expect(await stats('aia-keeper.session_token=half')).toBe(403);
    expect(await stats('aia-keeper.session_token=ok')).toBe(200);
  });

  it('has an import rule for every old event', () => {
    const map = JSON.parse(readFileSync('telemoe.import.json', 'utf8'));
    expect(map.timeZone).toBe('Asia/Manila');
    expect(Object.keys(map.events).sort()).toEqual([...EVENT_NAMES].sort());
  });
});
