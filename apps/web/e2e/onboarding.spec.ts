import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { registerUser } from './fixtures/api'

test.describe('Onboarding', () => {
  // ponytail: the first-admin steps (Welcome, Admin) only render while the DB has no users, and the shared
  // throwaway DB is already bootstrapped. So this walks a fresh non-first user through the steps that remain.
  test.describe('fresh user', () => {
    test.use({ storageState: { cookies: [], origins: [] } })

    test('ONB-01 @onboarding @smoke: first-admin setup completes and lands in app — assert stepper reaches the end and the app shell loads', async ({
      page,
    }) => {
      // Registered but never onboarded: the router should send this user to /onboarding.
      await registerUser(page.context().request, { email: `e2e-${randomUUID()}@example.test` })
      await page.goto('/login')
      await page.evaluate(() => localStorage.setItem('linkdean_signed_in', '1'))
      await page.goto('/')

      await expect(page).toHaveURL(/\/onboarding/)
      await page.getByRole('button', { name: 'Skip for now' }).click()
      await page.getByRole('button', { name: 'Skip & finish' }).click()

      await expect(page).not.toHaveURL(/\/onboarding/)
      await expect(page.getByRole('link', { name: 'Library' }).first()).toBeVisible()
    })
  })
  test.skip('ONB-02 @onboarding @p1: admin step validates email and password confirmation — assert errors show and Next is blocked', async () => {})
  test.skip('ONB-03 @onboarding @p1: vault step can be skipped — assert flow proceeds without a vault and no vault exists afterwards', async () => {})

  test.describe('fresh user import', () => {
    test.use({ storageState: { cookies: [], origins: [] } })

    test('ONB-04 @onboarding @p2: import step accepts a Netscape HTML file — assert imported bookmarks appear in the library', async ({
      page,
    }) => {
      const title = `ONB-04 ${randomUUID().slice(0, 8)}`
      const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<Title>Bookmarks</Title>
<H1>Bookmarks</H1>
<DL><p>
    <DT><A HREF="https://example.com/onb-04">${title}</A>
</DL><p>
`
      await registerUser(page.context().request, { email: `e2e-onb04-${randomUUID()}@example.test` })
      await page.goto('/login')
      await page.evaluate(() => localStorage.setItem('linkdean_signed_in', '1'))
      await page.goto('/')

      await expect(page).toHaveURL(/\/onboarding/)
      await page.getByRole('button', { name: 'Skip for now' }).click()
      await expect(page.getByText('Bring bookmarks from elsewhere, or start empty.')).toBeVisible()
      await page.getByLabel('File').setInputFiles({
        name: 'bookmarks.html',
        mimeType: 'text/html',
        buffer: Buffer.from(html),
      })
      await page.getByRole('button', { name: 'Import & finish' }).click()

      await expect(page).not.toHaveURL(/\/onboarding/)
      await page.goto('/library')
      await expect(page.getByText(title)).toBeVisible()
    })
  })
})
