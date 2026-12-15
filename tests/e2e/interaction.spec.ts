import { expect, type Locator, type Page } from '@playwright/test'
import { test } from './fixtures'

async function drag(page: Page, locator: Locator, dx: number, dy = 0) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('The gesture target is not visible')
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 9 })
  await page.mouse.up()
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('a horizontal drag moves only one row, a tap opens details, Escape closes them', async ({
  page,
}) => {
  const top = page.getByRole('region', { name: 'Top', exact: true })
  const button = top.locator('.current')
  await drag(page, button, -90)
  await expect(button).toHaveAccessibleName('View Crisp White Oxford')
  await expect(page.getByRole('button', { name: 'View Sand Pleated Trousers' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await drag(page, button, 90)
  await expect(button).toHaveAccessibleName('View Olive Twill Overshirt')
  await button.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await button.focus()
  await page.keyboard.press('ArrowLeft')
  await expect(button).toHaveAccessibleName('View Navy Merino Crewneck')
  await expect(button).toBeFocused()
})

test('vertical movement and a drag on a locked row do not navigate or open details', async ({
  page,
}) => {
  const top = page.getByRole('button', { name: 'View Olive Twill Overshirt' })
  await drag(page, top, -5, 62)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: 'Lock top' }).click()
  await drag(page, top, -55)
  await expect(top).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('color guides use the current pieces without overwriting any selections', async ({ page }) => {
  const open = page.getByRole('button', { name: /^(Read The Edit|Open The Edit)$/ })
  await open.click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Next guide' }).click()
  await expect(dialog.getByRole('heading', { name: 'Analogous colors' })).toBeVisible()
  await expect(dialog).toContainText('Olive Twill Overshirt')
  await expect(dialog.getByRole('button', { name: /Wear|Restore/ })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('button', { name: 'View Olive Twill Overshirt' })).toBeVisible()
})

test('the score explains the selected preferences and can be exited with a keyboard', async ({
  page,
}) => {
  const score = page.getByRole('button', { name: /Explain .* match/i })
  await page.getByRole('button', { name: 'Smart', exact: true }).click()
  await page.getByLabel('Weather preference').selectOption('cool')
  await score.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText(/smart/i)
  await expect(dialog).toContainText(/cool/i)
  await page.keyboard.press('Escape')
  await expect(score).toBeFocused()
})

test('invalid uploads are recoverable and blank names cannot be saved', async ({ page }) => {
  await page.getByRole('button', { name: 'Add piece' }).click()
  const dialog = page.getByRole('dialog')
  const input = dialog.locator('input[type=file]').first()
  await dialog.getByLabel('Piece name').fill('   ')
  await expect(dialog.getByRole('button', { name: 'Save piece' })).toBeDisabled()
  await input.setInputFiles({
    name: 'broken.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('bad contents'),
  })
  await expect(dialog.getByRole('alert')).toContainText('could not be opened')
  await input.setInputFiles('public/garments/h1.jpg')
  await page.getByRole('button', { name: 'Use photo', exact: true }).click()
  await expect(dialog.getByAltText('Garment preview')).toBeVisible()
  await expect(dialog.getByRole('alert')).toHaveCount(0)
})

test('one suggested swap changes only that garment and improves the match', async ({ page }) => {
  const score = page.getByRole('button', { name: /Explain .* match/i })
  const initial = Number((await score.innerText()).match(/\d+/)?.[0])
  await score.click()
  const dialog = page.getByRole('dialog')
  const swap = dialog.getByRole('button', { name: /Swap .+ match/i })
  await expect(swap).toBeVisible()
  const suggested = await swap.locator('.suggestion-title').textContent()
  await swap.click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: `View ${suggested}` })).toBeVisible()
  await expect
    .poll(async () => Number((await score.innerText()).match(/\d+/)?.[0]))
    .toBeGreaterThan(initial)
  await expect(page.getByRole('button', { name: 'View Olive Twill Overshirt' })).toBeVisible()
})

test('leaving the hat out is respected by all automated outfit changes', async ({ page }) => {
  await page.getByRole('button', { name: 'View Charcoal Wool Cap' }).click()
  await page.getByRole('button', { name: /Leave out hat/i }).click()
  const include = page.getByRole('button', { name: 'Include Hat' })
  await expect(include).toBeVisible()
  for (const name of ['Shuffle unlocked pieces', 'Best Fit', 'Street']) {
    await page.getByRole('button', { name, exact: true }).click()
    await expect(include).toBeVisible()
  }
  await include.click()
  await expect(page.getByRole('button', { name: 'Lock hat' })).toBeVisible()
})

test('top caption tracks the garment and opens its details on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const tag = page.locator('[data-category="top"] .category-name')
  await expect(tag).toBeVisible()
  await expect(tag).toHaveText('Top')
  await expect(page.locator('[data-category="bottom"] .category-name')).toHaveText('Bottom')
  await expect(page.getByText('Olive Twill Overshirt', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Next top' }).click()
  const caption = page.getByText('Crisp White Oxford', { exact: true })
  await expect(caption).toBeVisible()
  await caption.click()
  await expect(page.getByRole('dialog')).toContainText('Crisp White Oxford')
})

test('a garment enters from the selected side and reduced motion removes the slide', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.addStyleTag({
    content: '.current-photo, .peek {animation-play-state: paused !important}',
  })
  const row = page.getByRole('region', { name: 'Top', exact: true })
  const offset = () =>
    row.locator('.current-photo').evaluate((el) => {
      const frame = el.parentElement?.getBoundingClientRect()
      if (!frame) throw new Error('Missing current item')
      const photo = el.getBoundingClientRect()
      return (photo.left + photo.right - frame.left - frame.right) / 2
    })
  await row.getByRole('button', { name: 'Next top' }).click()
  expect(await offset()).toBeGreaterThan(16)
  const preview = row.locator('.forward .peek')
  if (await preview.isVisible()) {
    const frame = await row.boundingBox()
    expect((await preview.boundingBox())?.x).toBeGreaterThan((frame?.x ?? 0) + (frame?.width ?? 0))
  }
  await row.getByRole('button', { name: 'Previous top' }).click()
  expect(await offset()).toBeLessThan(-16)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await row.getByRole('button', { name: 'Next top' }).click()
  expect(Math.abs(await offset())).toBeLessThan(1)
})
