import { readFile } from 'node:fs/promises'
import { expect, type Page, test } from '@playwright/test'
import { initial } from '../../src/domain/collection'
import type { Piece } from '../../src/domain/types'
import { saveLook } from '../../src/domain/wardrobe'
import { readBackup } from '../../src/storage/backup'
import { seed } from './fixtures'

const dress: Piece = {
  name: 'Garden dress',
  id: 'dress',
  category: 'dress',
  tone: 'warm',
  style: 'smart',
  weather: 'mild',
  colors: ['#73498c', '#95be79'],
  seasons: ['summer'],
  occasions: ['travel'],
  photo: null,
}
const other: Piece = { ...dress, id: 'secret', name: 'Private garment', category: 'top' }
const state = saveLook(
  {
    ...initial,
    closet: [dress, other],
    outfit: { ...initial.outfit, dress: dress.id },
    locks: ['dress'],
    profile: { swatch: '#b39568', effect: 'bold', warmth: 'cool' },
  },
  'Party',
)
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()

test('a small export carries a chosen complete look offline, excludes the profile and can only add to another closet', async ({
  page,
  browser,
  context,
}, testInfo) => {
  await seed(page, state)
  await page.goto('/#closet')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await press(page, 'Select pieces')
  await page.locator('.closet-item').filter({ hasText: 'Garden dress' }).click()
  await press(page, 'Export selected')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('1 piece')
  await expect(dialog).not.toContainText('Private garment')
  const include = dialog.getByRole('checkbox', { name: /Include 1 saved look/ })
  await expect(include).not.toBeChecked()
  await include.check()
  const part = page.waitForEvent('download')
  await press(page, 'Download selection')
  const path = testInfo.outputPath('selection.zip')
  await (await part).saveAs(path)
  await expect(dialog).toHaveCount(0)
  const data = await readBackup(new Blob([await readFile(path)]))
  expect(data.selection).toBe(true)
  expect(data.wardrobe.profile).toBeUndefined()
  expect(data.wardrobe.closet).toEqual([dress])
  expect(data.wardrobe.saved.map((l) => l.name)).toEqual(['Party'])
  const target = await browser.newPage()
  try {
    await seed(target, {
      ...initial,
      closet: [other],
      outfit: { ...initial.outfit, top: other.id },
      locks: ['top'],
    })
    await target.goto('/#closet')
    await press(target, 'Manage closet')
    await target.getByLabel('Restore backup').setInputFiles(path)
    await expect(target.getByRole('dialog')).toContainText('Selected pieces')
    await expect(target.getByRole('button', { name: 'Replace wardrobe' })).toHaveCount(0)
    await press(target, 'Add new items')
    await expect(target.getByRole('dialog')).toHaveCount(0)
    await target.reload()
    await expect(target.locator('main')).toContainText('Private garment')
    await expect(target.locator('main')).toContainText('Garden dress')
    await press(target, 'Lookbook')
    await expect(target.getByRole('button', { name: 'Unlock top' })).toBeVisible()
    await press(target, 'Saved (1)')
    await expect(target.locator('main')).toContainText('Party')
  } finally {
    await target.close()
  }
})

test('an archive selection includes its image and stays archived on import to an empty closet', async ({
  page,
  browser,
}, testInfo) => {
  await page.goto('/')
  await page.getByLabel('Garment photo').setInputFiles('public/garments/c1.jpg')
  await press(page, 'Use photo')
  await page.getByLabel('Piece name').fill('Red linen')
  await press(page, 'Save piece')
  await press(page, 'Closet (1)')
  await press(page, 'Select pieces')
  await press(page, 'Select all shown')
  await press(page, 'Archive selected')
  await press(page, 'Archive 1 piece')
  await press(page, 'Archived (1)')
  await press(page, 'Select pieces')
  await press(page, 'Select all shown')
  await press(page, 'Export selected')
  const part = page.waitForEvent('download')
  await press(page, 'Download selection')
  const path = testInfo.outputPath('archive.zip')
  await (await part).saveAs(path)
  const data = await readBackup(new Blob([await readFile(path)]))
  expect(data.photos.size).toBe(1)
  expect(data.wardrobe.archived?.[0].name).toBe('Red linen')
  const target = await browser.newPage()
  try {
    await target.goto('/#closet')
    await press(target, 'Manage closet')
    await target.getByLabel('Restore backup').setInputFiles(path)
    await press(target, 'Add new items')
    await expect(target.getByRole('dialog')).toHaveCount(0)
    await expect(target.getByRole('button', { name: 'Closet (0)' })).toBeVisible()
    await press(target, 'Archived (1)')
    await expect(target.locator('main')).toContainText('Red linen')
    await target.locator('.closet-item img').evaluate((el) => (el as HTMLImageElement).decode())
  } finally {
    await target.close()
  }
})
