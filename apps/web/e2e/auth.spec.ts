import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import {
  adminApiContext,
  adminUserIdByEmail,
  banUser,
  completeOnboarding,
  createAdminResetLink,
  credentialsFile,
  E2E_PASSWORD,
  newApiContext,
  registerUser,
} from './fixtures/api'
import { clearEmailVerified, mintAccountToken } from './fixtures/db'
import { signInAs } from './fixtures/ui'

test.describe('Auth', () => {
  // Sign-in flows start signed out; the chromium project's storageState would redirect away from /login.
  test.use({ storageState: { cookies: [], origins: [] } })

  test('AUTH-01 @auth @smoke: register or sign-in lands past onboarding into app — assert URL is the app shell (/ or /library), not /login or /onboarding', async ({
    page,
  }) => {
    // The setup user (registered and onboarded by auth.setup.ts), signed in through the UI.
    const { email } = JSON.parse(readFileSync(credentialsFile, 'utf8')) as { email: string }

    await page.goto('/login')
    await page.getByLabel('Email').fill(email)
    await page.getByRole('textbox', { name: 'Password' }).fill(E2E_PASSWORD)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()

    await expect(page).toHaveURL(/\/(library)?$/)
    await expect(page.getByRole('link', { name: 'Library' }).first()).toBeVisible()
  })
  test('AUTH-02 @auth @smoke: wrong password shows error — assert inline error is visible and the user stays on /login', async ({
    page,
  }) => {
    // An unknown address fails the same way as a wrong password, so no registration is needed.
    await page.goto('/login')
    await page.getByLabel('Email').fill(`e2e-nobody-${randomUUID()}@example.test`)
    await page.getByRole('textbox', { name: 'Password' }).fill('definitely-not-the-password')
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()

    // The inline Alert in the form (a toast with the same text also fires, so scope to the Alert).
    await expect(page.locator('.mantine-Alert-root')).toContainText(/invalid|incorrect|wrong|401|unauthor/i)
    await expect(page).toHaveURL(/\/login/)
  })
  test.skip('AUTH-03 @auth @p1: register with terms checkbox when TERMS_VERSION is set — assert submit is blocked until the checkbox is ticked', async () => {})
  test('AUTH-04 @auth @p1: sign out returns to login — assert /login is shown and /library redirects back to /login', async ({
    page,
  }) => {
    // Sign in with the setup user, then Logout from the account menu.
    const { email } = JSON.parse(readFileSync(credentialsFile, 'utf8')) as { email: string }
    await page.goto('/login')
    await page.getByLabel('Email').fill(email)
    await page.getByRole('textbox', { name: 'Password' }).fill(E2E_PASSWORD)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page.getByRole('link', { name: 'Library' }).first()).toBeVisible()

    await page.getByRole('button', { name: 'Account menu' }).click()
    await page.getByRole('menuitem', { name: 'Logout' }).click()
    await expect(page).toHaveURL(/\/login/)

    await page.goto('/library')
    await expect(page).toHaveURL(/\/login/)
  })
  test.skip('AUTH-05 @auth @p1: forgot password shows confirmation — assert neutral "check your email" message appears for any address', async () => {})
  test('AUTH-06 @auth @p2: reset password with valid link then sign in — assert new password signs in and old password is rejected', async ({
    page,
    baseURL,
  }) => {
    const email = `e2e-auth06-${randomUUID()}@example.test`
    const newPassword = 'e2e-new-horse-battery-12'
    const userCtx = await newApiContext(baseURL!)
    try {
      await registerUser(userCtx, { email })
      await completeOnboarding(userCtx)
      const admin = await adminApiContext(baseURL!)
      try {
        const userId = await adminUserIdByEmail(admin, email)
        const resetUrl = await createAdminResetLink(admin, userId)
        await page.goto(resetUrl)
        await expect(page.getByRole('heading', { name: 'New password' })).toBeVisible()
        await page.getByLabel('New password').fill(newPassword)
        await page.getByLabel('Repeat new password').fill(newPassword)
        await page.getByRole('button', { name: 'Set new password' }).click()
        // Reset ends other sessions and signs this browser in.
        await expect(page.getByRole('link', { name: 'Library' }).first()).toBeVisible()

        await page.getByRole('button', { name: 'Account menu' }).click()
        await page.getByRole('menuitem', { name: 'Logout' }).click()
        await expect(page).toHaveURL(/\/login/)

        await page.getByLabel('Email').fill(email)
        await page.getByRole('textbox', { name: 'Password' }).fill(E2E_PASSWORD)
        await page.getByRole('button', { name: 'Sign in', exact: true }).click()
        await expect(page.locator('.mantine-Alert-root')).toContainText(/invalid|incorrect|wrong|401|unauthor/i)

        await page.getByRole('textbox', { name: 'Password' }).fill(newPassword)
        await page.getByRole('button', { name: 'Sign in', exact: true }).click()
        await expect(page.getByRole('link', { name: 'Library' }).first()).toBeVisible()
      } finally {
        await admin.dispose()
      }
    } finally {
      await userCtx.dispose()
    }
  })
  test('AUTH-07 @auth @p2: verify email link marks account verified — assert verified state shown and unverified banner is gone', async ({
    page,
    baseURL,
  }) => {
    const email = `e2e-auth07-${randomUUID()}@example.test`
    const userCtx = await newApiContext(baseURL!)
    try {
      await registerUser(userCtx, { email })
      await completeOnboarding(userCtx)
      clearEmailVerified(email)

      await signInAs(page, email)
      // Soft banner only when outbound mail is on (smoke/CI sets SMTP).
      const banner = page.getByText('Verify your email so people can share with you.')
      await expect(banner).toBeVisible()

      const token = mintAccountToken(email, 'verify_email')
      await page.goto(`/verify-email#token=${token}`)
      await expect(page.getByRole('heading', { name: 'Email verified' })).toBeVisible()
      await page.getByRole('button', { name: 'Continue to your library' }).click()
      await expect(page.getByRole('link', { name: 'Library' }).first()).toBeVisible()
      await expect(banner).toHaveCount(0)
    } finally {
      await userCtx.dispose()
    }
  })
  test('AUTH-08 @auth @p1: signed-out visit to a protected route redirects to login — assert /library redirects to /login', async ({
    page,
  }) => {
    await page.goto('/library')
    await expect(page).toHaveURL(/\/login/)
  })
  test('AUTH-09 @auth @p2: banned user is sent to /banned with reason — assert ban reason is visible and the app is not reachable', async ({
    page,
    baseURL,
  }) => {
    const email = `e2e-auth09-${randomUUID()}@example.test`
    const reason = uniqBanReason()
    const userCtx = await newApiContext(baseURL!)
    try {
      await registerUser(userCtx, { email })
      await completeOnboarding(userCtx)
      const admin = await adminApiContext(baseURL!)
      try {
        const userId = await adminUserIdByEmail(admin, email)
        await banUser(admin, userId, reason)
      } finally {
        await admin.dispose()
      }

      await page.context().clearCookies()
      await page.goto('/login')
      await page.evaluate(() => localStorage.removeItem('linkdean_signed_in'))
      await page.getByLabel('Email').fill(email)
      await page.getByRole('textbox', { name: 'Password' }).fill(E2E_PASSWORD)
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()

      await expect(page).toHaveURL(/\/banned/)
      await expect(page.getByRole('heading', { name: 'Your account is banned' })).toBeVisible()
      await expect(page.getByText(reason)).toBeVisible()
      await page.goto('/library')
      await expect(page).toHaveURL(/\/banned/)
    } finally {
      await userCtx.dispose()
    }
  })
})

function uniqBanReason(): string {
  return `e2e ban ${randomUUID().slice(0, 8)}`
}
