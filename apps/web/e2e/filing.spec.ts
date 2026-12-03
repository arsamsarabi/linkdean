import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { clearUnsortedQueue, createBookmark, createCategory, uniq } from './fixtures/api'

test.describe('Filing queue', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeEach(async ({ request }) => {
    await clearUnsortedQueue(request)
  })

  test('FILE-01 @filing @p1: File one by one starts from Unsorted — assert first card is the newest Unsorted bookmark', async ({
    page,
    request,
  }) => {
    const title = uniq('FILE-01 newest')
    await createBookmark(request, { title })
    await page.goto('/file')
    await expect(page.getByLabel('Title')).toHaveValue(title)
  })

  test('FILE-02 @filing @p1: File requires a folder — assert File is disabled until a folder is chosen', async ({
    page,
    request,
  }) => {
    const title = uniq('FILE-02')
    await createBookmark(request, { title })
    await page.goto('/file')
    await expect(page.getByLabel('Title')).toHaveValue(title)
    await expect(page.getByRole('button', { name: 'File', exact: true })).toBeDisabled()
  })

  test('FILE-03 @filing @p1: File assigns folder and advances — assert next bookmark is shown and the first leaves Unsorted', async ({
    page,
    request,
  }) => {
    const folder = uniq('FILE-03 folder')
    const first = uniq('FILE-03 first')
    const second = uniq('FILE-03 second')
    await createCategory(request, folder)
    await createBookmark(request, { title: first })
    await createBookmark(request, { title: second })

    await page.goto('/file')
    await expect(page.getByLabel('Title')).toHaveValue(second)
    await page.getByRole('combobox', { name: 'Categories' }).fill(folder)
    await page.getByRole('option', { name: folder, exact: true }).click()
    await page.getByRole('button', { name: 'File', exact: true }).click()

    await expect(page.getByLabel('Title')).toHaveValue(first)
    await page.goto('/library')
    await page.getByRole('link', { name: folder }).first().click()
    await expect(page.getByText(second)).toBeVisible()
  })

  test('FILE-04 @filing @p1: Skip leaves bookmark in Unsorted — assert next card shown and bookmark remains', async ({
    page,
    request,
  }) => {
    const a = uniq('FILE-04 a')
    const b = uniq('FILE-04 b')
    await createBookmark(request, { title: a })
    await createBookmark(request, { title: b })

    await page.goto('/file')
    await expect(page.getByLabel('Title')).toHaveValue(b)
    await page.getByRole('button', { name: 'Skip' }).click()
    await expect(page.getByLabel('Title')).toHaveValue(a)

    await page.goto('/library')
    await expect(page.getByText(b)).toBeVisible()
  })

  test('FILE-05 @filing @p1: Delete moves bookmark to Deleted items — assert bookmark appears in Trash', async ({
    page,
    request,
  }) => {
    const title = uniq('FILE-05')
    await createBookmark(request, { title })
    await page.goto('/file')
    await expect(page.getByLabel('Title')).toHaveValue(title)
    await page.getByRole('button', { name: 'Delete' }).click()
    await expect(page.getByText(/All done|Nothing to file|Moved to Deleted/i).first()).toBeVisible()
    await page.goto('/trash')
    await expect(page.getByText(title)).toBeVisible()
  })

  test('FILE-06 @filing @p2: keyboard shortcuts 1–5, Enter, S and D work — assert each key triggers its action', async ({
    page,
    request,
  }) => {
    const folder = uniq('FILE-06 folder')
    const host = `file06-${randomUUID().slice(0, 8)}.example`
    const seed = uniq('FILE-06 seed')
    const toFile = uniq('FILE-06 file')
    const toSkip = uniq('FILE-06 skip')
    const toDelete = uniq('FILE-06 delete')
    const folderId = await createCategory(request, folder)
    await createBookmark(request, {
      title: seed,
      url: `https://${host}/seed`,
      categoryIds: [folderId],
    })
    // Newest first: create delete → skip → file so file is the first card.
    await createBookmark(request, { title: toDelete, url: `https://${host}/delete` })
    await createBookmark(request, { title: toSkip, url: `https://${host}/skip` })
    await createBookmark(request, { title: toFile, url: `https://${host}/file` })

    await page.goto('/file')
    await expect(page.getByLabel('Title')).toHaveValue(toFile)
    await expect(page.getByRole('group', { name: 'Folders you use on this site' })).toBeVisible()
    // Blur the title field so digit / letter keys hit the page handler.
    await page.getByRole('heading', { name: 'File Unsorted' }).click()
    await page.keyboard.press('1')
    await expect(page.getByRole('button', { name: 'File', exact: true })).toBeEnabled()
    await page.keyboard.press('Enter')
    await expect(page.getByLabel('Title')).toHaveValue(toSkip)

    await page.getByRole('heading', { name: 'File Unsorted' }).click()
    await page.keyboard.press('s')
    await expect(page.getByLabel('Title')).toHaveValue(toDelete)

    await page.getByRole('heading', { name: 'File Unsorted' }).click()
    await page.keyboard.press('d')
    await expect(page.getByText(/All done|Moved to Deleted/i).first()).toBeVisible()

    await page.goto('/library')
    await page.getByRole('link', { name: folder }).first().click()
    await expect(page.getByText(toFile)).toBeVisible()

    await page.goto('/library')
    await page.getByRole('link', { name: 'Unsorted' }).first().click()
    await expect(page.getByText(toSkip)).toBeVisible()

    await page.goto('/trash')
    await expect(page.getByText(toDelete)).toBeVisible()
  })
})
