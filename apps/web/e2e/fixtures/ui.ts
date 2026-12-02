import { expect, type Browser, type Locator, type Page } from '@playwright/test'
import { E2E_PASSWORD } from './api'

/**
 * The bookmark card (grid/list/search result) whose title reads exactly `title`.
 * Title sits in a Group with "Bookmark actions"; climb to the Mantine Card so folder chips
 * (siblings below that Group) stay in scope.
 */
export function bookmarkCard(page: Page, title: string): Locator {
  return page
    .getByRole('link', { name: title, exact: true })
    .locator('xpath=ancestor::div[contains(@class,"mantine-Card-root")][1]')
}

/** The settings vault card (Paper) whose heading text is exactly `name`. */
export function vaultSettingsCard(page: Page, name: string): Locator {
  return page.getByText(name, { exact: true }).locator('xpath=ancestor::div[contains(@class,"mantine-Paper-root")][1]')
}

/** Opens Explorer and the Share drawer for an owned folder tile. */
export async function openFolderShareDrawer(page: Page, folderName: string): Promise<Locator> {
  await page.goto('/library')
  await page.getByRole('button', { name: 'Explorer', exact: true }).click()
  await expect(page.getByRole('button', { name: `Actions for ${folderName}` })).toBeVisible()
  await page.getByRole('button', { name: `Actions for ${folderName}` }).click()
  await page.getByRole('menuitem', { name: 'Share' }).click()
  const drawer = page.getByRole('dialog', { name: `Share “${folderName}”` })
  await expect(drawer).toBeVisible()
  return drawer
}

/** Signs in through the UI (clears cookies first so the setup storageState does not stick). */
export async function signInAs(page: Page, email: string, password: string = E2E_PASSWORD): Promise<void> {
  await page.context().clearCookies()
  await page.goto('/login')
  await page.evaluate(() => localStorage.removeItem('linkdean_signed_in'))
  await page.getByLabel('Email').fill(email)
  await page.getByRole('textbox', { name: 'Password' }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.evaluate(() => localStorage.setItem('linkdean_signed_in', '1'))
  await expect(page.getByRole('link', { name: 'Library' }).first()).toBeVisible()
}

/** Isolated browser context for a second user so the owner's storageState stays intact. */
export async function inviteePage(
  browser: Browser,
  email: string,
  opts: { password?: string; baseURL?: string } = {}
): Promise<{ page: Page; close: () => Promise<void> }> {
  const context = await browser.newContext({
    baseURL: opts.baseURL,
    storageState: { cookies: [], origins: [] },
  })
  const page = await context.newPage()
  await signInAs(page, email, opts.password ?? E2E_PASSWORD)
  return { page, close: () => context.close() }
}
