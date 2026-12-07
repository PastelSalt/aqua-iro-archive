/**
 * Reset the Keeper's passphrase when locked out (`docs/RUNBOOK.md`). Run locally with `.env.production.local`:
 *   npm run admin:reset-password -- you@example.com
 * Prompts for a typed 14+ char passphrase (without echoing), invalidates active sessions, and logs an audit row.
 */
import { scriptDb, askHidden, loadProdEnv } from './lib/standalone-auth.ts';
import { resetAdminPassword } from '../src/server/admin-reset.ts';

loadProdEnv();
const email = process.argv[2] ?? process.env.ADMIN_EMAIL;
if (!email) throw new Error('Pass the email: npm run admin:reset-password -- you@example.com');
const { db, pool } = scriptDb();
try {
  const pass = await askHidden(`New passphrase for ${email} (14+ chars): `);
  if (pass.length < 14 || pass.length > 256) throw new Error('Passphrase must be 14–256 characters');
  if ((await askHidden('Repeat passphrase: ')) !== pass) throw new Error('Passphrases do not match');
  await resetAdminPassword(db as never, email, pass);
  if (process.env.DISCORD_WEBHOOK_URL) {
    await fetch(process.env.DISCORD_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: '🔐 Keeper passphrase was reset from the command line' }),
    });
  }
  console.log(`✓ Passphrase reset for ${email}. Active sessions cleared; sign in at /keeper/login.`);
} finally {
  await pool.end();
}
