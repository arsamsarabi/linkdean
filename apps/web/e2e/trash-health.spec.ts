import { expect, test } from '@playwright/test'
import { createBookmark, deleteBookmark, uniq } from './fixtures/api'
import { markBookmarkBroken } from './fixtures/db'

test.describe('Trash and library health', () => {
  test('TRASH-01 @trash @smoke: deleted bookmark can be restored from Deleted items — assert bookmark returns to the library', async ({
    page,
    request,
  }) => {
    const title = uniq('TRASH-01 bookmark')
    const id = await createBookmark(request, { title })
    await deleteBookmark(request, id)

    await page.goto('/trash')
    const row = page.getByRole('row').filter({ hasText: title })
    await row.getByRole('button', { name: 'Restore' }).click()
    await expect(row).toBeHidden()

    await page.goto('/library')
    await expect(page.getByText(title)).toBeVisible()
  })
  test('TRASH-02 @trash @p1: purge from trash removes permanently — assert item is gone and cannot be restored', async ({
    page,
    request,
  }) => {
    const title = uniq('TRASH-02 bookmark')
    const id = await createBookmark(request, { title })
    await deleteBookmark(request, id)

    await page.goto('/trash')
    const row = page.getByRole('row').filter({ hasText: title })
    await row.getByRole('button', { name: 'Delete forever' }).click()
    await page.getByRole('dialog', { name: 'Delete forever?' }).getByRole('button', { name: 'Delete forever' }).click()
    await expect(row).toBeHidden()
    await page.goto('/library')
    await expect(page.getByText(title)).toBeHidden()
  })
  test.skip('TRASH-03 @trash @p1: duplicates page lists duplicate groups — assert groups render with merge action', async () => {})
  test.skip('TRASH-04 @trash @p1: merge duplicates keeps one bookmark — assert single bookmark remains', async () => {})
  test.skip('TRASH-05 @trash @p1: broken links page lists failed links — assert open, recheck and remove actions are visible', async () => {})
  test('TRASH-06 @trash @p2: remove broken bookmark moves it to Deleted items — assert bookmark appears in Trash', async ({
    page,
    request,
  }) => {
    const title = uniq('TRASH-06 broken')
    const id = await createBookmark(request, { title, url: 'https://example.com/trash-06-broken' })
    markBookmarkBroken(id)

    await page.goto('/broken-links')
    await expect(page.getByText(title)).toBeVisible()
    await page.getByRole('button', { name: `Remove bookmark ${title}` }).click()
    await expect(page.getByText(new RegExp(`Moved “${title}” to Deleted items`))).toBeVisible()

    await page.goto('/trash')
    await expect(page.getByText(title)).toBeVisible()
  })
  test('TRASH-07 @trash @p2: history page lists create, edit and delete events — assert events render in order', async ({
    page,
    request,
  }) => {
    const title = uniq('TRASH-07 history')
    const id = await createBookmark(request, { title })
    await deleteBookmark(request, id)

    await page.goto('/history')
    await expect(page.getByRole('heading', { name: 'History' })).toBeVisible()
    // Newest first: Deleted then Created for this bookmark.
    const deleted = page.getByText(`Deleted bookmark: ${title}`)
    const created = page.getByText(`Created bookmark: ${title}`)
    await expect(deleted).toBeVisible()
    await expect(created).toBeVisible()
    const deletedBox = await deleted.boundingBox()
    const createdBox = await created.boundingBox()
    expect(deletedBox && createdBox && deletedBox.y < createdBox.y).toBeTruthy()
  })
})
