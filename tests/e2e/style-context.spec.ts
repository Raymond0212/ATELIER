import { expect, type Page, test } from '@playwright/test'
import { initial } from '../../src/domain/collection'
import type { Piece, Wardrobe } from '../../src/domain/types'
import { wheel } from '../../src/domain/wheel'
import { seed } from './fixtures'

const top: Piece = {
  id: 'linen',
  name: 'Linen shirt',
  category: 'top',
  photo: null,
  style: 'casual',
  weather: 'mild',
  tone: 'earth',
  colors: ['#e2bc9e'],
}
const alternative: Piece = {
  ...top,
  id: 'indigo',
  name: 'Indigo shell',
  tone: 'cool',
  colors: ['#121c37'],
}
const bottom: Piece = {
  ...top,
  id: 'sand',
  category: 'bottom',
  name: 'Sand skirt',
  colors: ['#a4896a'],
}
const outfit: Wardrobe = {
  ...initial,
  profile: { swatch: '#d8ab90', effect: 'bold', warmth: 'any' },
  closet: [top, alternative, bottom],
  outfit: { ...initial.outfit, top: top.id, bottom: bottom.id },
}
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test('The Edit starts with the relationship in the actual outfit and remembers an explicit choice', async ({
  page,
}) => {
  await seed(page, {
    ...outfit,
    closet: [
      { ...top, colors: [wheel[8].hex] },
      alternative,
      { ...bottom, colors: [wheel[2].hex] },
    ],
  })
  await page.goto('/')
  const open = page.getByRole('button', { name: /^(Open|Read) The Edit$/ })
  await open.click()
  const d = page.getByRole('dialog')
  const topic = d.getByLabel('Styling guide')
  await expect(topic).toHaveValue('complementary')
  await expect(d.getByText('In your look', { exact: true })).toBeVisible()
  await topic.selectOption('analogous')
  await page.keyboard.press('Escape')
  await open.click()
  await expect(topic).toHaveValue('analogous')
})

test('a locked top with soft contrast cannot be described as providing bold contrast', async ({
  page,
}) => {
  await seed(page, { ...outfit, locks: ['top'] })
  await page.goto('/')
  await button(page, 'Skin tone').click()
  const plan = page.getByRole('dialog').locator('.personal-plan')
  await expect(plan).toContainText('Linen shirt')
  await expect(plan).not.toContainText('For bold contrast')
  await expect(plan).toContainText(/soft contrast/i)
  await button(page, 'Try a bold contrast example').click()
  await expect(page.getByRole('dialog').locator('.frame-note')).toContainText('Bold contrast')
  await expect(button(page, 'Preview a look with Indigo shell')).toHaveCount(0)
  await button(page, 'Done').click()
  await expect(button(page, 'Unlock top')).toBeVisible()
  await expect(button(page, 'View Linen shirt')).toBeVisible()
})

test('a phone shows the actual skin contrast when the top changes, with no advice on the bottom row', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await seed(page, outfit)
  await page.goto('/')
  const focus = page.locator('.slot[data-category="top"]')
  const label = focus.locator('.skin-effect')
  await expect(label).toBeVisible()
  await expect(label).toContainText(/soft contrast/i)
  await button(page, 'Next top').click()
  await expect(label).toContainText(/bold contrast/i)
  await expect(page.locator('.slot[data-category="bottom"] .skin-effect')).toHaveCount(0)
  await label.click()
  await expect(page.getByRole('dialog').locator('.frame-note')).toContainText('Indigo shell')
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 320, height: 570 })
  await expect(label).toBeHidden()
})

test('a typed fabric can be draped, corrected and matched to an eligible piece without saving the sample', async ({
  page,
  context,
}) => {
  await seed(page, outfit)
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await context.setOffline(true)
  await page.reload()
  await button(page, 'Skin tone').click()
  await page.getByRole('button', { name: /^Check a fabric/ }).click()
  const d = page.getByRole('dialog')
  const compare = button(page, 'Compare with skin')
  await expect(compare).toBeDisabled()
  const hex = d.getByLabel('Fabric color hex')
  await hex.fill('12ZZ57')
  await expect(hex).toHaveAttribute('aria-invalid', 'true')
  await expect(compare).toBeDisabled()
  await hex.fill('121c37')
  await compare.click()
  await expect(d.getByText(/#121C37/)).toBeVisible()
  await expect(button(page, 'Explain Fabric sample against my skin')).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(d.locator('.frame-note')).toContainText('Bold contrast')
  await expect(d.locator('.personal-plan')).toContainText('Similar in your closet')
  await expect(button(page, 'Preview a look with Indigo shell')).toBeVisible()
  await page.getByRole('button', { name: /^Check a fabric/ }).click()
  await expect(hex).toHaveValue('#121c37')
  await hex.fill('ff50fa')
  await compare.click()
  await expect(d.getByText(/no close match/i)).toBeVisible()
  await button(page, 'Reset comparison').click()
  await expect(button(page, 'Explain Fabric sample against my skin')).toHaveCount(0)
  await button(page, 'Done').click()
  await expect(button(page, 'Closet (3)')).toBeVisible()
  await expect(button(page, 'View Linen shirt')).toBeVisible()
})

test('check a fabric with a local camera photo in an empty closet and discard both the sample and photo', async ({
  page,
  context,
}) => {
  await seed(page, { ...initial, profile: outfit.profile })
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await context.setOffline(true)
  await page.reload()
  const d = page.getByRole('dialog')
  await button(page, 'Skin tone').click()
  await page.getByRole('button', { name: /^Check a fabric/ }).click()
  const camera = d.getByLabel('Fabric camera')
  await expect(camera).toHaveAttribute('capture', 'environment')
  await camera.setInputFiles('public/garments/c1.jpg')
  await expect(button(page, 'Use as main')).toHaveCount(0)
  const sample = button(page, 'Sample a color')
  await sample.click()
  await sample.press('ArrowLeft')
  const code = (await d.locator('.sample-result').innerText()).match(/#[0-9A-F]{6}/i)?.[0]
  expect(code).toBeTruthy()
  await button(page, 'Compare with skin').click()
  await expect(d).toContainText(code ?? 'unavailable')
  await expect(button(page, 'Explain Fabric sample against my skin')).toBeVisible()
  await button(page, 'Done').click()
  await expect(button(page, 'Photograph your first piece')).toBeVisible()
  await page.reload()
  await button(page, 'Skin tone').click()
  await expect(button(page, 'Explain Fabric sample against my skin')).toHaveCount(0)
  const db = await page.evaluate(async () => {
    const req = indexedDB.open('atelier')
    return new Promise<{ count: number; data: string }>((resolve) => {
      req.onsuccess = () => {
        const tx = req.result.transaction(['state', 'photos'])
        const record = tx.objectStore('state').get('current')
        const count = tx.objectStore('photos').count()
        tx.oncomplete = () => {
          req.result.close()
          resolve({ count: count.result, data: JSON.stringify(record.result.wardrobe) })
        }
      }
    })
  })
  expect(db.count).toBe(0)
  expect(JSON.parse(db.data).closet).toEqual([])
  expect(JSON.parse(db.data).profile).toEqual(outfit.profile)
})

test('checking an unowned fabric offers real pairings and explains a palette change without saving it', async ({
  page,
  context,
}) => {
  const skirt: Piece = { ...bottom, colors: [wheel[2].hex], name: 'Citrus skirt' }
  const jeans: Piece = { ...bottom, colors: [wheel[8].hex], name: 'Blue jeans', id: 'jeans' }
  const boots: Piece = {
    ...bottom,
    colors: ['#5a5742'],
    name: 'Boots',
    category: 'shoes',
    id: 'boots',
  }
  const worn: Wardrobe = {
    ...outfit,
    closet: [top, skirt, jeans, boots],
    outfit: { ...outfit.outfit, shoes: boots.id },
  }
  await seed(page, worn)
  await page.goto('/')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  const d = page.getByRole('dialog')
  const tap = (name: string) => d.getByRole('button', { name, exact: true }).click()
  await button(page, 'Skin tone').click()
  await d.getByRole('button', { name: /^Check a fabric/ }).click()
  await d.getByLabel('Fabric color hex').fill(wheel[8].hex)
  await tap('Compare with skin')
  await tap('Pair this shade with my closet')
  await expect(d).toHaveAccessibleName('Pair a shade')
  await expect(d.getByLabel('Wear the shade as')).toHaveValue('top')
  await expect(d.locator('.fabric-idea')).toContainText('Tonal dressing')
  await expect(d.locator('.fabric-idea')).toContainText('Blue jeans')
  await expect(d.locator('.sample-effect')).toContainText('your skin')
  await tap('Stronger contrast')
  await expect(d.locator('.fabric-idea')).toContainText('Complementary colors')
  await expect(d.locator('.fabric-idea')).toContainText('Citrus skirt')
  await d.getByLabel('Pair with').selectOption('boots')
  await expect(d.locator('.fabric-idea')).toContainText('Boots')
  await d.getByLabel('Wear the shade as').selectOption('dress')
  await expect(d.locator('.fabric-idea')).toContainText('Boots')
  await expect(d).not.toContainText('Blue jeans')
  await tap('Back')
  await expect(button(page, 'Explain Fabric sample against my skin')).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await tap('Done')
  await page.reload()
  await expect(button(page, 'Closet (4)')).toBeVisible()
  await expect(button(page, 'View Citrus skirt')).toBeVisible()
  await expect(button(page, 'View Linen shirt')).toBeVisible()
  await button(page, 'Plan a look').click()
  await expect(button(page, 'Quieter palette')).toHaveAttribute('aria-pressed', 'true')
})
