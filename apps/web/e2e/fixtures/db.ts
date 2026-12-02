import { execFileSync } from 'node:child_process'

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
