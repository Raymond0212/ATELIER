import { expect } from '@playwright/test'
import { test } from './fixtures'

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
})

test('dragging across the backdrop keeps the sheet open, tapping it dismisses', async ({
  page,
}) => {
  const dialog = page.getByRole('dialog')
  await page.getByRole('button', { name: 'View Olive Twill Overshirt' }).click()
  const photo = await dialog.locator('.detail-photo').boundingBox()
  if (!photo) throw new Error('Photo is missing')
  await page.mouse.move(190, photo.y + 42)
  await page.mouse.down()
  await page.mouse.move(190, 18, { steps: 8 })
  await page.mouse.up()
  await expect(dialog).toBeVisible()
  await page.mouse.move(50, 18)
  await page.mouse.down()
  await page.mouse.move(190, 18, { steps: 6 })
  await page.mouse.up()
  await expect(dialog).toBeVisible()
  await page.mouse.click(190, 18)
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'View Olive Twill Overshirt' })).toBeVisible()
})

test('Escape returns keyboard focus to the opening control', async ({ page }) => {
  const open = page.getByRole('button', { name: 'Add piece', exact: true })
  await open.focus()
  await open.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(open).toBeFocused()
})

test('the default piece form exposes both optional summaries above the save bar on a regular phone', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Add piece', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Piece name').fill('Wool shirt')
  const summary = dialog.locator('.piece-tags summary')
  await expect(summary).toHaveCount(2)
  const bounds = await dialog.evaluate((el) => ({
    top: el.getBoundingClientRect().top,
    bar: el.querySelector('.form-end')?.getBoundingClientRect().top ?? 0,
    options: [...el.querySelectorAll('.piece-tags summary')].map(
      (row) => row.getBoundingClientRect().bottom,
    ),
  }))
  expect(bounds.top).toBeGreaterThanOrEqual(28)
  for (const bottom of bounds.options) expect(bottom).toBeLessThanOrEqual(bounds.bar + 1)
})

test('the save bar keeps tabbed form controls visible on a short phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.getByRole('button', { name: 'Add piece', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Piece name').fill('Black tee')
  await dialog.getByLabel('Style').focus()
  const visited: string[] = []
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab')
    const focus = await dialog.evaluate((el) => {
      const target = document.activeElement
      if (!(target instanceof HTMLElement) || !el.contains(target)) return null
      const box = target.getBoundingClientRect()
      const center = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
      return {
        label: target.getAttribute('aria-label') || target.textContent?.trim(),
        visible: target.contains(center),
      }
    })
    if (!focus) break
    expect(focus.visible, focus.label).toBe(true)
    if (focus.label) visited.push(focus.label)
    if (focus.label === 'Season & occasion') break
  }
  expect(visited).toContain('Season & occasion')
  // Some WebKit settings tab through form fields but skip push buttons.
  const save = dialog.getByRole('button', { name: 'Save piece', exact: true })
  await save.focus()
  await expect(save).toBeFocused()
  await expect(save).toBeInViewport({ ratio: 0.99 })
})

test('unintended dismissal protects a draft and keeps its original fields', async ({ page }) => {
  await page.getByRole('button', { name: 'Add piece', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const name = dialog.getByLabel('Piece name')
  await name.fill('Cotton tuxedo shirt')
  await dialog.getByLabel('Style').selectOption('smart')
  await page.mouse.click(190, 18)
  await expect(dialog).toHaveAccessibleName('Discard changes?')
  await dialog.getByRole('button', { name: 'Keep editing' }).click()
  await expect(name).toHaveValue('Cotton tuxedo shirt')
  await expect(dialog.getByLabel('Style')).toHaveValue('smart')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveAccessibleName('Discard changes?')
  await page.keyboard.press('Escape')
  await expect(name).toHaveValue('Cotton tuxedo shirt')
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await dialog.getByRole('button', { name: 'Discard', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Closet (10)' })).toBeVisible()
})

test('protects a changed category alone but allows an unchanged form to close immediately', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'View Olive Twill Overshirt' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Edit piece' }).click()
  const category = dialog.getByLabel('Category')
  await category.selectOption('hat')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveAccessibleName('Discard changes?')
  await dialog.getByRole('button', { name: 'Keep editing' }).click()
  await category.selectOption('top')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})
