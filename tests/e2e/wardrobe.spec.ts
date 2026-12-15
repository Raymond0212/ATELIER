import { expect, type Page } from '@playwright/test'
import { test } from './fixtures'

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })
test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('cycles and pins a piece across filters, shuffle, matching and reload', async ({ page }) => {
  const nextTop = button(page, 'Next top')
  await nextTop.click()
  await expect(button(page, 'View Crisp White Oxford')).toBeVisible()
  await button(page, 'Lock top').click()
  await button(page, 'Street').click()
  await page.getByLabel('Weather preference').selectOption('warm')
  await button(page, 'Shuffle unlocked pieces').click()
  await button(page, 'Best Fit').click()
  await expect(button(page, 'View Crisp White Oxford')).toBeVisible()
  await expect(button(page, 'Unlock top')).toBeVisible()
  await page.reload()
  await expect(button(page, 'Street')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel('Weather preference')).toHaveValue('warm')
  await expect(button(page, 'View Crisp White Oxford')).toBeVisible()
  await button(page, 'Unlock top').click()
  await nextTop.click()
  await expect(button(page, 'View Heavyweight Black Tee')).toBeVisible()
})

test('stores a look and restores it from the archive', async ({ page }) => {
  await button(page, 'Save look').click()
  await expect(button(page, 'Unsave look')).toBeVisible()
  await button(page, 'Next top').click()
  await button(page, /^Saved/).click()
  await expect(page.getByRole('heading', { name: 'Saved Looks' })).toBeVisible()
  await button(page, 'Wear look').click()
  await expect(button(page, 'View Olive Twill Overshirt')).toBeVisible()
  await expect(button(page, 'Unsave look')).toBeVisible()
  await button(page, 'Unsave look').click()
  await expect(button(page, 'Save look')).toBeVisible()
  await button(page, /^Saved/).click()
  await expect(button(page, 'Wear look')).toHaveCount(0)
})

test('adds, edits and removes a garment with a local photo', async ({ page }) => {
  await button(page, 'Add piece').click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('input[type=file]').first().setInputFiles('public/garments/c1.jpg')
  await page.getByRole('button', { name: 'Use photo', exact: true }).click()
  await dialog.getByLabel('Piece name').fill('Green coat')
  await dialog.getByLabel('Category').selectOption('top')
  await dialog.getByRole('combobox', { name: 'Style', exact: true }).selectOption('street')
  await button(page, 'Save piece').click()
  await expect(button(page, 'View Green coat')).toBeVisible()
  await page.reload()
  await button(page, /^Closet/).click()
  await button(page, 'Tops').click()
  const coat = button(page, /Top · Street Green coat/i)
  await expect(coat.locator('img')).toHaveAttribute('src', /^blob:/)
  await coat.click()
  await button(page, 'Edit piece').click()
  await dialog.getByLabel('Piece name').fill('Field jacket')
  await button(page, 'Save changes').click()
  await expect(button(page, /Top · Street Field jacket/i)).toBeVisible()
  await button(page, /Field jacket/i).click()
  await button(page, 'Remove piece').click()
  await button(page, 'Remove from Closet').click()
  await expect(dialog).toHaveCount(0)
  await expect(button(page, /Field jacket/i)).toHaveCount(0)
  await page.reload()
  await button(page, /^Closet/).click()
  await expect(button(page, /Field jacket/i)).toHaveCount(0)
})

test('runs the installed production bundle and changes the wardrobe fully offline', async ({
  page,
  context,
}) => {
  test.skip(
    !(await page.evaluate(() => 'serviceWorker' in navigator)),
    'Service workers unavailable',
  )
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await context.setOffline(true)
  await page.reload()
  await button(page, 'Next top').click()
  await button(page, 'Save look').click()
  await expect(button(page, 'Unsave look')).toBeVisible()
  await page.reload()
  await expect(button(page, 'View Crisp White Oxford')).toBeVisible()
  await expect(button(page, 'Unsave look')).toBeVisible()
  await expect
    .poll(() =>
      page
        .locator('img:visible')
        .evaluateAll((images) => images.every((img) => (img as HTMLImageElement).naturalWidth > 0)),
    )
    .toBe(true)
})
