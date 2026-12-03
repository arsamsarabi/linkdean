import { expect, test } from '@playwright/test'
import {
  createAbuseReport,
  createCategory,
  enableCategoryPublicLink,
  listAdminUsers,
  seedVerifiedInvitee,
  setUserAdmin,
  uniq,
} from './fixtures/api'

test.describe('Admin', () => {
  test.describe.configure({ mode: 'serial' })

  test.skip('ADM-01 @admin @p1: non-admin cannot open /admin — assert redirect or forbidden state is shown', async () => {})
  test.skip('ADM-02 @admin @p1: admin sees tabs General, Users, Reports, Bans, Invites, Quotas, Email, Screenshots, Search index — assert each ?tab= deep link shows its panel', async () => {})
  test.skip('ADM-03 @admin @p1: toggle open registration — assert /register reflects the setting', async () => {})
  test.skip('ADM-04 @admin @p1: create registration invite link — assert /register?invite= link is shown', async () => {})
  test.skip('ADM-05 @admin @p1: ban a user with reason and duration — assert user appears under Bans', async () => {})
  test.skip('ADM-06 @admin @p1: unban a user — assert user leaves Bans and can sign in', async () => {})

  test('ADM-07 @admin @p2: abuse report queue Dismiss, Hide content, Warn and Ban — assert report resolves with the chosen action', async ({
    page,
    baseURL,
  }) => {
    const victim = await seedVerifiedInvitee(baseURL!, { displayName: 'ADM-07 Victim' })
    const reporter = await seedVerifiedInvitee(baseURL!, { displayName: 'ADM-07 Reporter' })
    try {
      const folders = {
        dismiss: uniq('ADM-07 dismiss'),
        hide: uniq('ADM-07 hide'),
        warn: uniq('ADM-07 warn'),
        ban: uniq('ADM-07 ban'),
      }
      const ids = {
        dismiss: await createCategory(victim.request, folders.dismiss),
        hide: await createCategory(victim.request, folders.hide),
        warn: await createCategory(victim.request, folders.warn),
        ban: await createCategory(victim.request, folders.ban),
      }
      for (const id of Object.values(ids)) {
        await enableCategoryPublicLink(victim.request, id)
      }
      await createAbuseReport(reporter.request, { target_type: 'public_list', target_id: ids.dismiss })
      await createAbuseReport(reporter.request, { target_type: 'public_list', target_id: ids.hide })
      await createAbuseReport(reporter.request, { target_type: 'public_list', target_id: ids.warn })
      await createAbuseReport(reporter.request, { target_type: 'public_list', target_id: ids.ban })

      await page.goto('/admin?tab=reports')
      await expect(page.getByText('Abuse reports')).toBeVisible()

      const dismissRow = page
        .getByText(folders.dismiss, { exact: true })
        .locator('xpath=ancestor::div[contains(@class,"mantine-Stack-root")][1]')
      await dismissRow.getByRole('button', { name: 'Dismiss' }).click()
      await expect(page.getByText('Report dismissed')).toBeVisible()

      const hideRow = page
        .getByText(folders.hide, { exact: true })
        .locator('xpath=ancestor::div[contains(@class,"mantine-Stack-root")][1]')
      await hideRow.getByRole('button', { name: 'Hide content' }).click()
      await expect(page.getByText('Content hidden')).toBeVisible()

      const warnRow = page
        .getByText(folders.warn, { exact: true })
        .locator('xpath=ancestor::div[contains(@class,"mantine-Stack-root")][1]')
      await warnRow.getByRole('button', { name: 'Warn' }).click()
      const warnModal = page.getByRole('dialog', { name: 'Warn the user' })
      await warnModal.getByLabel('Warning').fill('Please stop spamming public lists.')
      await warnModal.getByRole('button', { name: 'Send warning' }).click()
      await expect(page.getByText('Warning recorded')).toBeVisible()

      const banRow = page
        .getByText(folders.ban, { exact: true })
        .locator('xpath=ancestor::div[contains(@class,"mantine-Stack-root")][1]')
      await banRow.getByRole('button', { name: 'Ban' }).click()
      const banModal = page.getByRole('dialog', { name: 'Ban the user' })
      await banModal.getByLabel('Ban reason').fill('Repeated spam on public lists')
      await banModal.getByRole('button', { name: 'Ban', exact: true }).click()
      await expect(page.getByText('User banned')).toBeVisible()
    } finally {
      await victim.request.dispose()
      await reporter.request.dispose()
    }
  })

  test('ADM-08 @admin @p2: promote and demote admin protects last admin — assert last admin demote is refused', async ({
    page,
    request,
    baseURL,
  }) => {
    const other = await seedVerifiedInvitee(baseURL!, { displayName: 'ADM-08 Other' })
    try {
      const usersBefore = await listAdminUsers(request)
      const me = usersBefore.find((u) => u.is_admin && !u.banned)
      expect(me).toBeTruthy()
      const otherId = (await listAdminUsers(request)).find((u) => u.email === other.email)?.id
      expect(otherId).toBeTruthy()

      await page.goto('/admin?tab=users')
      await expect(page.getByText(me!.email)).toBeVisible()
      const meRow = page
        .getByText(me!.email, { exact: true })
        .locator('xpath=ancestor::div[contains(@class,"mantine-Stack-root")][1]')
      // Sole admin: demote switch is disabled.
      await expect(meRow.getByRole('switch', { name: 'Admin' })).toBeDisabled()

      await setUserAdmin(request, otherId!, true)
      await page.reload()
      await page.goto('/admin?tab=users')
      const meRowPromoted = page
        .getByText(me!.email, { exact: true })
        .locator('xpath=ancestor::div[contains(@class,"mantine-Stack-root")][1]')
      // With a second admin, demote is allowed.
      await expect(meRowPromoted.getByRole('switch', { name: 'Admin' })).toBeEnabled()

      await setUserAdmin(request, otherId!, false)
      await page.reload()
      await page.goto('/admin?tab=users')
      const meRowAlone = page
        .getByText(me!.email, { exact: true })
        .locator('xpath=ancestor::div[contains(@class,"mantine-Stack-root")][1]')
      await expect(meRowAlone.getByRole('switch', { name: 'Admin' })).toBeDisabled()
    } finally {
      await other.request.dispose()
    }
  })
})
