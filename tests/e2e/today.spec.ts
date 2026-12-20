import { expect, type Page } from '@playwright/test'
import { currentLook } from '../../src/domain/calendar'
import { shift } from '../../src/domain/wardrobe'
import { owned } from '../wardrobes'
import { seed, test } from './fixtures'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const date = '2026-12-20'
const time = new Date(2026, 11, 20, 9, 0)
async function planned(page: Page, status: 'planned' | 'worn' = 'planned') {
  const look = currentLook(owned)
  if (!look) throw Error('Empty fixture')
  await page.clock.setFixedTime(time)
  await seed(page, {
    ...shift(owned, 'top', 1),
    locks: ['bottom'],
    calendar: [{ date, status, look: { ...look, name: 'Market day' } }],
  })
  await page.goto('/')
}

test('log today from Lookbook offline, undo or visit the exact date without a duplicate', async ({
  page,
  context,
}) => {
  await page.clock.setFixedTime(time)
  await page.goto('/')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await button(page, 'Calendar').click()
  await page.getByLabel('Choose date').fill('2027-01-05')
  await button(page, 'Lookbook').click()
  await button(page, 'Lock top').click()
  const log = button(page, 'Wore today')
  await expect(log).toBeEnabled()
  await log.focus()
  await log.press('Enter')
  await expect(button(page, 'Logged today')).toBeFocused()
  await expect(button(page, 'Logged today')).toBeVisible()
  await expect(button(page, 'Undo')).toBeVisible()
  await button(page, 'Undo').click()
  await expect(log).toBeEnabled()
  await log.click()
  await button(page, 'Logged today').click()
  await expect(page.getByLabel('Choose date')).toHaveValue(date)
  await expect(page.locator('.day-status')).toContainText('Worn')
  await page.reload()
  await button(page, 'Lookbook').click()
  await expect(button(page, 'Unlock top')).toBeVisible()
  await expect(button(page, 'Logged today')).toBeVisible()
  await button(page, 'View Olive Twill Overshirt').click()
  await expect(page.getByRole('dialog')).toContainText('1 wear')
})

test('review two outfits and mark the original plan worn without changing the current selection', async ({
  page,
}) => {
  await planned(page)
  const review = button(page, 'Review today')
  await expect(review).toBeEnabled()
  await review.focus()
  await review.press('Enter')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Market day')
  await expect(dialog).toContainText('Crisp White Oxford')
  await page.keyboard.press('Escape')
  await expect(review).toBeFocused()
  await review.click()
  await button(page, 'Wore as planned').click()
  await expect(dialog).toHaveCount(0)
  await expect(button(page, 'View Crisp White Oxford')).toBeVisible()
  await expect(button(page, 'Unlock bottom')).toBeVisible()
  await review.click()
  await expect(button(page, 'Wore as planned')).toHaveCount(0)
  await button(page, 'View today in Calendar').click()
  await expect(page.locator('.day-card')).toContainText('Market day')
  await expect(page.locator('.day-status')).toContainText('Worn')
})

test('replace a different wear explicitly, then undo and confirm a matching plan in one tap', async ({
  page,
}) => {
  await planned(page, 'worn')
  await button(page, 'Review today').click()
  await button(page, 'Replace worn look').click()
  await expect(button(page, 'Logged today')).toBeVisible()
  await button(page, 'Undo').click()
  await expect(button(page, 'Review today')).toBeVisible()
  await button(page, 'Previous top').click()
  await expect(button(page, 'Logged today')).toBeVisible()
  await button(page, 'Logged today').click()
  await expect(page.locator('.day-card')).toContainText('Market day')
  await button(page, 'Remove from calendar').click()
  await button(page, 'Plan for today').click()
  await button(page, 'Lookbook').click()
  await button(page, 'Mark worn').click()
  await expect(button(page, 'Logged today')).toBeVisible()
})

test('a change in another tab invalidates an open replacement decision', async ({
  page,
  context,
}) => {
  await planned(page)
  await button(page, 'Review today').click()
  const other = await context.newPage()
  await other.clock.setFixedTime(time)
  await other.goto('/#calendar')
  await button(other, 'Remove from calendar').click()
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
  await expect(button(page, 'Wear instead')).toHaveCount(0)
  await button(page, 'See latest').click()
  await expect(page.locator('.day-status')).toContainText('From Lookbook')
  await other.close()
})

test('a suspended review cannot replace yesterday after midnight', async ({ page }) => {
  await planned(page, 'worn')
  await button(page, 'Review today').click()
  await page.clock.setFixedTime(new Date(2026, 11, 21, 0, 5))
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
  await button(page, 'See latest').click()
  await expect(page.getByLabel('Choose date')).toHaveValue('2026-12-21')
  await page.getByLabel('Choose date').fill(date)
  await expect(page.locator('.day-card')).toContainText('Market day')
})
