/** Admin passphrase reset helper (shared by scripts/reset-password.ts and integration tests). */
import { sql } from 'drizzle-orm';
import { hashPassword } from 'better-auth/crypto';
import { rows, type DB } from './db/types';

/** Reset credential password, revoke active sessions, and record an audit log entry. */
export async function resetAdminPassword(
  db: DB,
  email: string,
  passphrase: string,
): Promise<{ userId: string }> {
  const cleanEmail = email.trim();
  if (!cleanEmail) throw new Error('Email is required');
  if (passphrase.length < 14 || passphrase.length > 256) {
    throw new Error('Passphrase must be 14–256 characters');
  }

  const [u] = rows<{ id: string }>(
    await db.execute(sql`SELECT id FROM "user" WHERE lower(email) = lower(${cleanEmail}) LIMIT 1`),
  );
  if (!u) throw new Error(`No user ${cleanEmail}`);

  const hash = await hashPassword(passphrase);
  const updated = rows<{ id: string }>(
    await db.execute(
      sql`UPDATE "account" SET password = ${hash}, updated_at = now() WHERE user_id = ${u.id} AND provider_id = 'credential' RETURNING id`,
    ),
  );
  if (!updated.length) throw new Error(`No credential account for ${cleanEmail}`);

  await db.execute(sql`DELETE FROM "session" WHERE user_id = ${u.id}`);
  await db.execute(
    sql`INSERT INTO admin_actions (actor_id, action, detail) VALUES (${u.id}, 'settings_change'::admin_action_kind, ${JSON.stringify({ by: 'script', kind: 'password_reset' })}::jsonb)`,
  );
  return { userId: u.id };
}
