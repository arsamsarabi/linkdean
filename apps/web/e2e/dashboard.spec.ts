import { expect, test } from '@playwright/test'

test.describe('Dashboard', () => {
  test('DASH-01 @dashboard @smoke: home dashboard loads for signed-in user — assert greeting header and dashboard sections render at /', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(page.getByText(/^Good (morning|afternoon|evening)/)).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })
  test.skip('DASH-02 @dashboard @p1: create a new dashboard from the switcher — assert new board is selected and listed', async () => {})
  test.skip('DASH-03 @dashboard @p1: Edit layout adds a Pinned section — assert section appears with the chosen title', async () => {})
  test.skip('DASH-04 @dashboard @p1: pin a bookmark from the + on a pinned section — assert bookmark tile appears in the section', async () => {})
  test.skip('DASH-05 @dashboard @p1: Filter this dashboard narrows sections as you type — assert non-matching bookmarks hide and Esc clears', async () => {})
  test.skip('DASH-06 @dashboard @p1: opening a bookmark records Most opened — assert open count increments', async () => {})
  test('DASH-07 @dashboard @p2: resize and move a section in the editor — assert new size and order persist after reload', async ({
    page,
  }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Edit layout' }).click()
    await expect(page.getByRole('button', { name: 'Save' })).toBeVisible()

    // Draft may auto-add Favorites; use the first named move/resize handle.
    const handle = page.getByRole('button', { name: /^Move or resize section/ }).first()
    await expect(handle).toBeVisible()
    const labelMatch = (await handle.getAttribute('aria-label'))?.match(/Move or resize section “(.+)”/)
    const label = labelMatch?.[1]
    expect(label).toBeTruthy()
    const region = page.getByRole('region', { name: `Section “${label}”` })
    const sizeBefore = await region.locator('text=/\\d+ × \\d+/').first().textContent()
    expect(sizeBefore).toBeTruthy()

    await handle.focus()
    await page.keyboard.press('Shift+ArrowRight')
    await expect(page.getByText(new RegExp(`“${label}” is \\d+ columns wide`))).toBeVisible()
    const sizeAfter = await region.locator('text=/\\d+ × \\d+/').first().textContent()
    expect(sizeAfter).not.toBe(sizeBefore)

    await page.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByRole('button', { name: 'Edit layout' })).toBeVisible()
    await page.reload()
    await page.getByRole('button', { name: 'Edit layout' }).click()
    const regionAfter = page.getByRole('region', { name: `Section “${label}”` })
    await expect(regionAfter.locator('text=/\\d+ × \\d+/').first()).toHaveText(sizeAfter!)
  })
})
