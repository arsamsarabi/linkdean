import { expect, test } from '@playwright/test'
import { createCategory, enableCategoryPublicLink, uniq } from './fixtures/api'

test.describe('Public pages', () => {
  test.skip('PUB-01 @public @p1: public list /l/:slug loads without sign-in — assert list title and bookmarks are visible', async () => {})
  test.skip('PUB-02 @public @p1: revoked or rotated public link shows not found — assert 404 state is visible', async () => {})
  test.skip('PUB-03 @public @p1: public list hides notes and vault content — assert notes are absent', async () => {})
  test('PUB-04 @public @p2: signed-in user sees Report on public list — assert report control opens dialog', async ({
    page,
    request,
  }) => {
    const folder = uniq('PUB-04 list')
    const categoryId = await createCategory(request, folder)
    const slug = await enableCategoryPublicLink(request, categoryId)

    await page.goto(`/l/${slug}`)
    await expect(page.getByRole('heading', { name: folder })).toBeVisible()
    await page.getByRole('button', { name: 'Report' }).click()
    await expect(page.getByRole('dialog', { name: /Report list/i })).toBeVisible()
  })
})
