import { expect, type Page, test } from '@playwright/test'
import { initial } from '../../src/domain/collection'
import type { Piece } from '../../src/domain/types'
import { putPiece } from '../../src/domain/wardrobe'
import { seed } from './fixtures'

const silk: Piece = {
  id: 'slip',
  category: 'dress',
  name: 'Silk slip',
  tone: 'warm',
  style: 'smart',
  weather: 'warm',
  photo: null,
  colors: ['#a33442', '#eef5dd'],
}
const linen: Piece = { ...silk, id: 'day', name: 'Day dress', colors: ['#2c4576'], weather: 'cool' }
const top: Piece = { ...silk, category: 'top', id: 'blouse', name: 'Stripe blouse' }
const bottom: Piece = { ...linen, category: 'bottom', id: 'skirt', name: 'Pleated skirt' }
const shoes: Piece = {
  ...linen,
  category: 'shoes',
  id: 'pumps',
  name: 'Leather pumps',
  colors: ['#eeeeee'],
}
const hat: Piece = { ...linen, category: 'hat', id: 'hat', name: 'Straw hat' }
const mixed = [top, bottom, shoes, hat, silk, linen].reduce(putPiece, initial)
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
test('one dress occupies both rows, repeats once in Saved and survives an offline reload', async ({
  page,
  context,
  browser,
}, testInfo) => {
  const tap = (name: string) => button(page, name).click()
  await page.goto('/')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await page.getByLabel('Garment photo').setInputFiles('public/garments/c1.jpg')
  await tap('Use photo')
  const d = page.getByRole('dialog')
  await d.getByLabel('Category').selectOption('dress')
  await expect(d.getByLabel('Piece name')).toHaveValue(/ dress$/)
  await expect(d).toContainText('both a top and a bottom')
  await d.getByLabel('Piece name').fill('Sunday linen')
  await tap('Save piece')
  await expect(page.locator('.current')).toHaveCount(1)
  await expect(page.locator('.slot')).toHaveCount(3)
  await expect(page.locator('#view-dress img')).toHaveAttribute('src', /^blob:/)
  await expect(page.locator('.score')).toHaveCount(0)
  await tap('Save look')
  await expect(button(page, 'Unsave look')).toBeVisible()
  await tap('Lock dress')
  await expect(button(page, 'Unlock dress')).toBeVisible()
  await page.reload()
  await expect(button(page, 'Unlock dress')).toBeVisible()
  await page.getByRole('button', { name: /^Saved/ }).click()
  const look = page.locator('.look')
  await expect(look).toContainText('1 piece')
  await expect(look).not.toContainText('undefined')
  await expect(look.locator('.saved-piece')).toHaveCount(1)
  await tap('Closet (1)')
  await tap('Dresses')
  await expect(page.locator('.closet-item')).toContainText('Sunday linen')
  await tap('Manage closet')
  const dl = page.waitForEvent('download')
  await tap('Download backup')
  const path = testInfo.outputPath('solo-dress.zip')
  await (await dl).saveAs(path)
  const restored = await browser.newPage()
  try {
    await restored.goto('/#closet')
    await button(restored, 'Manage closet').click()
    await restored.getByLabel('Restore backup').setInputFiles(path)
    await button(restored, 'Replace wardrobe').click()
    await button(restored, 'Lookbook').click()
    await expect(button(restored, 'Unlock dress')).toBeVisible()
    await expect(restored.locator('#view-dress img')).toHaveAttribute('src', /^blob:/)
    await expect(button(restored, 'Unsave look')).toBeVisible()
  } finally {
    await restored.close()
  }
})

test('switching between separates and a dress respects the whole base and keeps shoes', async ({
  page,
}) => {
  const tap = (name: string) => button(page, name).click()
  await seed(page, mixed)
  await page.goto('/')
  await expect(page.locator('.current')).toHaveCount(3)
  await tap('Lock shoes')
  await tap('Previous dress')
  await expect(button(page, 'View Silk slip')).toBeVisible()
  await tap('Lock dress')
  await expect(button(page, 'Top + Bottom')).toBeDisabled()
  await tap('Best Fit')
  await tap('Shuffle unlocked pieces')
  await expect(button(page, 'View Silk slip')).toBeVisible()
  await tap('Unlock dress')
  await tap('Top + Bottom')
  await expect(page.locator('.current')).toHaveCount(4)
  await expect(page.locator('#view-dress')).toHaveCount(0)
  await expect(button(page, 'View Pleated skirt')).toBeVisible()
  await tap('Lock bottom')
  await expect(button(page, 'Dress')).toBeDisabled()
  await tap('Closet (6)')
  await tap('Dresses')
  await page.locator('.closet-item').first().click()
  await expect(button(page, 'Wear piece')).toBeDisabled()
  await expect(page.getByRole('dialog')).toContainText('Unlock your bottom')
  await tap('Close')
  await tap('Lookbook')
  await tap('Unlock bottom')
  await tap('Dress')
  await expect(page.locator('#view-top')).toHaveCount(0)
  await expect(page.locator('#view-bottom')).toHaveCount(0)
  await expect(button(page, 'Unlock shoes')).toBeVisible()
  await page.getByLabel('Weather preference').selectOption('cool')
  await expect(button(page, 'View Day dress')).toBeVisible()
  await expect(page.locator('.score')).toBeVisible()
  await tap('Closet (6)')
  await tap('Bottoms')
  await page.locator('.closet-item').click()
  await tap('Wear piece')
  await expect(button(page, 'View Stripe blouse')).toBeVisible()
  await expect(button(page, 'View Pleated skirt')).toBeVisible()
  await expect(button(page, 'Unlock shoes')).toBeVisible()
})

test('dresses and separates stay usable across small, landscape and desktop screens', async ({
  page,
}) => {
  await seed(page, mixed)
  await page.goto('/')
  await expect(button(page, 'Top + Bottom')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of [
    [320, 500],
    [360, 640],
    [390, 844],
    [480, 320],
    [844, 390],
    [768, 1024],
    [910, 672],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    for (const target of ['Top + Bottom', 'Dress']) {
      await button(page, target).click()
      await expect(button(page, target)).toHaveAttribute('aria-pressed', 'true')
      const bounds = await page.locator('main').evaluate((el) => {
        const buttons = Array.from(
          el.querySelectorAll('.current,.lock,.command-bar button,.silhouette button'),
        ).map((e) => e.getBoundingClientRect())
        return {
          bottom: Math.round(
            Math.max(...buttons.map((b) => b.bottom)) - el.getBoundingClientRect().bottom,
          ),
          overflow: el.scrollWidth - el.clientWidth,
          min: Math.min(...buttons.map((b) => b.height)),
        }
      })
      expect(bounds.bottom, `${width}x${height}`).toBeLessThanOrEqual(1)
      expect(bounds.overflow).toBe(0)
      expect(bounds.min).toBeGreaterThanOrEqual(32)
    }
    await button(page, 'Closet (6)').click()
    await expect(button(page, 'Dresses')).toBeVisible()
    expect(
      await page.locator('main').evaluate((el) => el.scrollWidth - el.clientWidth),
      String(width),
    ).toBe(0)
    await button(page, 'Lookbook').click()
  }
})
