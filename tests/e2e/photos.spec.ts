import { expect } from '@playwright/test'
import { test } from './fixtures'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})
const unreadable = { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('bad photo') }

test('a failed upload requires a choice and can be saved with a fabric tag', async ({ page }) => {
  await page.getByRole('button', { name: 'Add piece' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Piece name').fill('Clay linen shirt')
  await dialog.getByLabel('Garment photo').setInputFiles(unreadable)
  await expect(dialog.getByRole('alert')).toContainText('could not be opened')
  const save = dialog.getByRole('button', { name: 'Save piece' })
  await expect(save).toBeDisabled()
  await dialog.getByRole('button', { name: 'Continue without a photo' }).click()
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await dialog.getByLabel('Color tone').selectOption('earth')
  await save.click()
  const piece = page.getByRole('button', { name: 'View Clay linen shirt' })
  await expect(piece.locator('span.fabric-card[data-tone="earth"]')).toBeVisible()
  await page.reload()
  await expect(piece.locator('span.fabric-card[data-tone="earth"]')).toBeVisible()
})

test('a failed replacement keeps the original photo when explicitly requested', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'View Olive Twill Overshirt' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Edit piece' }).click()
  await dialog.getByLabel('Garment photo').setInputFiles(unreadable)
  await expect(dialog.getByRole('alert')).toContainText('could not be opened')
  const save = dialog.getByRole('button', { name: 'Save changes' })
  await expect(save).toBeDisabled()
  await dialog.getByRole('button', { name: 'Keep current photo' }).click()
  await dialog.getByLabel('Piece name').fill('Olive shirt')
  await save.click()
  await expect(
    page.getByRole('button', { name: 'View Olive shirt' }).locator('img'),
  ).toHaveAttribute('src', /garments\/c1.jpg$/)
})
