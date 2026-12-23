/** TeleMoe as this site sets it up: every event the pages send, who is not counted, who may read the numbers. */
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sql } from 'drizzle-orm';
import { freshDb } from './helpers';
import catalogue from '../../telemoe.catalogue.json';
import { EVENT_NAMES, type EventName } from '../../src/lib/analytics-events';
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
const stored = async () =>
  rows<Record<string, unknown>>(await db.execute(sql`select * from telemoe_events order by id`));

/** One value for every property in the catalogue. */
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
  board_more: { page: 2 },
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

describe('TeleMoe on this site', () => {
  it('keeps every event and property the pages send', async () => {
    const events = catalogue.events as Record<string, { props?: object }>;
    expect(Object.keys(SAMPLES).sort()).toEqual([...EVENT_NAMES].sort());
    expect(Object.keys(events).sort()).toEqual([...EVENT_NAMES].sort());
    for (const name of EVENT_NAMES)
      expect(Object.keys(SAMPLES[name]).sort()).toEqual(Object.keys(events[name]!.props ?? {}).sort());
    for (let i = 0; i < EVENT_NAMES.length; i += 20)
      await send(
        EVENT_NAMES.slice(i, i + 20).map((name) => ({
          name,
          location: '/',
          props: forTeleMoe(SAMPLES[name]),
        })),
      );
    const list = await stored();
    expect(list.map((r) => r.name)).toEqual([...EVENT_NAMES]);
    for (const row of list) {
      const sent = forTeleMoe(SAMPLES[row.name as EventName]);
      expect([row.name, row.props]).toEqual([row.name, Object.keys(sent).length ? sent : null]);
    }
  });

  it('drops free text and properties the event does not list', async () => {
    await send([
      { name: 'outbound', location: '/', props: { host: 'not a host', extra: 'x' } },
      { name: 'stream_search', location: '/streaming', props: { q: 'my secret words', len: 15 } },
    ]);
    expect((await stored()).map((r) => r.props)).toEqual([null, { len: 15 }]);
  });

  it('does not keep a long number typed into an address', async () => {
    await send([
      { name: 'not_found', location: '/', props: { path: '/call/0917-123-4567' } },
      { name: 'cwv', location: '/', props: { name: 'LCP', rating: 'good', page: '/order/1234567890' } },
      { name: 'not_found', location: '/', props: { path: '/events/2021' } },
    ]);
    expect((await stored()).map((r) => r.props)).toEqual([
      null,
      { name: 'LCP', rating: 'good' },
      { path: '/events/2021' },
    ]);
  });

  it('records a visit with a daily visitor code', async () => {
    await send([{ name: 'view', location: '/streaming/' }]);
    const [row] = await stored();
    expect(row).toMatchObject({
      app: 'aqua-iro-archive',
      location: '/streaming',
      country: 'JP',
      browser: 'Safari',
    });
    expect(row!.visitor).toMatch(/^[0-9a-f]{32}$/);
  });

  it('does not count the keeper', async () => {
    const answer = await send([{ name: 'view', location: '/' }], {
      cookie: '__Secure-aia-keeper.session_token=ok',
    });
    expect(answer).toBe('dropped:excluded');
    expect(await stored()).toEqual([]);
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

it('the address the pages send to records a view', async () => {
  const { ALL: hi } = await import('../../src/pages/api/hi');
  const request = new Request(`https://${HOST}/api/hi`, {
    method: 'POST',
    headers: { host: HOST, origin: `https://${HOST}`, 'user-agent': UA, 'x-real-ip': '203.0.113.8' },
    body: JSON.stringify({ v: 1, session: 'b'.repeat(32), events: [{ name: 'view', location: '/about' }] }),
  });
  const response = (await hi({ request } as Parameters<typeof hi>[0])) as Response;
  expect(response.headers.get('x-telemoe')).toBe('ok:1');
});
