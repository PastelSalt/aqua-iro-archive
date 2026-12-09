/**
 * Compact Home Crew Board widget: shows the latest 4 notes and an inline message textarea that posts
 * directly to the board. Reuses shared board helpers, Turnstile mounting, and note card styles.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { actions } from 'astro:actions';
import { lang, motion } from '../../lib/prefs';
import { KEYS, read, write } from '../../lib/storage';
import { track } from '../../lib/analytics';
import { checkText, graphemeCount, LIMITS } from '../../lib/text/normalize';
import { jstDate } from '../../lib/format';
import { isTurnstileError, mountTurnstile, type Widget } from './turnstile';
import { ERRORS, noteStyle, pickL, readMine, type Mine, type Note } from './shared';
import { useLang } from '../../lib/useLang';

export default function HomeBoard({ siteKey }: { siteKey: string }) {
  const L = useLang();
  const say = (ja: string, en: string) => (L === 'ja' ? ja : en);

  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  const [nextNo, setNextNo] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [mine, setMine] = useState<Mine[]>([]);

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [tsArmed, setTsArmed] = useState(false);

  const ts = useRef<Widget | null>(null);
  const tsEl = useRef<HTMLDivElement>(null);
  const tsMount = useRef<Promise<Widget> | null>(null);

  async function loadLatest() {
    setLoading(true);
    setFailed(false);
    try {
      const res = await fetch('/api/messages?sort=new&limit=4', { credentials: 'omit' });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as {
        items: Note[];
        total?: number;
        nextCrewNo?: number;
        paused?: boolean;
      };
      setNotes(data.items.slice(0, 4));
      if (data.total != null) setTotal(data.total);
      if (data.nextCrewNo != null) setNextNo(data.nextCrewNo);
      if (data.paused != null) setPaused(!!data.paused);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setMine(readMine());
    setDraft(read<string>(KEYS.boardDraft, ''));
    void loadLatest();
  }, []);

  useEffect(() => {
    if (!tsArmed || paused) return;
    if (siteKey && tsEl.current && !tsMount.current) {
      tsMount.current = mountTurnstile(tsEl.current, siteKey, lang.value);
      tsMount.current.then((w) => (ts.current = w)).catch(() => undefined);
    }
  }, [tsArmed, paused, siteKey]);

  useEffect(() => {
    return () => {
      ts.current?.destroy();
      ts.current = null;
      tsMount.current = null;
    };
  }, []);

  const count = graphemeCount(draft);
  function onInput(v: string) {
    setDraft(v);
    setError(null);
    write(KEYS.boardDraft, v);
  }

  async function submit(e: Event) {
    e.preventDefault();
    if (sending) return;
    const check = checkText(draft);
    if (!check.ok) {
      setError(check.code);
      return;
    }
    setSending(true);
    setError(null);
    const tempId = `tmp-${Date.now()}`;
    const optimistic: Note = {
      id: tempId,
      crewNo: nextNo ?? 0,
      status: 'visible',
      body: check.text,
      createdAt: new Date().toISOString(),
      mine: true,
      pending: true,
    };
    setNotes((n) => [optimistic, ...n]);
    try {
      const widget = tsMount.current
        ? await tsMount.current.catch(() => {
            throw new Error('turnstile:blocked');
          })
        : null;
      const token = widget ? await widget.token() : '';
      const { data, error: err } = await actions.board.post({ body: draft, turnstileToken: token });
      ts.current?.reset();
      if (err || !data) {
        setNotes((n) => n.filter((x) => x.id !== tempId));
        const code = err?.message && ERRORS[err.message] ? err.message : err ? 'INTERNAL' : 'NETWORK';
        if (code === 'PAUSED') setPaused(true);
        setError(code);
        track('note_post', { status: `error:${code}` });
        return;
      }
      const m: Mine = {
        id: data.id,
        crewNo: data.crewNo,
        undoToken: data.undoToken,
        undoUntil: data.undoUntil,
        status: data.status,
        body: check.text,
        createdAt: data.createdAt,
      };
      const nextMine = [...readMine(), m].slice(-20);
      write(KEYS.boardMine, nextMine);
      setMine(nextMine);
      setNotes((n) =>
        n
          .map((x) =>
            x.id === tempId
              ? {
                  id: data.id,
                  crewNo: data.crewNo,
                  status: data.status,
                  body: check.text,
                  createdAt: data.createdAt,
                  mine: true,
                }
              : x,
          )
          .slice(0, 4),
      );
      setNextNo(data.crewNo + 1);
      if (data.status === 'visible') setTotal((t) => (t ?? 0) + 1);
      setDraft('');
      write(KEYS.boardDraft, '');
      setToast(
        data.status === 'held'
          ? say('ちょっとだけ確認してから貼られます ⚓', 'Waiting for a quick check ⚓')
          : say(`クルー #${data.crewNo} として貼りました ⚓`, `Pinned as Aqua Crew #${data.crewNo} ⚓`),
      );
      setTimeout(() => setToast(null), 4000);
      track('note_post', { status: data.status });
    } catch (e) {
      setNotes((n) => n.filter((x) => x.id !== tempId));
      const bot = isTurnstileError(e);
      setError(bot ? 'BOTCHECK' : 'NETWORK');
      track('note_post', {
        status: bot ? `error:BOTCHECK:${(e as Error).message.slice('turnstile:'.length)}` : 'error:NETWORK',
      });
    } finally {
      setSending(false);
    }
  }

  async function undo(m: Mine) {
    const { error: err } = await actions.board.undo({ messageId: m.id, undoToken: m.undoToken });
    const rest = readMine().filter((x) => x.id !== m.id);
    write(KEYS.boardMine, rest);
    setMine(rest);
    if (err) {
      setToast(say('取り消せる時間（10分）を過ぎました。', 'The 10-minute undo window has passed.'));
      setTimeout(() => setToast(null), 4000);
      return;
    }
    if (m.status === 'visible') setTotal((t) => Math.max(0, (t ?? 1) - 1));
    setDraft(m.body);
    write(KEYS.boardDraft, m.body);
    track('note_undo');
    void loadLatest();
  }

  const heldMine = mine
    .filter((m) => m.status === 'held' && !notes.some((n) => n.id === m.id))
    .map<Note>((m) => ({
      id: m.id,
      crewNo: m.crewNo,
      status: 'held',
      body: m.body,
      createdAt: m.createdAt,
      mine: true,
    }));
  const shown = (heldMine.length ? [...heldMine, ...notes] : notes).slice(0, 4);
  const now = Date.now();
  const undoable = new Map(mine.filter((m) => new Date(m.undoUntil).getTime() > now).map((m) => [m.id, m]));
  const preview = nextNo ?? (total != null ? total + 1 : null);

  return (
    <section class="board home-board" aria-labelledby="home-board-title">
      <div class="board__head home-board__head">
        <div class="board__title-wrap">
          <h2 id="home-board-title" class="ribbon">
            <svg class="icon" aria-hidden="true">
              <use href="#i-anchor" />
            </svg>
            CREW BOARD <small lang="ja">寄せ書きボード</small>
          </h2>
          <span class="board__total">
            {total != null && (
              <>
                <b>{total.toLocaleString('en-US')}</b> {say('枚の寄せ書き', 'NOTES PINNED')}
              </>
            )}
          </span>
        </div>

        <a class="btn btn--ghost home-board__all" href="/messages">
          {say('すべて見る →', 'View all notes →')}
        </a>
      </div>

      {toast && (
        <p class="toast" role="status">
          {toast}
        </p>
      )}

      {loading && shown.length === 0 && !failed && (
        <p class="home-board__status" role="status">
          {say('最新の寄せ書きを読み込み中…', 'Loading latest notes…')}
        </p>
      )}

      {failed && shown.length === 0 && (
        <p class="home-board__status" role="status">
          {say('寄せ書きの読み込みに失敗しました。', "Couldn't load the latest notes right now.")}{' '}
          <a href="/messages">{say('ボードを開く →', 'Open board →')}</a>
        </p>
      )}

      {shown.length > 0 && (
        <div class="home-board__grid" aria-busy={loading ? 'true' : 'false'} aria-live="off">
          {shown.map((n) => {
            const st = noteStyle(n.crewNo);
            const u = undoable.get(n.id);
            if (n.status === 'under_review') {
              return (
                <article
                  key={n.id}
                  class="note note--rest"
                  style={`--tilt:${st.tilt}deg`}
                  aria-labelledby={`hb-${n.id}`}
                >
                  <h3 class="note__who" id={`hb-${n.id}`}>
                    Aqua Crew #{n.crewNo}
                    <em lang="ja">あくあクルー</em>
                  </h3>
                  <p>
                    {say(
                      'この寄せ書きは、アーカイブの管理人が確認するまでお休み中です。⚓',
                      'This note is resting while the archive keeper takes a look. ⚓',
                    )}
                  </p>
                  <div class="note__foot">
                    <span>UNDER REVIEW</span>
                  </div>
                </article>
              );
            }
            return (
              <article
                key={n.id}
                class={`note note--wall${n.pending ? ' is-pending' : ''}${n.mine ? ' is-mine' : ''}${n.status === 'held' ? ' is-held' : ''}${n.mine && motion.value === 'on' ? ' thunk' : ''}`}
                style={`--note-bg:${st.paper};--tilt:${st.tilt}deg`}
                aria-labelledby={`hb-${n.id}`}
              >
                {st.holder === 'pin' ? (
                  <svg class="pin" aria-hidden="true">
                    <use href="#i-pin" />
                  </svg>
                ) : (
                  <span class={`tape ${st.holder === 'tape' ? '' : st.holder}`} aria-hidden="true" />
                )}
                <h3 class="note__who" id={`hb-${n.id}`}>
                  Aqua Crew #{n.pending ? '…' : n.crewNo}
                  <em lang="ja">あくあクルー</em>
                </h3>
                <p class="note__body home-board__body">{n.body}</p>
                {n.status === 'held' && (
                  <p class="note__held">{say('確認中（あなたのみ）', 'Pending check (only you)')}</p>
                )}
                <div class="note__foot">
                  <time dateTime={n.createdAt}>{jstDate(n.createdAt)}</time>
                  {u && (
                    <button type="button" class="chip note__undo" onClick={() => void undo(u)}>
                      {say('取り消す', 'Undo')}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {paused ? (
        <div class="card home-board__resting" role="status">
          <p class="maru">
            {say(
              'ボードは今日はお休みです。また来てね ⚓',
              'The board is resting today. Please come back soon ⚓',
            )}
          </p>
        </div>
      ) : (
        <form
          class="board-composer is-expanded home-board__compose"
          onSubmit={submit}
          noValidate
          aria-labelledby="home-compose-title"
        >
          <div class="board-composer__top">
            <span class="board-composer__badge" id="home-compose-title" aria-live="polite">
              <svg class="icon" aria-hidden="true">
                <use href="#i-anchor" />
              </svg>
              あくあクルー <em>AQUA CREW #{preview != null ? preview.toLocaleString('en-US') : '…'}</em>
            </span>
            <span class="board-composer__hint">
              {say('登録不要 · 匿名でボードに貼れます', 'No account needed · Anonymous crew #')}
            </span>
          </div>

          <label class="sr-only" for="home-note-body">
            {say('あくあへのメッセージ', 'Your message for Aqua')}
          </label>
          <textarea
            id="home-note-body"
            class="board-composer__ta"
            rows={3}
            value={draft}
            onFocus={() => setTsArmed(true)}
            onInput={(e) => {
              if (!tsArmed) setTsArmed(true);
              onInput((e.target as HTMLTextAreaElement).value);
            }}
            placeholder={say('あくたんへ、届けたい言葉を書いてね…', 'Write a message for Akutan…')}
            aria-describedby={
              error ? 'home-note-count home-note-rules home-note-error' : 'home-note-count home-note-rules'
            }
            aria-invalid={error ? 'true' : undefined}
            maxLength={1200}
          />

          <div class="compose__row">
            <span class={`compose__count${count > LIMITS.maxLen ? ' is-over' : ''}`} id="home-note-count">
              <b>{count}</b> / {LIMITS.maxLen}
            </span>
            <button
              type="submit"
              class="btn btn--primary"
              disabled={sending || count === 0 || count > LIMITS.maxLen}
            >
              {sending ? say('貼っています…', 'Pinning…') : say('貼る', 'Pin it')}
              <svg class="icon" aria-hidden="true">
                <use href="#i-anchor" />
              </svg>
            </button>
          </div>

          {tsArmed && <div class="compose__ts" ref={tsEl} role="group" aria-label="Bot check" />}

          {error && (
            <p class="compose__error" id="home-note-error" role="alert">
              <span aria-hidden="true">⚠ </span>
              {pickL(ERRORS[error] ?? ERRORS.INTERNAL!)}
              {error === 'NETWORK' && (
                <button
                  type="button"
                  class="btn btn--ghost"
                  style="min-height:30px;padding:4px 10px"
                  onClick={submit}
                >
                  {say('もう一度', 'Retry')}
                </button>
              )}
            </p>
          )}

          <p class="home-board__rules" id="home-note-rules">
            <span>{say('やさしい言葉で', 'Kind words only')}</span>
            <i aria-hidden="true">✦</i>
            <span>{say('リンクなし', 'No links')}</span>
            <i aria-hidden="true">✦</i>
            <span>{say('個人情報なし', 'No personal info')}</span>
          </p>
        </form>
      )}
    </section>
  );
}
