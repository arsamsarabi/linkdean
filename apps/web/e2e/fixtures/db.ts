import { execFileSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'

/** Runs SQL against the throwaway smoke DB (psql via DATABASE_URL, else `docker exec pg-check`). */
export function runSql(sql: string): void {
  const url = process.env.E2E_DATABASE_URL ?? process.env.DATABASE_URL
  if (url) {
    try {
      execFileSync('psql', [url, '-v', 'ON_ERROR_STOP=1', '-c', sql], { encoding: 'utf8', stdio: 'pipe' })
      return
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
    }
  }
  execFileSync(
    'docker',
    ['exec', 'pg-check', 'psql', '-U', 'linkdean', '-d', 'smoke', '-v', 'ON_ERROR_STOP=1', '-c', sql],
    { encoding: 'utf8', stdio: 'pipe' }
  )
}

/**
 * Marks the account email-verified so category invites attach to the user inbox
 * (unverified accounts get a claim-link invite instead).
 */
export function markEmailVerified(email: string): void {
  runSql(
    `UPDATE users SET email_verified_at = coalesce(email_verified_at, now()), updated_at = now() WHERE email = $e$${email}$e$`
  )
}

/** Clears verification so AUTH-07 can exercise the verify link + banner. */
export function clearEmailVerified(email: string): void {
  runSql(`UPDATE users SET email_verified_at = NULL, updated_at = now() WHERE email = $e$${email}$e$`)
}

/** Seeds a broken-link row so /broken-links lists it without waiting on the checker. */
export function markBookmarkBroken(bookmarkId: string): void {
  runSql(`
    UPDATE bookmarks
    SET link_check_status = 'broken',
        link_check_status_code = 404,
        link_checked_at = now(),
        updated_at = now()
    WHERE id = '${bookmarkId}'::uuid
  `)
}

export type AccountTokenPurpose = 'password_reset' | 'verify_email'

/**
 * Inserts an unused account token (SHA-256 hex of the raw token, matching `hash_token`).
 * Returns the raw token for `/reset-password#token=` or `/verify-email#token=`.
 */
export function mintAccountToken(email: string, purpose: AccountTokenPurpose): string {
  const raw = randomBytes(32).toString('hex')
  const hash = createHash('sha256').update(raw).digest('hex')
  runSql(`
    INSERT INTO account_tokens (user_id, token_hash, expires_at, created_by, purpose, new_email)
    SELECT id, '${hash}', now() + interval '24 hours', NULL, '${purpose}', NULL
    FROM users WHERE email = $e$${email}$e$
  `)
  return raw
}
