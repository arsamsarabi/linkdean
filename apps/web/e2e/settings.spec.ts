import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { credentialsFile, E2E_PASSWORD } from './fixtures/api'

test.describe('Settings', () => {
  test.skip('SET-01 @settings @p1: settings tabs open via ?tab= — assert each tab deep link shows its panel', async () => {})
  test.skip('SET-02 @settings @p1: create API key shows plaintext once — assert ldk_ key is visible once and listed masked after', async () => {})
  test.skip('SET-03 @settings @p1: export bookmarks as Netscape HTML and JSON — assert download starts for each format', async () => {})
  test.skip('SET-04 @settings @p1: import Netscape HTML adds bookmarks — assert imported count is shown and bookmarks appear', async () => {})
  test.skip('SET-05 @settings @p1: import duplicate review offers Skip, Replace, Merge, Import anyway — assert choices apply per row and for all', async () => {})
  test.skip('SET-06 @settings @p1: profile edit changes display name and bio — assert new name shows in header and profile', async () => {})
  test.skip('SET-07 @settings @p1: change password signs out other sessions — assert new password works and old fails', async () => {})
  test('SET-08 @settings @p2: schedule account deletion with confirm and cancel it — assert grace banner shows and cancel clears it', async ({
    page,
  }) => {
    const { email } = JSON.parse(readFileSync(credentialsFile, 'utf8')) as { email: string }
    await page.goto('/settings')
    await page.getByRole('tab', { name: 'General' }).click()
    await page.getByRole('button', { name: 'Delete account…' }).click()
    const dialog = page.getByRole('dialog', { name: 'Delete account' })
    await expect(dialog).toBeVisible()
    await dialog.getByLabel(new RegExp(`Type ${email} to confirm`)).fill(email)
    await dialog.getByLabel('Current password').fill(E2E_PASSWORD)
    await dialog.getByRole('button', { name: 'Delete account' }).click()
    await expect(page.getByText('Deletion scheduled')).toBeVisible()
    await expect(page.getByText(/Your account and everything in it will be deleted on/)).toBeVisible()

    await page.getByRole('button', { name: 'Cancel deletion' }).click()
    await expect(page.getByText('Account deletion cancelled')).toBeVisible()
    await expect(page.getByText('Deletion scheduled')).toBeHidden()
    await expect(page.getByRole('button', { name: 'Delete account…' })).toBeVisible()
  })
  test.skip('SET-09 @settings @p1: revoke API key — assert key leaves the list', async () => {})
})
