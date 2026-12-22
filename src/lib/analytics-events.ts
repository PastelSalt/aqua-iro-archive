/**
 * The site's event names. What each event may carry is listed in telemoe.catalogue.json, which TeleMoe enforces:
 * a value is a fixed word, a content ID or a number, never text someone typed. A new event or property goes in
 * both.
 */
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
