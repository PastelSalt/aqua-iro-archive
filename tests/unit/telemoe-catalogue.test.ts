/** TeleMoe stores only what telemoe.catalogue.json allows: everything the pages can send has to be listed there. */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
// TeleMoe's own rule for what is kept; the package does not export it, so it is read from the installed files
import { checkProps, parseCatalogue } from '../../node_modules/telemoe/dist/protocol/catalogue.js';
import { REPORT_REASONS } from '../../src/server/board/report';
import { ERRORS } from '../../src/components/board/shared';
import { BGM_TRACKS } from '../../src/components/chrome/BgmCapsule';
import { ART_SECTIONS, CLIP_TAGS } from '../../src/content.config';
import { forTeleMoe } from '../../src/lib/analytics';
import { CHAPTER_IDS } from '../../src/lib/chapters';
import catalogue from '../../telemoe.catalogue.json';
import streams from '../../src/content/streams/streams.json';

const { events } = parseCatalogue(catalogue);
/** Each `[event, props]` must come through exactly as the page sends it. */
const allKept = (cases: [string, Record<string, unknown>][]) => {
  for (const [t, x] of cases) {
    const sent = forTeleMoe(x as Record<string, string | number | boolean>);
    expect.soft(checkProps(events[t]!, sent), `${t} ${JSON.stringify(x)}`).toEqual(sent);
  }
};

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
