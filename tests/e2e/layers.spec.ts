import { expect, type Page } from '@playwright/test'
import type { Piece } from '../../src/domain/types'
import { putPiece } from '../../src/domain/wardrobe'
import { owned } from '../wardrobes'
import { seed, test } from './fixtures'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test('layer a jacket over a shirt offline, keep it in Saved and intentionally leave it out', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await button(page, 'Add piece').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Category').locator('option[value="outerwear"]')).toHaveCount(1)
  await dialog.getByLabel('Category').selectOption('outerwear')
  await expect(dialog).toContainText('over a top or dress')
  await dialog.getByLabel('Piece name').fill('Canvas jacket')
  await button(page, 'Save piece').click()
  await expect(button(page, 'View Canvas jacket')).toBeVisible()
  await expect(button(page, 'View Olive Twill Overshirt')).toBeVisible()
  await button(page, 'Lock outerwear').click()
  await button(page, 'Save look').click()
  await expect(button(page, 'Unsave look')).toBeVisible()
  await page.reload()
  await expect(button(page, 'Unlock outerwear')).toBeVisible()
  await button(page, 'Preview outfit').click()
  await expect(dialog.getByRole('img', { name: /Canvas jacket/ })).toBeVisible()
  await button(page, 'Close').click()
  await button(page, 'Unlock outerwear').click()
  await button(page, 'View Canvas jacket').click()
  await button(page, 'Leave out outerwear').click()
  await button(page, 'Best Fit').click()
  await expect(button(page, 'Include Outerwear')).toBeVisible()
  await button(page, 'Saved (1)').click()
  await expect(page.locator('.saved-piece')).toHaveCount(5)
  await button(page, 'Lookbook').click()
  await button(page, 'Include Outerwear').click()
  await expect(button(page, 'View Canvas jacket')).toBeVisible()
  await button(page, 'Closet (11)').click()
  await button(page, 'Outerwear').click()
  await page.getByRole('searchbox').fill('外套')
  await expect(page.locator('.closet-item')).toHaveCount(1)
  await expect(page.locator('.closet-item')).toContainText('Canvas jacket')
})

test('a layered outfit fits portrait, landscape and desktop and works in Chinese', async ({
  page,
}) => {
  const layer: Piece = { ...owned.closet[2], id: 'blazer', category: 'outerwear', name: '羊毛外套' }
  const dress: Piece = { ...layer, id: 'dress', category: 'dress', name: '长裙' }
  await seed(page, putPiece(putPiece(owned, dress), layer))
  await page.evaluate(() => localStorage.setItem('atelier:language', 'zh-CN'))
  await page.goto('/')
  await expect(page.locator('#view-outerwear')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of [
    [320, 500],
    [375, 667],
    [390, 844],
    [480, 320],
    [844, 390],
    [768, 1024],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    for (const n of [5, 4]) {
      await page.locator('.silhouette button[aria-pressed="false"]').click()
      await expect(page.locator('.current')).toHaveCount(n)
      const bounds = await page.locator('main').evaluate((el) => {
        const rect = el.getBoundingClientRect()
        const boxes = [...el.querySelectorAll('.current,.lock,.command-bar button')].map((b) =>
          b.getBoundingClientRect(),
        )
        return {
          min: Math.min(...boxes.map((b) => b.height)),
          over: Math.max(...boxes.map((b) => b.bottom)) - rect.bottom,
          wide: el.scrollWidth - el.clientWidth,
        }
      })
      expect(bounds.min, String(width)).toBeGreaterThanOrEqual(32)
      expect(bounds.over, String(width)).toBeLessThanOrEqual(1)
      expect(bounds.wide, String(width)).toBe(0)
    }
  }
  await page.locator('#view-outerwear').click()
  await expect(button(page, '不穿外套')).toBeVisible()
})

test('the current top can add a first layer and choose or omit existing outerwear', async ({
  page,
}) => {
  await page.goto('/')
  const tap = (name: string) => button(page, name).click()
  const dialog = page.getByRole('dialog')
  await tap('View Olive Twill Overshirt')
  await expect(button(page, 'Add outerwear')).toBeVisible()
  await tap('Add outerwear')
  await expect(dialog.getByLabel('Category')).toHaveValue('outerwear')
  await dialog.getByLabel('Piece name').fill('Wool coat')
  await tap('Save piece')
  await tap('View Wool coat')
  await expect(dialog).toContainText('Layered over Olive Twill Overshirt')
  await tap('Close')
  await tap('View Olive Twill Overshirt')
  await dialog.getByLabel('Outer layer').selectOption('')
  await expect(button(page, 'Include Outerwear')).toBeVisible()
  await tap('View Olive Twill Overshirt')
  await dialog.getByLabel('Outer layer').selectOption({ label: 'Wool coat' })
  await tap('Lock outerwear')
  await tap('View Olive Twill Overshirt')
  await expect(dialog.getByLabel('Outer layer')).toBeDisabled()
  await tap('Close')
  await tap('View Wool coat')
  await expect(button(page, 'Leave out outerwear')).toBeDisabled()
})

test('the closet category strip fits a small phone without clipping a filter', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/#closet')
  await button(page, 'Outerwear').waitFor()
  await page.evaluate(() => document.fonts.ready)
  const overflow = await page
    .locator('.archive-tools .tabs')
    .evaluate((el) => el.scrollWidth - el.clientWidth)
  expect(overflow).toBeLessThanOrEqual(1)
})

test('a quick-saved layer and its local photo survive a calendar ZIP round trip', async ({
  page,
  browser,
}, testInfo) => {
  await page.goto('/')
  const tap = (name: string) => button(page, name).click()
  await tap('Add piece')
  await page
    .getByRole('dialog')
    .getByLabel('Garment photo')
    .first()
    .setInputFiles('public/garments/c1.jpg')
  await tap('Quick save as Outerwear')
  await expect(page.locator('#view-outerwear img')).toHaveAttribute('src', /^blob:/)
  await tap('Calendar')
  await tap('Wore today')
  await expect(page.locator('.day-card .saved-piece')).toHaveCount(5)
  await tap('Manage closet')
  const download = page.waitForEvent('download')
  await tap('Download backup')
  const path = testInfo.outputPath('layer.zip')
  await (await download).saveAs(path)
  const restored = await browser.newPage()
  try {
    await restored.goto('/#calendar')
    await button(restored, 'Manage closet').click()
    await restored.getByLabel('Restore backup').setInputFiles(path)
    await button(restored, 'Replace wardrobe').click()
    await expect(restored.locator('.day-card .saved-piece')).toHaveCount(5)
    await button(restored, 'Lookbook').click()
    await expect(restored.locator('#view-outerwear img')).toHaveAttribute('src', /^blob:/)
  } finally {
    await restored.close()
  }
})
