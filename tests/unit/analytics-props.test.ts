/** Event properties are allowlisted per event: what parseBeacon keeps is what the roll-up stores for good. */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { REPORT_REASONS } from '../../src/server/board/report';
import { ERRORS } from '../../src/components/board/shared';
import { BGM_TRACKS } from '../../src/components/chrome/BgmCapsule';
import { ART_SECTIONS, CLIP_TAGS } from '../../src/content.config';
import { CHAPTER_IDS } from '../../src/lib/chapters';
import { STREAM_TAGS } from '../../src/lib/streams/tags';
import { parseBeacon } from '../../src/server/analytics';
import streams from '../../src/content/streams/streams.json';

const ctx = { ua: 'UA', visitorHash: 'h', environment: 'production', ownHost: 'example.test' };
/** The properties the server keeps for one event. */
const kept = (t: string, x: Record<string, unknown>) =>
  parseBeacon({ v: 'visit-abcdef12', e: [{ t, p: '/', x }] }, ctx)[0]!.props;
/** Each `[event, props]` must come through exactly as sent. */
const allKept = (cases: [string, Record<string, unknown>][]) => {
  for (const [t, x] of cases) expect.soft(kept(t, x), `${t} ${JSON.stringify(x)}`).toEqual(x);
};

describe('properties are allowlisted per event', () => {
  it('never keeps what was typed into the stream search', () => {
    expect(kept('stream_search', { q: 'my secret words', len: 15 })).toEqual({ len: 15 });
  });

  it('drops properties the event does not declare', () => {
    expect(kept('talk_start', { conv: 'fav', name: 'someone', email: 'a@b.co' })).toEqual({ conv: 'fav' });
    expect(kept('note_undo', { note: 'text' })).toBeNull();
    expect(kept('page_view', { id: 'abc' })).toBeNull();
  });

  it.each([
    ['note_post', { status: 'error:the note said this' }],
    ['note_post', { status: 'error:BOTCHECK:call me on 0917 123 4567' }],
    ['note_post', { status: 'hello' }],
    ['note_report', { reason: 'because of @someone' }],
    ['stream_open', { id: 'a sentence, not an id', year: 'last year' }],
    ['art_open', { id: 'name@example.com' }],
    ['outbound', { host: 'not a host name' }],
    ['time_travel', { to: 'my birthday', how: 'typed' }],
    ['tour', { done: 'skip@ somewhere else' }],
    ['dock_nav', { to: 'elsewhere', via: 'magic' }],
    ['sys_toggle', { what: 'other', value: 'free text' }],
    ['album_open', { found: -1, total: 'many' }],
    ['stream_search', { len: 1.5 }],
  ] as [string, Record<string, unknown>][])('rejects free-form values on %s %o', (t, x) => {
    expect(kept(t, x)).toBeNull();
  });

  it('keeps only known stream tags, also when the list was cut at 60 characters', () => {
    expect(kept('stream_filter', { tag: 'apex,my-own-words,chat' })).toEqual({ tag: 'apex,chat' });
    expect(kept('stream_filter', { tag: 'apex,gradua' })).toEqual({ tag: 'apex' });
    const all = STREAM_TAGS.join(',');
    expect(kept('stream_filter', { tag: all })).toEqual({ tag: all });
  });

  it('keeps a 404 path only when it looks like a page address', () => {
    for (const path of ['/old-page', '/arts/outfit_maid.webp', '/clips/'])
      expect.soft(kept('not_found', { path })).toEqual({ path });
    for (const path of [
      '/someone@example.com',
      '/%E5%90%8D%E5%89%8D',
      '/call/09171234567',
      '/0917-123-4567',
      '/two words',
      'no-slash',
    ])
      expect.soft(kept('not_found', { path }), path).toEqual({ path: '(other)' });
  });

  it('treats the page sent with a measurement or a video the same way', () => {
    expect(kept('cwv', { name: 'LCP', rating: 'good', page: '/a@b.co' })).toEqual({
      name: 'LCP',
      rating: 'good',
      page: '(other)',
    });
    expect(kept('embed_play', { id: 'fDtUy1PTor0', page: '/a@b.co' })!.page).toBe('(other)');
  });
});

describe('everything the site sends still comes through', () => {
  it('note outcomes and report reasons', () => {
    allKept([
      ['note_post', { status: 'visible' }],
      ['note_post', { status: 'held' }],
      ...Object.keys(ERRORS).map((c): [string, object] => ['note_post', { status: `error:${c}` }]),
      ...['blocked', 'timeout', 'error', '110200', '600010'].map((c): [string, object] => [
        'note_post',
        { status: `error:BOTCHECK:${c}` },
      ]),
      ...REPORT_REASONS.map((reason): [string, object] => ['note_report', { reason }]),
    ] as [string, Record<string, unknown>][]);
  });

  it('chapters, filters, tabs and toggles', () => {
    allKept([
      ...CHAPTER_IDS.flatMap((to): [string, Record<string, unknown>][] => [
        ['dock_nav', { to, via: 'click' }],
        ['chapter_card', { to }],
        ['talk_goto', { to }],
      ]),
      ['dock_nav', { to: 'home', via: 'key' }],
      ['dock_nav', { to: 'home', via: 'talk' }],
      ...ART_SECTIONS.map((section): [string, Record<string, unknown>] => ['art_section', { section }]),
      ...['all', ...CLIP_TAGS].map((tag): [string, Record<string, unknown>] => ['clip_filter', { tag }]),
      ['stream_filter', { year: 'all', tag: '', sort: 'date-desc' }],
      ['stream_filter', { year: '2020', tag: 'apex,chat', sort: 'views' }],
      ['stream_filter', { sort: 'date-asc' }],
      ['stream_filter', { sort: 'length' }],
      ...['originals', 'units', 'covers-solo', 'covers-collab', 'releases'].map(
        (tab): [string, Record<string, unknown>] => ['disco_tab', { tab }],
      ),
      ['disco_view', { mode: 'grid' }],
      ['disco_view', { mode: 'timeline' }],
      ['board_sort', { mode: 'new' }],
      ['board_sort', { mode: 'random' }],
      ...['backlog', 'album', 'credits', 'shortcuts'].map((tab): [string, Record<string, unknown>] => [
        'log_open',
        { tab },
      ]),
      ['sys_toggle', { what: 'motion', value: 'on' }],
      ['sys_toggle', { what: 'motion', value: 'off' }],
      ['sys_toggle', { what: 'lang', value: 'ja' }],
      ['sys_toggle', { what: 'lang', value: 'en' }],
      ['sys_toggle', { what: 'bgm', value: true }],
      ['sys_toggle', { what: 'bgm', value: false }],
      ['album_open', { found: 0, total: 80 }],
      ['time_travel', { to: '2019-03', how: 'scrub' }],
      ['time_travel', { to: '2019-03', how: 'onthisday' }],
      ['time_travel', { to: '2019-03', how: 'toast' }],
      ['time_travel', { to: 'present', how: 'badge' }],
      ['tour', { done: 'finish' }],
      ['tour', { done: 'skip@talk-controls' }],
      ['outfit_pick', { outfit: 'random' }],
      ['outfit_pick', { outfit: '4' }],
      ['outbound', { host: 'www.youtube.com' }],
      ['cwv', { name: 'INP', rating: 'needs-improvement', page: '/streaming' }],
      ['cwv', { name: 'CLS', rating: 'poor', page: '/' }],
      ['stream_search', { len: 2 }],
    ]);
  });

  it('every content ID the pages can send', () => {
    const list = (path: string) => parse(readFileSync(path, 'utf8')) as { id: string }[];
    const ids = (path: string) => list(path).map((x) => x.id);
    const songs = readdirSync('src/content/songs').flatMap((f) => ids(`src/content/songs/${f}`));
    const talks = readdirSync('src/content/talk')
      .filter((f) => f.endsWith('.yaml'))
      .flatMap((f) => parse(readFileSync(`src/content/talk/${f}`, 'utf8')) as unknown[])
      .filter((c): c is { id: string; choices: { id: string }[] } => !!(c as { choices?: unknown }).choices);
    expect(songs.length).toBeGreaterThan(0);
    expect(talks.length).toBeGreaterThan(0);
    allKept([
      ...ids('src/content/arts/arts.yaml').map((id): [string, Record<string, unknown>] => [
        'art_open',
        { id },
      ]),
      ...ids('src/content/events/timeline.yaml').map((id): [string, Record<string, unknown>] => [
        'event_open',
        { id },
      ]),
      ...ids('src/content/clips/clips.yaml').flatMap((id): [string, Record<string, unknown>][] => [
        ['clip_open', { id, rank: '12' }],
        ['embed_play', { id, page: '/clips' }],
      ]),
      ...songs.map((id): [string, Record<string, unknown>] => ['song_play', { id }]),
      ...['beginning', 'theme', 'finale'].map((id): [string, Record<string, unknown>] => [
        'moment_open',
        { id },
      ]),
      ...streams.streams.map((s): [string, Record<string, unknown>] => [
        'stream_open',
        { id: s.id, year: String(s.year) },
      ]),
      ...BGM_TRACKS.map((b): [string, Record<string, unknown>] => ['bgm_play', { id: b.id }]),
      ...talks.flatMap((c): [string, Record<string, unknown>][] => [
        ['talk_start', { conv: c.id }],
        ['talk_end', { conv: c.id }],
        ...c.choices.map((h): [string, Record<string, unknown>] => [
          'talk_choice',
          { conv: c.id, choice: h.id },
        ]),
      ]),
    ]);
  });
});
