import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import {
  acceptShareInvite,
  createBookmark,
  createCategory,
  createCategoryShare,
  credentialsFile,
  listShareInvites,
  seedVerifiedInvitee,
  uniq,
} from './fixtures/api'
import { bookmarkCard, inviteePage, openFolderShareDrawer } from './fixtures/ui'

test.describe('Share', () => {
  test.describe.configure({ mode: 'serial' })

  test('SHARE-01 @share @p1: share folder with read access to another user — assert invitee sees an invite in notifications', async ({
    page,
    request,
    browser,
    baseURL,
  }) => {
    const folder = uniq('SHARE-01 folder')
    const invitee = await seedVerifiedInvitee(baseURL!)
    try {
      await createCategory(request, folder)
      const drawer = await openFolderShareDrawer(page, folder)
      await drawer.getByLabel('Email').fill(invitee.email)
      await drawer.getByRole('button', { name: 'Invite' }).click()
      await expect(drawer.getByText(invitee.email)).toBeVisible()
      await expect(drawer.getByText(/Pending/i)).toBeVisible()

      const { page: inviteeUi, close } = await inviteePage(browser, invitee.email, { baseURL })
      try {
        await inviteeUi.getByRole('button', { name: /^Notifications/ }).click()
        await expect(inviteeUi.getByRole('dialog', { name: 'Notifications' })).toBeVisible()
        await expect(inviteeUi.getByText(new RegExp(`invited you to folder “${folder}” \\(read-only\\)`))).toBeVisible()
        await expect(inviteeUi.getByRole('button', { name: 'Accept' })).toBeVisible()
        await expect(inviteeUi.getByRole('button', { name: 'Decline' })).toBeVisible()
      } finally {
        await close()
      }
    } finally {
      await invitee.request.dispose()
    }
  })

  test('SHARE-02 @share @p1: invitee accepts share and sees folder — assert folder appears under Shared and in the library', async ({
    request,
    browser,
    baseURL,
  }) => {
    const folder = uniq('SHARE-02 folder')
    const bookmark = uniq('SHARE-02 bookmark')
    const invitee = await seedVerifiedInvitee(baseURL!)
    try {
      const categoryId = await createCategory(request, folder)
      await createBookmark(request, { title: bookmark, categoryIds: [categoryId] })
      const share = await createCategoryShare(request, categoryId, invitee.email, 'read')
      expect(share.status).toBe('pending')
      expect(share.inviteId).toBeTruthy()

      const { page: inviteeUi, close } = await inviteePage(browser, invitee.email, { baseURL })
      try {
        await inviteeUi.goto('/shared')
        await expect(inviteeUi.getByRole('heading', { name: 'Waiting for you' })).toBeVisible()
        await expect(inviteeUi.getByText(new RegExp(`invited you to folder “${folder}” \\(read-only\\)`))).toBeVisible()
        await inviteeUi.getByRole('button', { name: 'Accept' }).click()
        await expect(inviteeUi.getByText('Invite accepted')).toBeVisible()

        await expect(inviteeUi.getByRole('heading', { name: 'Shared with me' })).toBeVisible()
        await expect(inviteeUi.getByRole('link', { name: folder })).toBeVisible()

        await inviteeUi.goto('/library')
        await inviteeUi.getByRole('button', { name: 'Explorer', exact: true }).click()
        await expect(inviteeUi.getByRole('heading', { name: 'Shared with you' })).toBeVisible()
        await expect(inviteeUi.getByRole('button', { name: new RegExp(`Open folder ${folder}`) })).toBeVisible()
        await inviteeUi.getByRole('button', { name: new RegExp(`Open folder ${folder}`) }).click()
        await expect(inviteeUi.getByText(bookmark)).toBeVisible()
      } finally {
        await close()
      }
    } finally {
      await invitee.request.dispose()
    }
  })

  test('SHARE-03 @share @p1: read-only invitee cannot edit shared bookmarks — assert edit actions are hidden or disabled', async ({
    request,
    browser,
    baseURL,
  }) => {
    const folder = uniq('SHARE-03 folder')
    const bookmark = uniq('SHARE-03 bookmark')
    const invitee = await seedVerifiedInvitee(baseURL!)
    try {
      const categoryId = await createCategory(request, folder)
      await createBookmark(request, { title: bookmark, categoryIds: [categoryId] })
      const share = await createCategoryShare(request, categoryId, invitee.email, 'read')
      expect(share.inviteId).toBeTruthy()

      const invites = await listShareInvites(invitee.request)
      const pending = invites.find((i) => i.id === share.inviteId)
      expect(pending).toBeTruthy()
      await acceptShareInvite(invitee.request, share.inviteId!)

      const { page: inviteeUi, close } = await inviteePage(browser, invitee.email, { baseURL })
      try {
        await inviteeUi.goto('/library')
        await inviteeUi.getByRole('button', { name: 'Explorer', exact: true }).click()
        await inviteeUi.getByRole('button', { name: new RegExp(`Open folder ${folder}`) }).click()
        await expect(inviteeUi.getByText(bookmark)).toBeVisible()

        await bookmarkCard(inviteeUi, bookmark).getByRole('button', { name: 'Bookmark actions' }).click()
        await expect(inviteeUi.getByRole('menuitem', { name: 'Edit' })).toHaveCount(0)
        await expect(inviteeUi.getByRole('menuitem', { name: 'Delete' })).toHaveCount(0)
      } finally {
        await close()
      }
    } finally {
      await invitee.request.dispose()
    }
  })

  test('SHARE-04 @share @p1: owner revokes share — assert folder disappears for the invitee', async ({
    page,
    request,
    browser,
    baseURL,
  }) => {
    const folder = uniq('SHARE-04 folder')
    const invitee = await seedVerifiedInvitee(baseURL!)
    try {
      const categoryId = await createCategory(request, folder)
      const share = await createCategoryShare(request, categoryId, invitee.email, 'read')
      expect(share.inviteId).toBeTruthy()
      await acceptShareInvite(invitee.request, share.inviteId!)

      const drawer = await openFolderShareDrawer(page, folder)
      await expect(drawer.getByText(invitee.email)).toBeVisible()
      await drawer.getByRole('button', { name: 'Revoke share' }).click()
      await expect(page.getByText('Access revoked')).toBeVisible()
      await expect(drawer.getByText(invitee.email)).toHaveCount(0)

      const { page: inviteeUi, close } = await inviteePage(browser, invitee.email, { baseURL })
      try {
        await inviteeUi.goto('/shared')
        await expect(inviteeUi.getByRole('link', { name: folder })).toHaveCount(0)
        await inviteeUi.goto('/library')
        await inviteeUi.getByRole('button', { name: 'Explorer', exact: true }).click()
        await expect(inviteeUi.getByRole('button', { name: new RegExp(`Open folder ${folder}`) })).toHaveCount(0)
      } finally {
        await close()
      }
    } finally {
      await invitee.request.dispose()
    }
  })

  test('SHARE-05 @share @p1: enable public list link from Share drawer — assert /l/{slug} link is shown and copyable', async ({
    page,
    request,
  }) => {
    const folder = uniq('SHARE-05 folder')
    await createCategory(request, folder)
    const drawer = await openFolderShareDrawer(page, folder)

    await drawer.getByRole('switch', { name: 'Enable public URL' }).click()
    await expect(page.getByText('Public link enabled')).toBeVisible()

    const link = drawer.getByLabel('Link')
    await expect(link).toBeVisible()
    await expect(link).toHaveValue(/\/l\/[A-Za-z0-9_-]+/)
    await expect(drawer.getByRole('button', { name: 'Copy public link' })).toBeVisible()
    await expect(drawer.locator('code')).toHaveText(/\/l\/[A-Za-z0-9_-]+/)
  })

  test('SHARE-06 @share @p2: save a shared bookmark to my library — assert copy lands in Unsorted', async ({
    request,
    browser,
    baseURL,
  }) => {
    const folder = uniq('SHARE-06 folder')
    const bookmark = uniq('SHARE-06 bookmark')
    const invitee = await seedVerifiedInvitee(baseURL!)
    try {
      const categoryId = await createCategory(request, folder)
      await createBookmark(request, { title: bookmark, categoryIds: [categoryId] })
      const share = await createCategoryShare(request, categoryId, invitee.email, 'read')
      expect(share.inviteId).toBeTruthy()
      await acceptShareInvite(invitee.request, share.inviteId!)

      const { page: inviteeUi, close } = await inviteePage(browser, invitee.email, { baseURL })
      try {
        await inviteeUi.goto('/library')
        await inviteeUi.getByRole('button', { name: 'Explorer', exact: true }).click()
        await inviteeUi.getByRole('button', { name: new RegExp(`Open folder ${folder}`) }).click()
        await expect(inviteeUi.getByText(bookmark)).toBeVisible()
        await bookmarkCard(inviteeUi, bookmark).getByRole('button', { name: 'Bookmark actions' }).click()
        await inviteeUi.getByRole('menuitem', { name: 'Save to my library' }).click()
        await expect(inviteeUi.getByText('Saved to your library (Unsorted)')).toBeVisible()

        await inviteeUi.goto('/library')
        await inviteeUi.getByRole('link', { name: 'Unsorted' }).first().click()
        await expect(inviteeUi.getByText(bookmark)).toBeVisible()
      } finally {
        await close()
      }
    } finally {
      await invitee.request.dispose()
    }
  })

  test('SHARE-07 @share @p2: Shared page lists invites, shared with me and shared by me — assert all three groups render with counts', async ({
    request,
    browser,
    baseURL,
  }) => {
    const pendingFolder = uniq('SHARE-07 pending')
    const withMeFolder = uniq('SHARE-07 with-me')
    const byMeFolder = uniq('SHARE-07 by-me')
    const invitee = await seedVerifiedInvitee(baseURL!)
    try {
      const pendingId = await createCategory(request, pendingFolder)
      const withMeId = await createCategory(request, withMeFolder)
      const pendingShare = await createCategoryShare(request, pendingId, invitee.email, 'read')
      const withMeShare = await createCategoryShare(request, withMeId, invitee.email, 'read')
      expect(pendingShare.inviteId).toBeTruthy()
      expect(withMeShare.inviteId).toBeTruthy()
      await acceptShareInvite(invitee.request, withMeShare.inviteId!)

      // Invitee shares a folder back so "Shared by me" is non-empty on their /shared page.
      const byMeId = await createCategory(invitee.request, byMeFolder)
      const { email: ownerEmail } = JSON.parse(readFileSync(credentialsFile, 'utf8')) as { email: string }
      await createCategoryShare(invitee.request, byMeId, ownerEmail, 'read')

      const { page: inviteeUi, close } = await inviteePage(browser, invitee.email, { baseURL })
      try {
        await inviteeUi.goto('/shared')
        await expect(inviteeUi.getByRole('heading', { name: 'Waiting for you' })).toBeVisible()
        await expect(
          inviteeUi.getByText(new RegExp(`invited you to folder “${pendingFolder}” \\(read-only\\)`))
        ).toBeVisible()
        await expect(inviteeUi.getByRole('heading', { name: 'Shared with me' })).toBeVisible()
        await expect(inviteeUi.getByRole('link', { name: withMeFolder })).toBeVisible()
        await expect(inviteeUi.getByRole('heading', { name: 'Shared by me' })).toBeVisible()
        await expect(inviteeUi.getByRole('link', { name: byMeFolder })).toBeVisible()
      } finally {
        await close()
      }
    } finally {
      await invitee.request.dispose()
    }
  })

  test('SHARE-08 @share @p1: invitee declines share — assert nothing appears in the invitee library', async ({
    request,
    browser,
    baseURL,
  }) => {
    const folder = uniq('SHARE-08 folder')
    const invitee = await seedVerifiedInvitee(baseURL!)
    try {
      const categoryId = await createCategory(request, folder)
      const share = await createCategoryShare(request, categoryId, invitee.email, 'read')
      expect(share.inviteId).toBeTruthy()

      const { page: inviteeUi, close } = await inviteePage(browser, invitee.email, { baseURL })
      try {
        await inviteeUi.goto('/shared')
        await expect(inviteeUi.getByText(new RegExp(`invited you to folder “${folder}” \\(read-only\\)`))).toBeVisible()
        await inviteeUi.getByRole('button', { name: 'Decline' }).click()
        await expect(inviteeUi.getByText('Invite declined')).toBeVisible()
        await expect(inviteeUi.getByText(new RegExp(`invited you to folder “${folder}”`))).toHaveCount(0)
        await expect(inviteeUi.getByRole('link', { name: folder })).toHaveCount(0)

        await inviteeUi.goto('/library')
        await inviteeUi.getByRole('button', { name: 'Explorer', exact: true }).click()
        await expect(inviteeUi.getByRole('button', { name: new RegExp(`Open folder ${folder}`) })).toHaveCount(0)
      } finally {
        await close()
      }
    } finally {
      await invitee.request.dispose()
    }
  })

  test('SHARE-09 @share @p2: like, rate and comment on a shared bookmark — assert counts update and owner is notified', async ({
    request,
    browser,
    baseURL,
    page,
  }) => {
    const folder = uniq('SHARE-09 folder')
    const bookmark = uniq('SHARE-09 bookmark')
    const comment = uniq('SHARE-09 comment')
    const invitee = await seedVerifiedInvitee(baseURL!, { displayName: 'Share Nine' })
    try {
      const categoryId = await createCategory(request, folder)
      await createBookmark(request, { title: bookmark, categoryIds: [categoryId] })
      const share = await createCategoryShare(request, categoryId, invitee.email, 'read')
      expect(share.inviteId).toBeTruthy()
      await acceptShareInvite(invitee.request, share.inviteId!)

      const { page: inviteeUi, close } = await inviteePage(browser, invitee.email, { baseURL })
      try {
        await inviteeUi.goto('/library')
        await inviteeUi.getByRole('button', { name: 'Explorer', exact: true }).click()
        await inviteeUi.getByRole('button', { name: new RegExp(`Open folder ${folder}`) }).click()
        await expect(inviteeUi.getByText(bookmark)).toBeVisible()
        await bookmarkCard(inviteeUi, bookmark).getByRole('button', { name: 'Bookmark actions' }).click()
        await inviteeUi.getByRole('menuitem', { name: 'Likes & comments' }).click()
        const drawer = inviteeUi.getByRole('dialog', { name: 'Shared activity' })
        await expect(drawer).toBeVisible()
        await drawer.getByRole('button', { name: 'Like' }).click()
        await expect(drawer.getByRole('button', { name: 'Unlike' })).toBeVisible()
        await expect(drawer.getByText('1', { exact: true }).first()).toBeVisible()
        // Mantine Rating: fourth star = 4/5
        await drawer.locator('.mantine-Rating-symbolBody').nth(3).click()
        await expect(drawer.getByText(/avg 4\.0 \(1\)/)).toBeVisible()
        await drawer.getByPlaceholder('Write a comment…').fill(comment)
        await drawer.getByRole('button', { name: 'Comment' }).click()
        await expect(drawer.getByText(comment)).toBeVisible()
        await expect(drawer.getByText('Comments (1)')).toBeVisible()
      } finally {
        await close()
      }

      await page.goto('/library')
      await page.getByRole('button', { name: /^Notifications/ }).click()
      const notes = page.getByRole('dialog', { name: 'Notifications' })
      await expect(notes).toBeVisible()
      await expect(notes.getByText(new RegExp(`liked “${bookmark}”`))).toBeVisible()
      await expect(notes.getByText(new RegExp(`commented on “${bookmark}”`))).toBeVisible()
      await expect(notes.getByText(new RegExp(`rated “${bookmark}” 4/5`))).toBeVisible()
    } finally {
      await invitee.request.dispose()
    }
  })
})
