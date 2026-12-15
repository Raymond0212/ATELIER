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
