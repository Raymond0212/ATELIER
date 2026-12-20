import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { createBackup } from '../../src/storage/backup'
import { owned as initial } from '../wardrobes'
import { seed } from './fixtures'

function manyPieces() {
  const closet = Array.from({ length: 450 }, (_, i) => ({
    ...initial.closet[2],
    id: `knit-${i}`,
    photo: null,
    name: `Summer knit ${i}`,
    colors: ['#293856', '#f22342'],
  }))
  return {
    ...initial,
    closet,
    outfit: {
      outerwear: null,
      hat: null,
      top: closet[0].id,
      bottom: null,
      dress: null,
      shoes: null,
    },
  }
}

test('large closets reveal batches as you scroll but search and select across every matching piece', async ({
  page,
}) => {
  await seed(page, manyPieces())
  await page.goto('/#closet')
  const items = page.locator('.closet-item')
  const tap = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await expect(items).toHaveCount(100)
  await tap('Select pieces')
  await tap('Select all 450')
  await expect(page.locator('.selection-state')).toContainText('450 selected')
  await tap('Cancel selection')
  await items.last().scrollIntoViewIfNeeded()
  await expect(items).toHaveCount(200)
  const query = page.getByLabel('Search closet')
  await expect(query).toBeInViewport({ ratio: 0.99 })
  await query.fill('knit 449 blue')
  await expect(items).toHaveCount(1)
  await expect(items).toContainText('Summer knit 449')
  await expect(items).toBeInViewport()
  await query.fill('')
  await expect(items).toHaveCount(100)
  await expect(items.first()).toBeInViewport()
})

test('older browsers and keyboard users can explicitly show more pieces in a long closet', async ({
  page,
}) => {
  await seed(page, manyPieces())
  await page.addInitScript(() => {
    Reflect.deleteProperty(window, 'IntersectionObserver')
  })
  await page.goto('/#closet')
  const items = page.locator('.closet-item')
  await expect(items).toHaveCount(100)
  const more = page.getByRole('button', { name: /Show more pieces/ })
  await more.press('Enter')
  await expect(items).toHaveCount(200)
  await expect(items.nth(100)).toBeFocused()
})

async function largeCollection() {
  const closet = Array.from({ length: 100 }, (_, i) => ({
    ...initial.closet[2],
    id: `shirt-${i}`,
    photo: `image-${i}`,
    name: `Linen shirt ${i}`,
  }))
  const state = {
    ...initial,
    closet,
    outfit: {
      outerwear: null,
      hat: null,
      top: closet[0].id,
      bottom: null,
      dress: null,
      shoes: null,
    },
  }
  const jpeg = new Blob([readFileSync('public/garments/c1.jpg')], { type: 'image/jpeg' })
  const file = await createBackup(state, async () => jpeg)
  return { name: 'hundred.zip', mimeType: file.type, buffer: Buffer.from(await file.arrayBuffer()) }
}

test('a large local closet loads nearby photos and releases distant ones on scroll and search', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: /^Closet/ }).click()
  await page.getByRole('button', { name: 'Manage closet' }).click()
  await page.getByLabel('Restore backup').setInputFiles(await largeCollection())
  await page.getByRole('button', { name: 'Replace wardrobe' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const items = page.locator('.closet-item')
  await expect(items).toHaveCount(100)
  const first = items.first().locator('img')
  const last = items.last().locator('img')
  await first.evaluate((img) => (img as HTMLImageElement).decode())
  const url = await first.getAttribute('src')
  await page.getByLabel('Search closet').fill('Linen shirt 0')
  await expect(items).toHaveCount(10)
  await expect(first).toHaveAttribute('src', String(url))
  await page.getByLabel('Search closet').fill('')
  await expect(items).toHaveCount(100)
  await expect(first).toHaveAttribute('src', String(url))
  await items.last().scrollIntoViewIfNeeded()
  await last.evaluate((img) => (img as HTMLImageElement).decode())
  await expect(first).toHaveCount(0)
  expect(await page.locator('img[src^="blob:"]').count()).toBeLessThan(40)
  await page.getByLabel('Search closet').fill('Linen shirt 42')
  await expect(items).toHaveCount(1)
  await first.evaluate((img) => (img as HTMLImageElement).decode())
  await expect(page.locator('img[src^="blob:"]')).toHaveCount(1)
  await items.first().click()
  await page.getByRole('button', { name: 'Wear piece' }).click()
  const selected = page.getByRole('button', { name: 'View Linen shirt 42' })
  await expect(selected).toBeVisible()
  await selected.locator('img').evaluate((img) => (img as HTMLImageElement).decode())
  await selected.click()
  await page.getByRole('button', { name: 'Swap top' }).click()
  const comparison = page.getByRole('dialog')
  await expect(comparison.locator('.choice')).toHaveCount(99)
  await comparison
    .locator('img')
    .first()
    .evaluate((img) => (img as HTMLImageElement).decode())
  expect(await comparison.locator('img').count()).toBeLessThan(25)
  await expect(comparison.locator('.choice-score')).toHaveCount(0)
  await comparison.getByLabel('Search tops').fill('shirt 92')
  await expect(comparison.locator('.choice')).toHaveCount(1)
  await comparison.getByRole('button', { name: /^Wear Linen shirt 92/ }).click()
  await expect(page.getByRole('button', { name: 'View Linen shirt 92' })).toBeVisible()
})
