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
