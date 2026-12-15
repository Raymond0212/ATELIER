import { expect, type Page, test } from '@playwright/test'
import { initial } from '../../src/domain/collection'
import type { Piece, Wardrobe } from '../../src/domain/types'
import { seed } from './fixtures'

const top: Piece = {
  id: 'oat',
  name: 'Oat sweater',
  colors: ['#e1c2af'],
  category: 'top',
  weather: 'mild',
  style: 'casual',
  photo: null,
  tone: 'earth',
}
const dress: Piece = {
  ...top,
  id: 'dress',
  name: 'Navy dress',
  colors: ['#14233a'],
  category: 'dress',
}
const jeans: Piece = {
  ...top,
  id: 'blue',
  name: 'Blue jeans',
  colors: ['#14233a'],
  category: 'bottom',
}
const state: Wardrobe = {
  ...initial,
  closet: [jeans, top, dress],
  outfit: { ...initial.outfit, top: 'oat', bottom: 'blue' },
  locks: ['bottom'],
}
const look = {
  id: 'dated',
  name: 'Tea on Sunday',
  preferences: initial.preferences,
  created: 123,
  pieces: [top, jeans],
}
const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })
const tap = (page: Page, name: string | RegExp) => button(page, name).click()

test('jump from the drape result to a personally ranked closet, then change the preferred contrast', async ({
  page,
  context,
}) => {
  await seed(page, state)
  await page.goto('/')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await tap(page, 'Skin tone')
  await page.getByLabel('Skin swatch hex').fill('#d8ab90')
  await tap(page, 'Compare colors')
  await tap(page, 'Bold')
  await tap(page, 'Save colors & see closet')
  await expect(button(page, 'Closet (3)')).toHaveAttribute('aria-current', 'page')
  const cards = page.locator('.closet-item')
  await expect(cards.first()).toContainText('Navy dress')
  await expect(cards.first()).toContainText('Bold contrast')
  await expect(cards.last()).toContainText('Blue jeans')
  await expect(cards.last()).not.toContainText(/contrast/)
  await tap(page, 'Adjust my colors')
  await tap(page, 'Soft')
  await tap(page, 'Save colors & see closet')
  await expect(cards.first()).toContainText('Oat sweater')
  await tap(page, 'Dresses')
  await expect(cards).toHaveCount(1)
  await cards.first().click()
  await expect(button(page, 'Wear piece')).toBeDisabled()
  await tap(page, 'Close')
  await tap(page, 'Lookbook')
  await expect(button(page, 'Unlock bottom')).toBeVisible()
  await page.reload()
  await tap(page, 'Skin tone')
  await expect(button(page, 'Soft')).toHaveAttribute('aria-pressed', 'true')
  await tap(page, 'See my colors in Closet')
  await tap(page, 'Adjust my colors')
  await tap(page, 'Remove my colors')
  await tap(page, 'Remove swatch')
  await expect(cards.first()).toContainText('Blue jeans')
  await expect(button(page, 'Adjust my colors')).toHaveCount(0)
})

test('wear sorting only counts logged days and opens the last outfit without changing Lookbook', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(2026, 11, 15, 12))
  await seed(page, {
    ...state,
    calendar: [
      { date: '2026-12-09', look, status: 'worn' },
      { date: '2026-12-11', look: { ...look, id: 'friday', name: 'Friday check' }, status: 'worn' },
      {
        date: '2026-12-12',
        look: { ...look, id: 'dress-day', pieces: [dress] },
        status: 'planned',
      },
    ],
  })
  await page.goto('/#closet')
  const sort = async (option: string) => {
    await tap(page, /Filter & sort/)
    await page.getByLabel('Sort by').selectOption({ label: option })
    await tap(page, 'Show 3 pieces')
  }
  const cards = page.locator('.closet-item')
  await sort('Least worn')
  await expect(cards.first()).toContainText('Navy dress')
  await expect(cards.first()).toContainText('No wears logged')
  await sort('Most worn')
  await expect(cards.first()).toContainText('2 wears')
  await cards.first().click()
  await tap(page, /Last worn.*11 Dec 2026/)
  await expect(button(page, 'Calendar')).toHaveAttribute('aria-current', 'page')
  await expect(page.locator('main')).toContainText('Friday check')
  await expect(button(page, /Friday,? 11 December 2026.*worn/i)).toBeVisible()
  await tap(page, 'Lookbook')
  await expect(button(page, 'Unlock bottom')).toBeVisible()
  await expect(button(page, 'View Oat sweater')).toBeVisible()
})

test('one-tap color filtering includes prints, preserves search and can be cleared without opening a sheet', async ({
  page,
}) => {
  const print = { ...top, colors: ['#e1c2af', '#14233a'] }
  await seed(page, { ...state, closet: [print, dress, { ...jeans, colors: ['#a63831'] }] })
  await page.goto('/#closet')
  const rail = page.getByRole('group', { name: 'Quick color filters' })
  await tap(page, 'Filter by blue')
  await expect(rail.getByRole('button', { name: 'Filter by blue' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  const cards = page.locator('.closet-item')
  await expect(cards).toHaveCount(2)
  await expect(cards.first()).toContainText('Oat sweater')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await tap(page, 'Tops')
  await expect(cards).toHaveCount(1)
  await expect(rail.getByRole('button', { name: 'Filter by red' })).toHaveCount(0)
  await tap(page, 'Filter by blue')
  await tap(page, 'All')
  await page.getByRole('searchbox').fill('navy')
  await expect(cards).toHaveCount(2)
  await tap(page, 'Filter by beige')
  await expect(cards).toHaveCount(1)
  await tap(page, 'Filter by beige')
  await expect(page.getByRole('searchbox')).toHaveValue('navy')
  await expect(cards).toHaveCount(2)
})
