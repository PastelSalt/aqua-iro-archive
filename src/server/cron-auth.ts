/** Shared timing-safe Bearer CRON_SECRET verifier for scheduled and DB-health endpoints. */
import { timingSafeEqual } from 'node:crypto';
import { CRON_SECRET } from 'astro:env/server';

/** Return true iff `header` equals `Bearer <secret>` using constant-time byte comparison. */
export function isCronAuthorized(header: string | null, secret: string | undefined = CRON_SECRET): boolean {
  if (!secret || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}
