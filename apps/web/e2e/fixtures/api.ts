import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { request as playwrightRequest, type APIRequestContext, type APIResponse } from '@playwright/test'
import { markEmailVerified } from './db'

/** Header the API requires on cookie-authenticated writes (see src/lib/auth/authToken.ts). */
export const CLIENT_HEADER = { 'X-Linkdean-Client': 'web' }

export type ShareAccess = 'read' | 'write'

/** The setup user's email, so sign-in specs reuse it (registering is rate limited to 10 per 15 min per IP). */
export const credentialsFile = 'e2e/.auth/credentials.json'

export const E2E_PASSWORD = 'e2e-correct-horse-battery'

const START_API_HINT =
  'Start the throwaway stack first (API on BIND=127.0.0.1:18081, Vite on :5199); see apps/web/e2e/README.md.'

/**
 * Runs one API call and throws on a non-2xx. A network error, or an empty 5xx (what Vite's proxy
 * returns when nothing listens on the API port), means the API is down, so say how to start it.
 */
async function call(what: string, fn: () => Promise<APIResponse>): Promise<APIResponse> {
  let res: APIResponse
  try {
    res = await fn()
  } catch (e) {
    throw new Error(`${what}: cannot reach the API. ${START_API_HINT} (${e instanceof Error ? e.message : e})`)
  }
  if (res.ok()) return res
  const body = await res.text()
  if (res.status() >= 500 && body.trim() === '') {
    throw new Error(`${what}: API unreachable (HTTP ${res.status()}, empty body). ${START_API_HINT}`)
  }
  throw new Error(`${what} failed: ${res.status()} ${body}`)
}

/** `terms_version` from GET /api/auth/bootstrap-status; '' when the server sets none. */
export async function getTermsVersion(request: APIRequestContext): Promise<string> {
  const res = await call('GET /api/auth/bootstrap-status', () => request.get('/api/auth/bootstrap-status'))
  const body = (await res.json()) as { terms_version?: string | null }
  return body.terms_version ?? ''
}

/** Registers a local user; the response sets the `linkdean_session` cookie on `request`. */
export async function registerUser(
  request: APIRequestContext,
  user: { email: string; password?: string; displayName?: string; bootstrapToken?: string }
): Promise<void> {
  const terms_version = await getTermsVersion(request)
  await call('POST /api/auth/register', () =>
    request.post('/api/auth/register', {
      headers: CLIENT_HEADER,
      data: {
        email: user.email,
        password: user.password ?? E2E_PASSWORD,
        display_name: user.displayName,
        bootstrap_token: user.bootstrapToken ?? process.env.E2E_BOOTSTRAP_TOKEN,
        terms_version,
      },
    })
  )
}

/** Password sign-in; the response sets the `linkdean_session` cookie on `request`. */
export async function loginRequest(
  request: APIRequestContext,
  email: string,
  password: string = E2E_PASSWORD
): Promise<void> {
  await call('POST /api/auth/login', () =>
    request.post('/api/auth/login', { headers: CLIENT_HEADER, data: { email, password } })
  )
}

/** Marks onboarding done for the cookie-authenticated user on `request`. */
export async function completeOnboarding(request: APIRequestContext): Promise<void> {
  await call('POST /api/auth/onboarding/complete', () =>
    request.post('/api/auth/onboarding/complete', { headers: CLIENT_HEADER })
  )
}

/** A short unique suffix so parallel specs sharing one signed-in user never collide on titles. */
export function uniq(prefix: string): string {
  return `${prefix} ${randomUUID().slice(0, 8)}`
}

/** Creates a top-level category for the cookie-authenticated user; returns its id. */
export async function createCategory(request: APIRequestContext, name: string): Promise<string> {
  const res = await call('POST /api/categories', () =>
    request.post('/api/categories', { headers: CLIENT_HEADER, data: { name, parent_id: null, is_hidden: false } })
  )
  return ((await res.json()) as { id: string }).id
}

/** Creates a bookmark (optionally filed into categories); returns its id. */
export async function createBookmark(
  request: APIRequestContext,
  b: { url?: string; title: string; categoryIds?: string[] }
): Promise<string> {
  const res = await call('POST /api/bookmarks', () =>
    request.post('/api/bookmarks', {
      headers: CLIENT_HEADER,
      data: {
        url: b.url ?? `https://example.com/${randomUUID()}`,
        title: b.title,
        category_ids: b.categoryIds ?? [],
        tags: [],
      },
    })
  )
  return ((await res.json()) as { id: string }).id
}

/** Soft-deletes a bookmark (moves it to Deleted items). */
export async function deleteBookmark(request: APIRequestContext, id: string): Promise<void> {
  await call('DELETE /api/bookmarks/:id', () => request.delete(`/api/bookmarks/${id}`, { headers: CLIENT_HEADER }))
}

/** Re-files a bookmark into exactly these categories. */
export async function setBookmarkCategories(
  request: APIRequestContext,
  id: string,
  categoryIds: string[]
): Promise<void> {
  await call('PATCH /api/bookmarks/:id', () =>
    request.patch(`/api/bookmarks/${id}`, { headers: CLIENT_HEADER, data: { category_ids: categoryIds } })
  )
}

export const E2E_VAULT_PASSPHRASE = 'e2e-vault-pass-12'

/** Creates a vault (unlocked in this session); returns id + one-time recovery key. */
export async function createVault(
  request: APIRequestContext,
  name: string,
  passphrase: string = E2E_VAULT_PASSPHRASE
): Promise<{ id: string; recoveryKey: string }> {
  const res = await call('POST /api/vaults', () =>
    request.post('/api/vaults', { headers: CLIENT_HEADER, data: { name, passphrase } })
  )
  const body = (await res.json()) as { vault: { id: string }; recovery_key: string }
  return { id: body.vault.id, recoveryKey: body.recovery_key }
}

/** Locks a vault in the current session. */
export async function lockVault(request: APIRequestContext, id: string): Promise<void> {
  await call('POST /api/vaults/:id/lock', () => request.post(`/api/vaults/${id}/lock`, { headers: CLIENT_HEADER }))
}

/** Locks every vault for the session (so Move-to-vault shows no destinations). */
export async function lockAllVaults(request: APIRequestContext): Promise<void> {
  await call('POST /api/vaults/lock-all', () => request.post('/api/vaults/lock-all', { headers: CLIENT_HEADER }))
}

/** Unlocks a vault in the current session. */
export async function unlockVault(
  request: APIRequestContext,
  id: string,
  passphrase: string = E2E_VAULT_PASSPHRASE
): Promise<void> {
  await call('POST /api/vaults/:id/unlock', () =>
    request.post(`/api/vaults/${id}/unlock`, { headers: CLIENT_HEADER, data: { passphrase } })
  )
}

/** Moves bookmarks into a vault (or out when `vaultId` is null). */
export async function moveToVault(
  request: APIRequestContext,
  bookmarkIds: string[],
  vaultId: string | null
): Promise<void> {
  await call('POST /api/vaults/move', () =>
    request.post('/api/vaults/move', {
      headers: CLIENT_HEADER,
      data: { bookmark_ids: bookmarkIds, category_ids: [], destination_vault_id: vaultId },
    })
  )
}

/** Patches the signed-in user's settings (partial). */
export async function patchSettings(request: APIRequestContext, patch: Record<string, unknown>): Promise<void> {
  await call('PATCH /api/users/me/settings', () =>
    request.patch('/api/users/me/settings', { headers: CLIENT_HEADER, data: patch })
  )
}

/** Files every Unsorted bookmark into a dump folder so /file starts on the next create. */
export async function clearUnsortedQueue(request: APIRequestContext): Promise<void> {
  const dumpId = await createCategory(request, uniq('e2e-unsorted-dump'))
  for (;;) {
    const res = await call('GET /api/bookmarks?folder=uncategorized', () =>
      request.get('/api/bookmarks?folder=uncategorized&limit=50')
    )
    const body = (await res.json()) as { items: { id: string }[] }
    if (!body.items.length) return
    for (const item of body.items) {
      await setBookmarkCategories(request, item.id, [dumpId])
    }
  }
}

/** Fresh API cookie jar so registering a second user does not clobber the owner's session. */
export async function newApiContext(baseURL: string): Promise<APIRequestContext> {
  return playwrightRequest.newContext({ baseURL })
}

/**
 * Registers + onboards a second user on a dedicated request context, then marks the email
 * verified in the smoke DB so share invites land in their inbox (not a claim link).
 */
export async function seedVerifiedInvitee(
  baseURL: string,
  opts: { email?: string; displayName?: string } = {}
): Promise<{ email: string; password: string; request: APIRequestContext }> {
  const email = opts.email ?? `e2e-share-${randomUUID()}@example.test`
  const request = await newApiContext(baseURL)
  await registerUser(request, { email, displayName: opts.displayName ?? 'Share Invitee' })
  await completeOnboarding(request)
  markEmailVerified(email)
  return { email, password: E2E_PASSWORD, request }
}

/** Owner invites `email` to a category; returns pending invite id when status is pending. */
export async function createCategoryShare(
  request: APIRequestContext,
  categoryId: string,
  email: string,
  access: ShareAccess = 'read'
): Promise<{ status: string; inviteId?: string; inviteeUserId?: string }> {
  const res = await call('POST /api/categories/:id/shares', () =>
    request.post(`/api/categories/${categoryId}/shares`, {
      headers: CLIENT_HEADER,
      data: { email, access },
    })
  )
  const body = (await res.json()) as {
    status: string
    invite?: { id: string }
    share?: { invitee_user_id: string }
  }
  return {
    status: body.status,
    inviteId: body.invite?.id,
    inviteeUserId: body.share?.invitee_user_id,
  }
}

/** Pending share invites for the cookie-authenticated invitee. */
export async function listShareInvites(
  request: APIRequestContext
): Promise<{ id: string; subject_title: string; access: ShareAccess; rejected_at?: string | null }[]> {
  const res = await call('GET /api/share-invites', () => request.get('/api/share-invites'))
  const body = (await res.json()) as {
    invites: { id: string; subject_title: string; access: ShareAccess; rejected_at?: string | null }[]
  }
  return body.invites
}

export async function acceptShareInvite(request: APIRequestContext, inviteId: string): Promise<void> {
  await call('POST /api/share-invites/:id/accept', () =>
    request.post(`/api/share-invites/${inviteId}/accept`, { headers: CLIENT_HEADER })
  )
}

export async function rejectShareInvite(request: APIRequestContext, inviteId: string): Promise<void> {
  await call('POST /api/share-invites/:id/reject', () =>
    request.post(`/api/share-invites/${inviteId}/reject`, { headers: CLIENT_HEADER })
  )
}

/** Enables a public list link for a category; returns the public slug. */
export async function enableCategoryPublicLink(request: APIRequestContext, categoryId: string): Promise<string> {
  const res = await call('POST /api/categories/:id/public-link', () =>
    request.post(`/api/categories/${categoryId}/public-link`, { headers: CLIENT_HEADER })
  )
  const body = (await res.json()) as { enabled: boolean; slug?: string | null }
  if (!body.enabled || !body.slug) throw new Error('enableCategoryPublicLink: response missing slug')
  return body.slug
}

export type AdminUserRow = {
  id: string
  email: string
  is_admin: boolean
  banned: boolean
  display_name?: string | null
}

/** Lists platform users (admin session required). */
export async function listAdminUsers(request: APIRequestContext): Promise<AdminUserRow[]> {
  const res = await call('GET /api/admin/users', () => request.get('/api/admin/users'))
  const body = (await res.json()) as { users: AdminUserRow[] }
  return body.users
}

/** Looks up a user id by email via the admin users list. */
export async function adminUserIdByEmail(request: APIRequestContext, email: string): Promise<string> {
  const users = await listAdminUsers(request)
  const hit = users.find((u) => u.email === email)
  if (!hit) throw new Error(`adminUserIdByEmail: no user ${email}`)
  return hit.id
}

/** Admin password-reset URL (`…/reset-password#token=…`). */
export async function createAdminResetLink(request: APIRequestContext, userId: string): Promise<string> {
  const res = await call('POST /api/admin/users/:id/reset-link', () =>
    request.post(`/api/admin/users/${userId}/reset-link`, { headers: CLIENT_HEADER })
  )
  const body = (await res.json()) as { url: string }
  return body.url
}

/** Bans a user (admin session). */
export async function banUser(
  request: APIRequestContext,
  userId: string,
  reason: string,
  opts: { days?: number } = {}
): Promise<void> {
  await call('POST /api/admin/users/:id/ban', () =>
    request.post(`/api/admin/users/${userId}/ban`, {
      headers: CLIENT_HEADER,
      data: { reason, days: opts.days },
    })
  )
}

/** Promotes or demotes admin (admin session). */
export async function setUserAdmin(request: APIRequestContext, userId: string, isAdmin: boolean): Promise<void> {
  await call('PATCH /api/admin/users/:id', () =>
    request.patch(`/api/admin/users/${userId}`, {
      headers: CLIENT_HEADER,
      data: { is_admin: isAdmin },
    })
  )
}

/** Files an abuse report as the cookie user. */
export async function createAbuseReport(
  request: APIRequestContext,
  body: { target_type: 'public_list' | 'profile' | 'comment'; target_id: string; reason?: string }
): Promise<string> {
  const res = await call('POST /api/reports', () =>
    request.post('/api/reports', {
      headers: CLIENT_HEADER,
      data: {
        target_type: body.target_type,
        target_id: body.target_id,
        reason: body.reason ?? 'spam',
        details: null,
      },
    })
  )
  return ((await res.json()) as { id: string }).id
}

/**
 * Signs in as the setup e2e user on a fresh API jar (for Auth specs that clear storageState).
 */
export async function adminApiContext(baseURL: string): Promise<APIRequestContext> {
  const { email } = JSON.parse(readFileSync(credentialsFile, 'utf8')) as { email: string }
  const ctx = await newApiContext(baseURL)
  await loginRequest(ctx, email)
  return ctx
}
