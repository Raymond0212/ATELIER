import { readFile } from 'node:fs/promises'
import { expect, type Page, test } from '@playwright/test'
import { initial } from '../../src/domain/collection'
import type { Piece } from '../../src/domain/types'
import { saveLook } from '../../src/domain/wardrobe'
import { createBackup } from '../../src/storage/backup'
import { seed } from './fixtures'

const dress: Piece = {
  id: 'slip',
  name: 'Checked dress',
  photo: 'fabric',
  category: 'dress',
  tone: 'earth',
  style: 'smart',
  weather: 'mild',
  seasons: ['winter'],
  occasions: ['work'],
  colors: ['#37324f', '#78bb99'],
}
const cap: Piece = { ...dress, id: 'beanie', photo: null, category: 'hat', name: 'Beanie' }
const top: Piece = { ...dress, id: 'top', photo: null, category: 'top', name: 'Existing blouse' }
const local = {
  ...initial,
  closet: [top],
  outfit: { ...initial.outfit, top: top.id },
  locks: ['top' as const],
}
const backup = saveLook(
  {
    ...initial,
    closet: [dress],
    archived: [cap],
    outfit: { ...initial.outfit, dress: dress.id },
    preferences: { style: 'all', weather: 'cool', occasion: 'work', season: 'winter' },
    profile: { swatch: '#c67842', warmth: 'cool', effect: 'bold' },
  },
  'Gala',
)
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function review(page: Page) {
  const jpeg = new Blob([await readFile('public/garments/c2.jpg')], { type: 'image/jpeg' })
  const file = await createBackup(backup, async () => jpeg, 'with-profile')
  await button(page, 'Manage closet').click()
  await page.getByLabel('Restore backup').setInputFiles({
    name: 'trip.zip',
    mimeType: file.type,
    buffer: Buffer.from(await file.arrayBuffer()),
  })
  const dialog = page.getByRole('dialog')
  await expect(dialog).toHaveAccessibleName('Restore backup?')
  return dialog
}

test('add only new pieces and looks offline, undo, then merge again without duplicates', async ({
  page,
  context,
}) => {
  await seed(page, local)
  await page.goto('/#closet')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  const tap = (name: string) => button(page, name).click()
  const dialog = await review(page)
  await expect(dialog).toContainText('1 piece · 1 archived · 1 saved look')
  await tap('Add new items')
  await expect(dialog).toHaveCount(0)
  await expect(button(page, 'Closet (2)')).toBeVisible()
  await tap('Undo')
  await expect(button(page, 'Closet (1)')).toBeVisible()
  await expect(button(page, 'Saved (0)')).toBeVisible()
  await review(page)
  await tap('Add new items')
  await expect(dialog).toHaveCount(0)
  await page.reload()
  await expect(
    page.locator('.closet-item').filter({ hasText: 'Checked dress' }).locator('img'),
  ).toHaveAttribute('src', /^blob:/)
  await review(page)
  await expect(dialog).toContainText('Nothing new to add')
  await expect(button(page, 'Add new items')).toHaveCount(0)
  await tap('Cancel')
  await expect(page.getByLabel(/Include my skin swatch/)).toHaveCount(0)
  await tap('Close')
  await tap('Lookbook')
  await expect(button(page, 'Unlock top')).toBeVisible()
  await expect(button(page, 'View Existing blouse')).toBeVisible()
  await tap('Saved (1)')
  await expect(page.locator('.look')).toContainText('Gala')
  await expect(page.locator('.look')).toContainText('Work · Winter')
  await tap('Wear look')
  await expect(button(page, 'View Checked dress').locator('img')).toBeVisible()
})

test('a stale ZIP preview cannot replace a second tab’s newer closet without another review', async ({
  page,
  context,
}) => {
  await seed(page, local)
  await page.goto('/#closet')
  const dialog = await review(page)
  const other = await context.newPage()
  await other.goto('/')
  await button(other, 'Add piece').click()
  await other.getByLabel('Piece name').fill('Late addition')
  await button(other, 'Save piece').click()
  await expect(button(other, 'Closet (2)')).toBeVisible()
  await page.bringToFront()
  await expect(dialog.getByRole('alert')).toContainText(/changed/)
  await expect(button(page, 'Replace wardrobe')).toBeDisabled()
  await expect(button(page, 'Add new items')).toBeDisabled()
  await button(page, 'Review again').click()
  await expect(dialog).toContainText('2 pieces')
  await button(page, 'Add new items').click()
  await expect(dialog).toHaveCount(0)
  await expect(button(page, 'Closet (3)')).toBeVisible()
  await expect(page.locator('main')).toContainText('Late addition')
  await other.close()
})

test('replacing a populated closet needs an explicit second action and can be cancelled', async ({
  page,
}) => {
  await seed(page, local)
  await page.goto('/#closet')
  const dialog = await review(page)
  const press = (name: string) => button(page, name).click()
  await press('Replace wardrobe')
  const confirmation = page.getByRole('dialog', { name: 'Replace your wardrobe?' })
  await expect(confirmation).toBeVisible({ timeout: 2000 })
  await expect(confirmation).toContainText('1 piece · 0 saved looks')
  await expect(confirmation).toContainText('1 piece · 1 archived · 1 saved look')
  await expect(confirmation).toContainText('skin swatch')
  await expect(button(page, 'Back to review')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(confirmation).toHaveCount(0)
  await expect(dialog).toContainText('New to this device')
  await press('Replace wardrobe')
  await press('Back to review')
  await press('Cancel')
  await press('Close')
  await expect(page.locator('main')).toContainText('Existing blouse')
  await review(page)
  await press('Replace wardrobe')
  await press('Confirm replacement')
  await expect(dialog).toHaveCount(0)
  await page.reload()
  await expect(page.locator('main')).toContainText('Checked dress')
  await expect(page.locator('main')).not.toContainText('Existing blouse')
  await press('Manage closet')
  await expect(page.getByLabel(/Include my skin swatch/)).toBeVisible()
})

test('a match closed by a second tab stays closed if the archived garment returns', async ({
  page,
  context,
}) => {
  const lower: Piece = { ...cap, category: 'bottom', id: 'trouser', name: 'Cotton skirt' }
  await seed(page, {
    ...local,
    closet: [top, lower],
    outfit: { ...local.outfit, bottom: lower.id },
  })
  await page.goto('/')
  await page.getByRole('button', { name: /Explain .*match/i }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toHaveAccessibleName(/match/i)
  const other = await context.newPage()
  await other.goto('/#closet')
  await button(other, 'Select pieces').click()
  await other.locator('.closet-item').filter({ hasText: 'Cotton skirt' }).click()
  await button(other, 'Archive selected').click()
  await button(other, 'Archive 1 piece').click()
  await expect(dialog).toHaveCount(0)
  await button(other, 'Undo').click()
  await expect(button(page, 'View Cotton skirt')).toBeVisible()
  await expect(dialog).toHaveCount(0, { timeout: 1400 })
  await other.close()
})
