/** Shared types, sticky-note styling palette, error copy, and local storage helpers for Crew Board UIs. */
import { lang } from '../../lib/prefs';
import { KEYS, read } from '../../lib/storage';

export type Note = {
  id: string;
  crewNo: number;
  status: 'visible' | 'under_review' | 'held';
  body: string | null;
  createdAt: string;
  mine?: boolean;
  pending?: boolean;
};

export type Mine = {
  id: string;
  crewNo: number;
  undoToken: string;
  undoUntil: string;
  status: 'visible' | 'held';
  body: string;
  createdAt: string;
};

export const PAPERS = [
  'var(--note-pink)',
  'var(--note-mint)',
  'var(--note-cream)',
  'var(--note-lav)',
  'var(--note-sky)',
];
export const TILTS = [-1.6, 1.2, -0.6, 2];
export const HOLDERS = ['tape', 'tape--blue', 'tape--mint', 'pin'] as const;

export const ERRORS: Record<string, { ja: string; en: string }> = {
  RATE: {
    ja: 'たくさん貼ってくれてありがとう！少し休んでから、また来てね。',
    en: "You've pinned a lot today! Please rest a bit and come back later.",
  },
  BOT: {
    ja: 'ボットではないことを確認できませんでした。もう一度お試しください。',
    en: "We couldn't confirm you're not a bot — try again.",
  },
  BOTCHECK: {
    ja: 'ボット確認が終わりませんでした。広告・トラッカーブロッカーを使っている場合は challenges.cloudflare.com を許可して、もう一度お試しください。下書きは残してあります。',
    en: "The bot check couldn't finish. If you use an ad or tracker blocker, allow challenges.cloudflare.com and try again. Your draft is saved.",
  },
  FILTER: {
    ja: 'ボードに貼れない言葉が含まれています。やさしい言葉で書き直してね。',
    en: "This note has words the board can't accept. Please rephrase kindly.",
  },
  LINK: { ja: 'リンクは貼れません。', en: 'Links can’t be pinned.' },
  PERSONAL: {
    ja: '個人情報（メール・ID・電話番号）は書かないでね。',
    en: 'Please leave out personal info (emails, handles, phone numbers).',
  },
  LENGTH: { ja: '300文字までです。', en: 'Notes can be up to 300 characters.' },
  EMPTY: { ja: 'メッセージを書いてね。', en: 'Write a message first.' },
  EMOJI: { ja: '絵文字は20個までです。', en: 'Up to 20 emoji, please.' },
  DUPLICATE: { ja: '同じ寄せ書きがもう貼られています。', en: 'That note is already on the board.' },
  PAUSED: {
    ja: 'ボードは今日はお休みです。また来てね ⚓',
    en: 'The board is resting today. Please come back soon ⚓',
  },
  NETWORK: {
    ja: '送信できませんでした。下書きは残してあります。',
    en: "Couldn't send it. Your draft is saved.",
  },
  INTERNAL: {
    ja: 'エラーが起きました。少し待ってからもう一度どうぞ。',
    en: 'Something went wrong. Please try again in a moment.',
  },
};

export const noteStyle = (n: number) => ({
  paper: PAPERS[n % 5]!,
  tilt: TILTS[n % 4]!,
  holder: HOLDERS[n % 4]!,
});

export const pickL = (o: { ja: string; en: string }) => (lang.value === 'ja' ? o.ja : o.en);

export function readMine(): Mine[] {
  return read<Mine[]>(KEYS.boardMine, []).slice(-20);
}
