/**
 * Keeper moderation (EXECUTIONPLAN §11.3 / §15.3). Every mutation writes an admin_actions row in the same
 * transaction. Rows are never hard-deleted except by an explicit, typed-confirmation Purge.
 */
import { sql } from 'drizzle-orm';
import { rows, type DB } from '../db/types';

type Tx = Pick<DB, 'execute'> & { transaction?: DB['transaction'] };
async function inTx<T>(db: DB, fn: (tx: Tx) => Promise<T>): Promise<T> {
  // neon-http has no interactive transactions; the Pool / PGlite drivers do
  try {
    return await db.transaction(async (tx) => fn(tx as unknown as Tx));
  } catch (e) {
    if (String((e as Error).message).includes('No transactions support')) return fn(db);
    throw e;
  }
}
/** `IN ($1::uuid, $2::uuid, …)` — drizzle expands JS arrays into parameter lists, not Postgres arrays */
const idList = (ids: string[]) =>
  sql`(${sql.join(
    ids.map((i) => sql`${i}::uuid`),
    sql`, `,
  )})`;
const audit = (
  tx: Tx,
  actor: string,
  action: string,
  messageId: string | null,
  detail: Record<string, unknown>,
) =>
  tx.execute(
    sql`INSERT INTO admin_actions (actor_id, action, message_id, detail) VALUES (${actor}, ${action}::admin_action_kind, ${messageId}, ${JSON.stringify(detail)}::jsonb)`,
  );

export async function approve(db: DB, actor: string, ids: string[]) {
  return inTx(db, async (tx) => {
    const r = rows<{ id: string; crew_no: number }>(
      await tx.execute(sql`UPDATE messages SET status = 'visible', report_count = 0, approved_at = now(), held_reason = NULL
        WHERE id IN ${idList(ids)} AND status IN ('held', 'under_review', 'visible') RETURNING id, crew_no`),
    );
    await tx.execute(
      sql`UPDATE reports SET resolved_at = now(), outcome = 'dismissed' WHERE message_id IN ${idList(ids)} AND resolved_at IS NULL`,
    );
    for (const m of r)
      await audit(tx, actor, ids.length > 1 ? 'bulk_approve' : 'approve', m.id, { crewNo: m.crew_no });
    return r.length;
  });
}

export async function remove(db: DB, actor: string, ids: string[], reason: string) {
  if (!reason.trim()) throw new Error('A reason is required');
  return inTx(db, async (tx) => {
    const r = rows<{ id: string; crew_no: number }>(
      await tx.execute(sql`UPDATE messages SET status = 'removed', removed_at = now(), removed_reason = ${reason.slice(0, 300)}
        WHERE id IN ${idList(ids)} AND status <> 'removed' RETURNING id, crew_no`),
    );
    await tx.execute(
      sql`UPDATE reports SET resolved_at = now(), outcome = 'upheld' WHERE message_id IN ${idList(ids)} AND resolved_at IS NULL`,
    );
    for (const m of r)
      await audit(tx, actor, ids.length > 1 ? 'bulk_remove' : 'remove', m.id, { crewNo: m.crew_no, reason });
    return r.length;
  });
}

export async function restore(db: DB, actor: string, id: string) {
  return inTx(db, async (tx) => {
    const r = rows<{ id: string; crew_no: number }>(
      await tx.execute(
        sql`UPDATE messages SET status = 'visible', removed_at = NULL, removed_reason = NULL WHERE id = ${id} AND status = 'removed' RETURNING id, crew_no`,
      ),
    );
    if (r[0]) await audit(tx, actor, 'restore', id, { crewNo: r[0].crew_no });
    return r.length;
  });
}

/** Hard delete for a verified privacy request: the caller must type the crew number. */
export async function purge(db: DB, actor: string, id: string, typedCrewNo: number) {
  return inTx(db, async (tx) => {
    const [m] = rows<{ crew_no: number }>(
      await tx.execute(sql`SELECT crew_no FROM messages WHERE id = ${id}`),
    );
    if (!m || Number(m.crew_no) !== typedCrewNo) throw new Error('Crew number does not match');
    await audit(tx, actor, 'purge', null, { crewNo: m.crew_no });
    await tx.execute(sql`DELETE FROM messages WHERE id = ${id}`);
    return 1;
  });
}

export type QueueItem = {
  id: string;
  crew_no: number;
  body: string;
  status: string;
  held_reason: string | null;
  created_at: string;
  approved_at: string | null;
  report_count: number;
  reasons: { reason: string; n: number }[] | null;
  notes: string[] | null;
};

export async function queue(db: DB, tab: 'reported' | 'held'): Promise<QueueItem[]> {
  const where =
    tab === 'held'
      ? sql`m.status = 'held'`
      : sql`(m.status = 'under_review' OR (m.status = 'visible' AND EXISTS (SELECT 1 FROM reports r WHERE r.message_id = m.id AND r.resolved_at IS NULL)))`;
  return rows<QueueItem>(
    await db.execute(sql`
      SELECT m.id, m.crew_no, m.body, m.status, m.held_reason, m.created_at, m.approved_at, m.report_count,
        (SELECT json_agg(json_build_object('reason', reason, 'n', n) ORDER BY n DESC) FROM (SELECT reason, count(*)::int n FROM reports WHERE message_id = m.id AND resolved_at IS NULL GROUP BY reason) x) AS reasons,
        (SELECT json_agg(note) FROM reports WHERE message_id = m.id AND resolved_at IS NULL AND note IS NOT NULL) AS notes
      FROM messages m WHERE ${where}
      ORDER BY m.report_count DESC, m.crew_no DESC LIMIT 200`),
  );
}

/** Validate strict YYYY-MM-DD calendar strings so malformed inputs never trigger Postgres 22007 errors. */
export function cleanIsoDate(v?: string | null): string | null {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const parsed = new Date(`${v}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10) === v ? v : null;
}

export async function notesList(
  db: DB,
  f: { status?: string; q?: string; from?: string; to?: string; limit?: number },
) {
  const status =
    f.status && ['visible', 'held', 'under_review', 'removed'].includes(f.status) ? f.status : null;
  const crew = f.q && /^#?\d+$/.test(f.q.trim()) ? Number(f.q.replace('#', '')) : null;
  const text = f.q && crew === null ? `%${f.q.replace(/[%_\\]/g, (c) => `\\${c}`)}%` : null;
  const from = cleanIsoDate(f.from);
  const to = cleanIsoDate(f.to);
  return rows<QueueItem & { removed_reason: string | null }>(
    await db.execute(sql`
      SELECT id, crew_no, body, status, held_reason, created_at, approved_at, report_count, removed_reason
      FROM messages
      WHERE (${status}::text IS NULL OR status::text = ${status})
        AND (${crew}::int IS NULL OR crew_no = ${crew})
        AND (${text}::text IS NULL OR body ILIKE ${text})
        AND (${from}::date IS NULL OR created_at >= ${from}::date)
        AND (${to}::date IS NULL OR created_at < (${to}::date + 1))
      ORDER BY crew_no DESC LIMIT ${Math.min(500, f.limit ?? 100)}`),
  );
}

export async function auditList(db: DB, action?: string, limit = 300) {
  return rows<{
    id: number;
    actor_id: string | null;
    action: string;
    message_id: string | null;
    detail: Record<string, unknown> | null;
    created_at: string;
    crew_no: number | null;
  }>(
    await db.execute(sql`
      SELECT a.id, a.actor_id, a.action, a.message_id, a.detail, a.created_at, m.crew_no
      FROM admin_actions a LEFT JOIN messages m ON m.id = a.message_id
      WHERE (${action ?? null}::text IS NULL OR a.action::text = ${action ?? null})
      ORDER BY a.created_at DESC LIMIT ${limit}`),
  );
}

export async function boardStats(db: DB, days: number) {
  const [now] = rows<{ held: number; review: number; removed30: number; errors24: number }>(
    await db.execute(sql`SELECT
      (SELECT count(*)::int FROM messages WHERE status = 'held') AS held,
      (SELECT count(*)::int FROM messages WHERE status = 'under_review') AS review,
      (SELECT count(*)::int FROM messages WHERE status = 'removed' AND removed_at > now() - interval '30 days') AS removed30,
      (SELECT count(*)::int FROM app_errors WHERE at > now() - interval '24 hours') AS errors24`),
  );
  const series = rows<{ day: string; notes: number; reports: number }>(
    await db.execute(sql`
      WITH bounds AS (
        SELECT
          date_trunc('day', now()) - make_interval(days => ${days - 1}) AS start_day,
          date_trunc('day', now()) AS end_day
      ),
      days AS (
        SELECT generate_series(b.start_day, b.end_day, interval '1 day') AS d FROM bounds b
      ),
      m AS (
        SELECT date_trunc('day', created_at) AS d, count(*)::int AS n
        FROM messages, bounds b
        WHERE created_at >= b.start_day AND created_at < b.end_day + interval '1 day'
        GROUP BY 1
      ),
      r AS (
        SELECT date_trunc('day', created_at) AS d, count(*)::int AS n
        FROM reports, bounds b
        WHERE created_at >= b.start_day AND created_at < b.end_day + interval '1 day'
        GROUP BY 1
      )
      SELECT to_char(days.d, 'YYYY-MM-DD') AS day, coalesce(m.n, 0)::int AS notes, coalesce(r.n, 0)::int AS reports
      FROM days
      LEFT JOIN m ON m.d = days.d
      LEFT JOIN r ON r.d = days.d
      ORDER BY days.d`),
  );
  return { ...now!, series };
}

/** Keeper sidebar badges and the dashboard's "Needs you" cards (docs/plans/KEEPER-UPDATE-PLAN.md §4.2, §6.1). */
export async function attention(db: DB) {
  const [r] = rows<{ reported: number; held: number; errors24: number }>(
    await db.execute(sql`SELECT
      (SELECT count(*)::int FROM messages m WHERE m.status = 'under_review'
         OR (m.status = 'visible' AND EXISTS (SELECT 1 FROM reports r WHERE r.message_id = m.id AND r.resolved_at IS NULL))) AS reported,
      (SELECT count(*)::int FROM messages WHERE status = 'held') AS held,
      (SELECT count(*)::int FROM app_errors WHERE at > now() - interval '24 hours') AS errors24`),
  );
  return r ?? { reported: 0, held: 0, errors24: 0 };
}
