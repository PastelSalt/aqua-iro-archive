# Keeper runbook

What to do when something about the Keeper (`/keeper`) goes wrong. Commands run from the project folder on your
own computer; they read `.env.production.local` (never commit it).

## Locked out of two-factor

Symptoms: the authenticator code and the backup codes are refused, or the two-factor page says "a server problem,
not a wrong code".

1. **Try a backup code** on the two-factor page ("Use a backup code instead"). Each works once.
2. **Check whether the server's key changed.** Better Auth encrypts the stored two-factor secret and the backup
   codes with `BETTER_AUTH_SECRET`. If Production's value changed after you set up two-factor, every code fails
   with `invalid tag` in the Vercel logs. Run:

   ```bash
   npm run admin:check-2fa
   ```

   It prints only whether the secret in `.env.production.local` can decrypt the stored data, never the secret.

   - **"decrypts"**: that local value is the original. In Vercel → aqua-iro-archive → Settings → Environment
     Variables, set Production `BETTER_AUTH_SECRET` back to it and redeploy. Your existing authenticator and
     backup codes work again.
   - **"DOES NOT decrypt"**: go to step 3.

3. **Reset two-factor and set it up again:**

   ```bash
   npx tsx scripts/reset-2fa.ts you@example.com
   ```

   It deletes the two-factor enrolment, writes an audit row and sends a Discord alert. Then sign in at
   `/keeper/login` with your passphrase: you're taken to the setup page. Delete the old "Aqua Iro Archive" entry
   in your authenticator app, scan the new QR code and save the new backup codes.

**Never change `BETTER_AUTH_SECRET` in Vercel** unless you mean to reset two-factor and sign everyone out. Keep
the copy in `.env.production.local` identical to Production's.

## Too many attempts

Sign-in allows 5 tries and two-factor 10 tries per 10 minutes. Wait 10 minutes.

## Forgot the passphrase

While signed in, change it on **My account**. If it's forgotten (sign-up and email reset are off by design), reset it
from your computer using `.env.production.local`:

```bash
npm run admin:reset-password -- you@example.com
```

It prompts twice for a new 14+ character passphrase (without echoing it), updates the credential hash via Better Auth's
password hasher, clears active sessions, writes an audit row, and sends a Discord alert. Then sign in at `/keeper/login`.

## Restoring from a weekly backup

Weekly backups (`.github/workflows/backup.yml`) are encrypted with `age` and retained as `db-backup-*` workflow
artifacts for 90 days. To test or perform a restore **without** overwriting production:

1. Download the `db-backup-<run_id>` artifact from GitHub Actions (`aqua-YYYYMMDD.dump.age`).
2. Decrypt it locally with your `age` private key matching `ops/backup-recipient.txt`:

   ```bash
   age -d -i path/to/backup-key.txt -o aqua.dump aqua-YYYYMMDD.dump.age
   ```

3. Create a temporary branch in Neon and restore into that branch's unpooled connection string:

   ```bash
   pg_restore --no-owner --clean --if-exists -d "$TEMP_NEON_UNPOOLED_URL" aqua.dump
   ```

4. Spot-check row counts (`messages`, `reports`, `blocked_terms`, `analytics_daily`, `user`), then delete the
   temporary Neon branch and remove local `.dump` files (`rm aqua.dump aqua-YYYYMMDD.dump.age`).

`analytics_salts` comes back **empty** on purpose: the backup leaves its rows out, so the visitor hashes in a dump
can't be traced to IP addresses. Nothing to do about it; the next visit makes a new salt (after a real restore,
someone who visited earlier that day counts twice).

## Visitor numbers look wrong or empty

The site counts its own visits (`docs/plans/ANALYTICS-REBUILD-PLAN.md`): the browser sends events to `/api/hi`, which
stores them in `analytics_events`. The Keeper reads the last 90 days straight from those raw events, so a visit
shows up as soon as it's sent; the nightly clean-up rolls finished days into `analytics_daily` (used only for
older days) and deletes raw rows after 90 days. Check, in order:

1. **Watch one visit.** In a private window (not signed in to the Keeper, no blocker extensions) open
   `https://aqua-iro-archive.vercel.app/?debug-analytics`. The console logs every event and the server's
   answer: `204 ok:1` means it was stored; `dropped:<reason>` says why not (`bot`, `keeper` = signed-in
   browser, `optout` = "Don't count this browser" is on, `origin`, `body`, `empty`, `limit`, `error` = see the
   Vercel logs for `[hi] error`). "Not sent" means an extension or the network blocked it. `?debug-analytics=off`
   stops the logging.
2. **Nothing in the Vercel logs for `/api/hi`?** The browser didn't send: an extension blocked it, or the visit
   was on the Keeper (never counted).
3. **The tables exist**: CI's `migrate` job (`.github/workflows/ci.yml`) applies `db/migrations/` to production
   on every push to main. If that job is red, its log says why.
4. **Not counted, by design:** browsers signed in to the Keeper, browsers with "Don't count this browser" on
   (My account), bots, and preview / local visits (the Visitors page has "Include preview & dev" to see those).

## Previewing the Keeper locally

```bash
npm run keeper:preview
```

Starts `astro dev` on port 4322 with a local made-up database (`.keeper-preview/`, from
`scripts/dev/keeper-preview-db.mts`), a stand-in admin and 60 days of sample visits. It never touches Neon, and
none of it exists in production builds. Delete `.keeper-preview/` to rebuild the sample data.
