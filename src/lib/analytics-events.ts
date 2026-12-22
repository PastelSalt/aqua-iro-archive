/**
 * Shared allowlist of site analytics events and their properties (client tracker + server ingest validation).
 * The server stores only what is listed here: the roll-up keeps every `event.key=value` for good, so a value is a
 * fixed word, a content ID or a number, never text someone typed. A new event or property must be added here.
 */
import { CHAPTER_IDS } from './chapters';
import { STREAM_TAGS } from './streams/tags';

export const EVENT_NAMES = [
  'dock_nav',
  'sys_toggle',
  'log_open',
  'moment_open',
  'chapter_card',
  'embed_play',
  'bgm_play',
  'clip_open',
  'clip_filter',
  'song_play',
  'disco_tab',
  'disco_view',
  'stream_open',
  'stream_filter',
  'stream_search',
  'event_open',
  'art_open',
  'art_section',
  'talk_start',
  'talk_choice',
  'talk_end',
  'talk_goto',
  'talk_hide',
  'album_open',
  'note_post',
  'note_undo',
  'note_report',
  'board_sort',
  'board_more',
  'outbound',
  'help_open',
  'tour',
  'tour_replay',
  'outfit_pick',
  'time_open',
  'time_travel',
  'cwv',
  'not_found',
] as const;

export type EventName = (typeof EVENT_NAMES)[number];

export type PropValue = string | number | boolean;
/** The value to store, or undefined to drop the property. */
type Rule = (v: unknown) => PropValue | undefined;

const oneOf =
  (...list: readonly PropValue[]): Rule =>
  (v) =>
    list.includes(v as PropValue) ? (v as PropValue) : undefined;
const matching =
  (re: RegExp): Rule =>
  (v) =>
    typeof v === 'string' && re.test(v) ? v : undefined;
const count =
  (max: number): Rule =>
  (v) =>
    typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : undefined;
/** A content ID: a YouTube ID or a slug from src/content. */
const id = matching(/^[\w-]{1,40}$/);
const chapter = oneOf(...CHAPTER_IDS);
/** Comma-joined stream tags. The tracker cuts long values, so half a tag can end the list. */
const streamTags: Rule = (v) =>
  typeof v === 'string'
    ? v
        .split(',')
        .filter((t) => (STREAM_TAGS as readonly string[]).includes(t))
        .join(',')
    : undefined;
/**
 * A page path as this site's links write them. A 404 path is whatever was typed or pasted into the address bar, so
 * one with other characters (an email, encoded text) or a long run of digits is only counted, as "(other)".
 */
const sitePath: Rule = (v) => {
  if (typeof v !== 'string') return undefined;
  return /^\/[\w\-./]{0,59}$/.test(v) && !/(\d[-._/]?){7}/.test(v) ? v : '(other)';
};
/** 'visible' | 'held' | 'error:<code>', with Cloudflare's code after a failed bot check. */
const noteStatus = matching(
  /^(visible|held|error:(RATE|BOT|BOTCHECK|FILTER|LINK|PERSONAL|LENGTH|EMPTY|EMOJI|DUPLICATE|PAUSED|NETWORK|INTERNAL)|error:BOTCHECK:(blocked|timeout|expired|error|\d{3,7}))$/,
);

/** Every property each event may carry. */
export const EVENT_PROPS: Record<EventName, Record<string, Rule>> = {
  dock_nav: { to: chapter, via: oneOf('click', 'key', 'talk') },
  sys_toggle: { what: oneOf('motion', 'lang', 'bgm'), value: oneOf('on', 'off', 'ja', 'en', true, false) },
  log_open: { tab: oneOf('backlog', 'album', 'credits', 'shortcuts') },
  moment_open: { id },
  chapter_card: { to: chapter },
  embed_play: { id, page: sitePath },
  bgm_play: { id },
  clip_open: { id, rank: matching(/^\d{1,3}$/) },
  clip_filter: { tag: oneOf('all', 'animated', 'gaming', 'collab', 'funny', 'emotional', 'music') },
  song_play: { id },
  disco_tab: { tab: oneOf('originals', 'units', 'covers-solo', 'covers-collab', 'releases') },
  disco_view: { mode: oneOf('grid', 'timeline') },
  stream_open: { id, year: matching(/^20\d\d$/) },
  stream_filter: {
    year: matching(/^(all|20\d\d)$/),
    tag: streamTags,
    sort: oneOf('date-desc', 'date-asc', 'views', 'length'),
  },
  stream_search: { len: count(1000) }, // never the text
  event_open: { id },
  art_open: { id },
  art_section: {
    section: oneOf(
      'outfits',
      'key-visuals',
      'anniversary',
      'music',
      'collabs',
      'designer',
      'concept',
      '3d',
      'aquarium',
    ),
  },
  talk_start: { conv: id },
  talk_choice: { conv: id, choice: id },
  talk_end: { conv: id },
  talk_goto: { to: chapter },
  talk_hide: {},
  album_open: { found: count(999), total: count(999) },
  note_post: { status: noteStatus },
  note_undo: {},
  note_report: { reason: oneOf('spam', 'hate', 'sexual', 'personal_info', 'impersonation', 'other') },
  board_sort: { mode: oneOf('new', 'random') },
  board_more: {},
  outbound: { host: matching(/^(?=.{1,60}$)[a-z0-9-]+(\.[a-z0-9-]+)+$/) },
  help_open: {},
  tour: { done: matching(/^(finish|skip@[a-z-]{2,20})$/) },
  tour_replay: {},
  outfit_pick: { outfit: matching(/^(random|\d{1,2})$/) },
  time_open: {},
  time_travel: {
    to: matching(/^(present|20\d\d-\d\d)$/),
    how: oneOf('scrub', 'onthisday', 'toast', 'badge'),
  },
  cwv: {
    name: oneOf('LCP', 'INP', 'CLS', 'FCP', 'TTFB'),
    rating: oneOf('good', 'needs-improvement', 'poor'),
    page: sitePath,
  },
  not_found: { path: sitePath },
};

/** The allowlisted properties of one event, or null when none are left. */
export function cleanProps(event: string, raw: unknown): Record<string, PropValue> | null {
  if (!raw || typeof raw !== 'object' || !Object.hasOwn(EVENT_PROPS, event)) return null;
  const out: Record<string, PropValue> = {};
  for (const [key, rule] of Object.entries(EVENT_PROPS[event as EventName])) {
    const v = rule((raw as Record<string, unknown>)[key]);
    if (v !== undefined) out[key] = v;
  }
  return Object.keys(out).length ? out : null;
}
