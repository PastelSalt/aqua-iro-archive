import { beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { verifyPassword } from 'better-auth/crypto';
import { freshDb } from './helpers';
import { resetAdminPassword } from '../../src/server/admin-reset';
import { rows, type DB } from '../../src/server/db/types';

let db: DB;

beforeEach(async () => {
  ({ db } = await freshDb());
});

describe('resetAdminPassword', () => {
  it('rejects short passphrases and unknown emails', async () => {
    await expect(resetAdminPassword(db, 'keeper@example.com', 'too-short')).rejects.toThrow(/14/);
    await expect(resetAdminPassword(db, 'missing@example.com', 'valid-passphrase-123')).rejects.toThrow(
      /No user/,
    );
  });

  it('re-hashes credential password, revokes active sessions, and writes an audit row', async () => {
    await db.execute(
      sql`INSERT INTO "user" (id, name, email, email_verified) VALUES ('admin-1', 'Keeper', 'keeper@example.com', true)`,
    );
    await db.execute(
      sql`INSERT INTO "account" (id, account_id, provider_id, user_id, password, updated_at)
          VALUES ('acc-1', 'admin-1', 'credential', 'admin-1', 'old-hash', now())`,
    );
    await db.execute(
      sql`INSERT INTO "session" (id, expires_at, token, updated_at, user_id)
          VALUES ('sess-1', now() + interval '1 day', 'tok-1', now(), 'admin-1')`,
    );

    const nextPass = 'correct-horse-battery-staple-99';
    const res = await resetAdminPassword(db, 'Keeper@Example.com', nextPass);
    expect(res.userId).toBe('admin-1');

    const [acc] = rows<{ password: string }>(
      await db.execute(sql`SELECT password FROM "account" WHERE user_id = 'admin-1'`),
    );
    expect(await verifyPassword({ hash: acc!.password, password: nextPass })).toBe(true);

    const sessions = rows<{ id: string }>(
      await db.execute(sql`SELECT id FROM "session" WHERE user_id = 'admin-1'`),
    );
    expect(sessions).toHaveLength(0);

    const [audit] = rows<{ action: string; detail: Record<string, unknown> }>(
      await db.execute(sql`SELECT action, detail FROM admin_actions WHERE actor_id = 'admin-1'`),
    );
    expect(audit).toEqual({
      action: 'settings_change',
      detail: { by: 'script', kind: 'password_reset' },
    });
  });
});
