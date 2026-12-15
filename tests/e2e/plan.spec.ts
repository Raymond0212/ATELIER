import { expect, type Page, test } from '@playwright/test'
import { initial } from '../../src/domain/collection'
import type { Piece, Wardrobe } from '../../src/domain/types'
import { putPiece } from '../../src/domain/wardrobe'
import { seed } from './fixtures'

const shirt: Piece = {
  id: 'shirt',
  name: 'Indigo shirt',
  category: 'top',
  tone: 'cool',
  style: 'smart',
  weather: 'cool',
  photo: null,
  colors: ['#132f5e'],
  seasons: ['winter'],
  occasions: ['work'],
}
const dress: Piece = {
  ...shirt,
  id: 'silk',
  name: 'Silk slip',
  category: 'dress',
  colors: ['#cc5461'],
}
const sand: Piece = {
  ...shirt,
  id: 'trousers',
  name: 'Sand slacks',
  category: 'bottom',
  colors: ['#d1b9a4'],
}
const indigo: Piece = { ...sand, id: 'skirt', name: 'Pencil skirt', colors: ['#1a2f44'] }
const tee: Piece = {
  ...shirt,
  id: 'tee',
  name: 'Lemon tee',
  seasons: ['summer'],
  occasions: ['everyday'],
  colors: ['#ffcc23'],
}
const shoes: Piece = {
  ...shirt,
  id: 'boot',
  name: 'Ankle boots',
  category: 'shoes',
  colors: ['#282726'],
  occasions: undefined,
}
const planning: Wardrobe = {
  ...[dress, shirt, indigo, sand, shoes, tee].reduce(putPiece, initial),
  profile: { swatch: '#bd8670', effect: 'balanced', warmth: 'cool' },
  locks: ['shoes'],
}
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test('preview a work outfit, compare one swap, apply or undo, and find the saved plan offline', async ({
  page,
  context,
}) => {
  await seed(page, planning)
  await page.goto('/')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  const tap = (name: string) => button(page, name).click()
  const dialog = page.getByRole('dialog')
  const choose = async () => {
    await tap('Plan a look')
    await dialog.getByLabel('Occasion').selectOption('work')
    await dialog.getByLabel('Season').selectOption('winter')
  }
  await expect(button(page, 'View Lemon tee')).toBeVisible()
  await tap('Save look')
  await expect(button(page, 'Unsave look')).toBeVisible()
  await choose()
  await expect(dialog).toContainText('Indigo shirt')
  await expect(dialog).toContainText('Shoes locked')
  await expect(dialog).toContainText('your skin swatch')
  await expect(dialog).toContainText('Work · 2 of 3 tagged · 1 untagged')
  await expect(dialog).toContainText('Winter · 3 of 3 tagged')
  await tap('Next outfit')
  await expect(dialog.locator('.plan-change')).toContainText('replaced with')
  const swapped = await dialog.locator('.plan-change strong').innerText()
  await expect(dialog.locator('.why-plan')).toContainText(swapped)
  await tap('Previous outfit')
  await expect(dialog.locator('.plan-change')).toHaveCount(0)
  await tap('Cancel')
  await expect(button(page, 'View Lemon tee')).toBeVisible()
  await choose()
  await tap('Use this look')
  await expect(button(page, 'View Indigo shirt')).toBeVisible()
  await tap('Undo')
  await expect(button(page, 'View Lemon tee')).toBeVisible()
  await choose()
  await tap('Stronger contrast')
  await tap('Use this look')
  await expect(button(page, 'Plan a look, Work · Winter')).toBeVisible()
  await expect(button(page, 'Unlock shoes')).toBeVisible()
  await tap('Save look')
  await expect(button(page, 'Unsave look')).toBeVisible()
  await page.reload()
  await tap('Plan a look, Work · Winter')
  await expect(button(page, 'Stronger contrast')).toHaveAttribute('aria-pressed', 'true')
  await tap('Cancel')
  await tap('Saved (2)')
  const query = page.getByLabel('Search saved looks')
  await query.fill('winter work indigo boots')
  await expect(page.locator('.look')).toHaveCount(1)
  await expect(page.locator('.look')).toContainText('Work · Winter')
  await tap('Wear look')
  await expect(button(page, 'Plan a look, Work · Winter')).toBeVisible()
})

test('a closet filter seeds a dress plan without changing earlier locks or creating new ones', async ({
  page,
}) => {
  await seed(page, planning)
  await page.goto('/#closet')
  const tap = (name: string) => button(page, name).click()
  const dialog = page.getByRole('dialog')
  await tap('Filter & sort')
  await tap('Winter')
  await tap('Work')
  await tap('Show 4 pieces')
  await page.locator('.closet-item').filter({ hasText: 'Silk slip' }).click()
  await tap('Build around this piece')
  await expect(dialog).toContainText('Built around Silk slip')
  await expect(dialog.getByLabel('Occasion')).toHaveValue('work')
  await expect(dialog.getByLabel('Season')).toHaveValue('winter')
  await expect(dialog.locator('.plan-pieces > div')).toHaveCount(2)
  await expect(dialog.locator('.why-plan')).toContainText('Silk slip')
  await tap('Use this look')
  await expect(button(page, 'Lock dress')).toBeVisible()
  await expect(button(page, 'Unlock shoes')).toBeVisible()
  await expect(page.locator('#view-top, #view-bottom')).toHaveCount(0)
  await tap('Lock dress')
  await expect(button(page, 'Unlock dress')).toBeVisible()
  await tap('Closet (6)')
  await page.locator('.closet-item').filter({ hasText: 'Indigo shirt' }).click()
  await expect(dialog).toContainText('Unlock your dress')
  await expect(button(page, 'Build around this piece')).toHaveCount(0)
})

test('a less-worn alternative can be scheduled offline without changing the outfit, locks, present preferences or bookmarks', async ({
  page,
  context,
}) => {
  await page.clock.setFixedTime(new Date(2026, 11, 15, 13, 20))
  const closet = [shirt, indigo, sand, shoes]
  await seed(page, {
    ...planning,
    closet,
    outfit: { ...initial.outfit, top: shirt.id, bottom: indigo.id, shoes: shoes.id },
  })
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await context.setOffline(true)
  const tap = (name: string) => button(page, name).click()
  const dialog = page.getByRole('dialog')
  await tap('Calendar')
  await tap('Plan for today')
  await tap('Lookbook')
  await tap('Plan a look')
  await expect(dialog.getByRole('button', { name: /Rediscover/ })).toHaveCount(0)
  await tap('Cancel')
  await tap('Calendar')
  await tap('Mark worn')
  await tap('Lookbook')
  await tap('Plan a look')
  await dialog.getByLabel('Weather for this look').selectOption('cool')
  await dialog.getByLabel('Style for this look').selectOption('smart')
  await dialog.getByLabel('Occasion').selectOption('work')
  await dialog.getByLabel('Season').selectOption('winter')
  const option = dialog.getByRole('button', { name: /Rediscover.*Sand slacks/i })
  await expect(option).toContainText(/no wears logged/i)
  await option.click()
  await expect(dialog.locator('.plan-change strong')).toHaveText('Sand slacks')
  await expect(dialog).toContainText('Pencil skirt')
  await tap('Pick a date')
  await expect(dialog).toHaveCount(0)
  await expect(page.getByLabel('Choose date')).toHaveValue('2026-12-16')
  await expect(page.getByRole('main')).not.toContainText(/replace/i)
  await page.getByLabel('Choose date').fill('2026-12-15')
  await expect(page.getByRole('main')).toContainText(/replace/i)
  await page.getByLabel('Choose date').fill('2026-12-16')
  await expect(page.getByRole('main')).toContainText('Sand slacks')
  await tap('Plan for Wednesday')
  await expect(button(page, 'Remove from calendar')).toBeVisible()
  await tap('Lookbook')
  await expect(button(page, 'Unlock shoes')).toBeVisible()
  await expect(button(page, 'View Pencil skirt')).toBeVisible()
  await expect(button(page, 'Saved (0)')).toBeVisible()
  await tap('Plan a look')
  await expect(dialog.getByLabel('Weather for this look')).toHaveValue('all')
  await expect(dialog.getByLabel('Style for this look')).toHaveValue('all')
  await tap('Cancel')
  await page.reload()
  await tap('Calendar')
  await page.getByLabel('Choose date').fill('2026-12-16')
  await expect(page.getByRole('main')).toContainText('Sand slacks')
  await expect(page.getByRole('main')).toContainText(/Work · Winter/)
})

test('an incomplete single piece cannot be planned as a dated outfit, a dress can', async ({
  page,
}) => {
  await seed(page, {
    ...initial,
    closet: [shirt, tee],
    outfit: { ...initial.outfit, top: shirt.id },
  })
  await page.goto('/')
  await button(page, 'Plan a look').click()
  await expect(button(page, 'Pick a date')).toHaveCount(0)
  await button(page, 'Cancel').click()
  await seed(page, {
    ...initial,
    closet: [dress, shirt],
    outfit: { ...initial.outfit, dress: dress.id },
  })
  await page.goto('/')
  await button(page, 'Plan a look').click()
  await button(page, 'Pick a date').click()
  await expect(page.getByRole('main')).toContainText('Silk slip')
  await expect(page.getByRole('main')).not.toContainText('Indigo shirt')
})

test('compare a dress and separates in the same offline plan without changing Lookbook until use', async ({
  page,
  context,
}) => {
  await seed(page, planning)
  await page.goto('/')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  const tap = (name: string) => button(page, name).click()
  const dialog = page.getByRole('dialog')
  const preview = dialog.locator('.plan-pieces')
  await tap('Plan a look')
  const outfitType = dialog.getByRole('group', { name: 'Outfit type' })
  await expect(outfitType).toBeVisible()
  await dialog.getByLabel('Occasion').selectOption('work')
  await tap('Next outfit')
  await outfitType.getByRole('button', { name: 'Dress', exact: true }).click()
  await expect(preview).toContainText('Silk slip')
  await expect(preview).toContainText('Shoes locked')
  await expect(preview).not.toContainText('shirt')
  await expect(dialog.getByLabel('Occasion')).toHaveValue('work')
  await expect(dialog.locator('.plan-change')).toHaveCount(0)
  await outfitType.getByRole('button', { name: 'Top + Bottom', exact: true }).click()
  await expect(preview).toContainText('Indigo shirt')
  await expect(preview).not.toContainText('Silk slip')
  await outfitType.getByRole('button', { name: 'Dress', exact: true }).click()
  await tap('Cancel')
  await expect(button(page, 'View Lemon tee')).toBeVisible()
  await tap('Plan a look')
  await outfitType.getByRole('button', { name: 'Dress', exact: true }).click()
  await tap('Use this look')
  await expect(button(page, 'View Silk slip')).toBeVisible()
  await expect(button(page, 'Unlock shoes')).toBeVisible()
  await tap('Undo')
  await expect(button(page, 'View Lemon tee')).toBeVisible()
  await tap('Lock top')
  await tap('Plan a look')
  await expect(preview).toContainText('Lemon tee')
  await expect(outfitType).toHaveCount(0)
})
