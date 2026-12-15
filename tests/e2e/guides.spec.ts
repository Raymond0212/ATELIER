import { expect, type Page, test } from '@playwright/test'
import { initial } from '../../src/domain/collection'
import type { Piece, Wardrobe } from '../../src/domain/types'
import { wheel } from '../../src/domain/wheel'
import { seed } from './fixtures'

const piece = (id: string, category: Piece['category'], ...stops: number[]): Piece => ({
  id,
  name: id,
  category,
  photo: null,
  style: 'casual',
  weather: 'mild',
  tone: 'cool',
  colors: stops.map((stop) => wheel[stop].hex),
})
const state: Wardrobe = {
  ...initial,
  closet: [
    piece('Oxford', 'top', 8, 2),
    piece('Indigo', 'bottom', 8),
    piece('Marigold', 'bottom', 4),
    piece('Rust', 'bottom', 2),
    piece('Trainers', 'shoes', 0),
  ],
  outfit: { ...initial.outfit, top: 'Oxford', bottom: 'Indigo', shoes: 'Trainers' },
  locks: ['top'],
}
async function open(page: Page, closet: Wardrobe) {
  await seed(page, closet)
  await page.goto('/')
  await page.getByRole('button', { name: /^(Read The Edit|Open The Edit)$/ }).click()
  return page.getByRole('dialog')
}
test('The Edit previews a three-piece suggestion, applies only the swap and offers undo', async ({
  page,
}) => {
  const dialog = await open(page, state)
  await dialog.getByLabel('Styling guide').selectOption('triadic')
  await expect(dialog.getByRole('heading', { name: 'Triadic color' })).toBeVisible()
  await expect(dialog.locator('.edit-pieces').getByText('Marigold', { exact: true })).toBeVisible()
  await expect(dialog.getByText(/evenly spaced/)).toBeVisible()
  await expect(dialog.getByRole('img', { name: /color wheel/i })).toBeVisible()
  await expect(page.locator('.slot').filter({ hasText: 'Indigo' })).toHaveCount(1)
  await dialog.getByRole('button', { name: 'Try this pairing' }).click()
  await expect(page.getByRole('button', { name: 'View Marigold' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Unlock top/ })).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('button', { name: 'View Indigo' })).toBeVisible()
})
test('tap an outfit accent to isolate the relationship and open its own guide', async ({
  page,
}) => {
  await seed(page, state)
  await page.goto('/')
  const d = page.getByRole('dialog')
  await page.getByRole('button', { name: /Explain .*match/i }).click()
  const picker = d.getByRole('group', { name: 'Explore outfit colors' })
  const detail = picker.getByRole('button', { name: /Oxford · accent · Orange/i })
  await detail.click()
  await expect(detail).toHaveAttribute('aria-pressed', 'true')
  await expect(d.getByRole('status')).toContainText('#DF8020')
  await expect(d.locator('.style-note')).toContainText('orange accent')
  await expect(d.getByRole('heading', { name: 'Complementary colors' })).toBeVisible()
  await detail.press('Enter')
  await expect(detail).toHaveAttribute('aria-pressed', 'false')
  await picker.getByRole('button', { name: /Oxford · main/i }).click()
  await expect(d.getByRole('status')).toContainText('Blue')
  await detail.click()
  await d.getByRole('button', { name: 'Explore in The Edit' }).click()
  await expect(d.getByLabel('Start with')).toHaveValue('Oxford:accent')
  await expect(d.getByLabel('Styling guide')).toHaveValue('complementary')
  await d.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Unlock top' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'View Indigo' })).toBeVisible()
})

test('start from a single accent and explore multiple guides without changing a locked piece', async ({
  page,
}) => {
  const dialog = await open(page, state)
  await dialog.getByLabel('Start with').selectOption('Oxford:accent')
  await dialog.getByLabel('Styling guide').selectOption('echo')
  await expect(dialog.locator('.edit-pieces').getByText('Rust', { exact: true })).toBeVisible()
  await expect(dialog.getByText(/picks up/)).toBeVisible()
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: 'View Oxford' }).click()
  await dialog.getByRole('button', { name: 'Style this color' }).click()
  await expect(dialog.getByLabel('Start with')).toHaveValue('Oxford:main')
  await dialog.getByLabel('Styling guide').selectOption('complementary')
  await dialog.getByRole('button', { name: 'Try this pairing' }).click()
  await expect(page.getByRole('button', { name: 'View Rust' })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: /Explain .*match/i }).click()
  await dialog.getByRole('button', { name: 'Explore in The Edit' }).click()
  await expect(dialog).toHaveAccessibleName('The Edit')
  await expect(dialog.getByText('In your look', { exact: true })).toBeVisible()
})
test('a guide with no pairing offers an available principle and excludes locked or hidden alternatives', async ({
  page,
}) => {
  const dialog = await open(page, { ...state, locks: ['top', 'bottom'] })
  await dialog.getByLabel('Styling guide').selectOption('triadic')
  await expect(dialog.getByLabel('Start with').locator('option')).toHaveCount(5)
  await expect(dialog.getByRole('button', { name: 'Try this pairing' })).toHaveCount(0)
  await dialog.getByRole('button', { name: /See Tonal dressing/ }).click()
  await expect(dialog.getByText('In your look', { exact: true })).toBeVisible()
})
test('all eight guides have offline examples and the hue selector changes the suggested colors', async ({
  page,
  context,
}) => {
  await seed(page, {
    ...initial,
    closet: [piece('Oxford', 'top', 8)],
    outfit: { ...initial.outfit, top: 'Oxford' },
  })
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await context.setOffline(true)
  await page.reload()
  await page.getByRole('button', { name: /^(Read|Open) The Edit$/ }).click()
  const dialog = page.getByRole('dialog')
  const selector = dialog.getByLabel('Styling guide')
  await expect(selector.locator('option')).toHaveCount(8)
  await selector.selectOption('complementary')
  const palette = dialog.locator('.swatches')
  const before = await palette.getAttribute('aria-label')
  await dialog.getByLabel('Example hue').selectOption('0')
  await expect(palette).not.toHaveAttribute('aria-label', before ?? '')
  for (let i = 0; i < 8; i++) {
    await expect(palette).toBeVisible()
    await dialog.getByRole('button', { name: 'Next guide' }).click()
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  }
  await expect(page.locator('img')).toHaveCount(0)
})

test('start from a garment accent, find similar main colors offline and keep the outfit locked', async ({
  page,
  context,
}) => {
  await seed(page, state)
  await page.goto('/')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  const tap = (name: string) => page.getByRole('button', { name, exact: true }).click()
  const accent = page.getByRole('button', { name: /Accent.*Orange/i })
  await tap('View Oxford')
  await accent.press('Enter')
  await expect(accent).toHaveAttribute('aria-pressed', 'true')
  await tap('Style this color')
  await expect(page.getByLabel('Start with')).toHaveValue('Oxford:accent')
  await tap('Close')
  await tap('View Oxford')
  await accent.click()
  await tap('Find similar shades')
  await expect(page.locator('.active-filters')).toContainText('#DF8020')
  await expect(page.locator('.closet-item')).toHaveCount(2)
  await expect(page.locator('.closet-item').filter({ hasText: 'Rust' })).toHaveCount(1)
  await tap('Bottoms')
  await expect(page.locator('.closet-item')).toHaveCount(1)
  await tap('Filter & sort, 1 active')
  await expect(page.getByRole('button', { name: /Near orange/i })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await tap('Blue')
  await tap('Show 1 piece')
  await expect(page.locator('.closet-item')).toContainText('Indigo')
  await tap('Lookbook')
  await expect(page.getByRole('button', { name: 'Unlock top' })).toBeVisible()
  await page.getByRole('button', { name: /Explain .*match/i }).click()
  await accent.click()
  await tap('Find similar shades')
  await expect(page.locator('.closet-item')).toHaveCount(2)
  await tap('Clear filters')
  await expect(page.locator('.closet-item')).toHaveCount(5)
  await page.goBack()
  await expect(page.getByRole('button', { name: 'View Indigo' })).toBeVisible()
})
