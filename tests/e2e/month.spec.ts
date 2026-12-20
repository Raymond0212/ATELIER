import { expect, type Page } from '@playwright/test'
import type { Wardrobe } from '../../src/domain/types'
import { saveLook, shift } from '../../src/domain/wardrobe'
import { owned } from '../wardrobes'
import { seed, test } from './fixtures'

const today = new Date(2026, 11, 20, 12)
const train = saveLook(owned, 'Train').saved[0]
const summit = saveLook(shift(owned, 'top', 1), 'Summit').saved[0]
const state: Wardrobe = {
  ...owned,
  saved: [train],
  locks: ['bottom'],
  calendar: [
    { date: '2026-12-02', status: 'worn', look: train },
    { date: '2026-12-20', status: 'worn', look: train },
    { date: '2026-12-31', status: 'planned', look: summit },
    { date: '2027-01-04', status: 'planned', look: train },
  ],
}
const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })
const tap = (page: Page, name: string | RegExp) => button(page, name).click()
const sheet = (page: Page) => page.getByRole('dialog')
const day = (page: Page, date: string) => sheet(page).locator(`[data-date="${date}"]`)
async function open(page: Page) {
  await page.clock.setFixedTime(today)
  await seed(page, state)
  await page.goto('/#calendar')
  await tap(page, /Month view.*December 2026/)
}

test('browse offline, open a previous look and return from a plan without changing the wardrobe', async ({
  page,
  context,
}) => {
  await open(page)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  const view = sheet(page)
  await expect(view).toHaveAccessibleName('Month view')
  await expect(view.locator('[data-date]')).toHaveCount(31)
  await expect(day(page, '2026-12-02')).toHaveAccessibleName(/December 2026.*worn.*Train/i)
  await expect(day(page, '2026-12-02').locator('img')).toBeVisible()
  await expect(day(page, '2026-12-20')).toHaveAttribute('aria-current', 'date')
  await expect(day(page, '2026-12-20')).toHaveAttribute('aria-pressed', 'true')
  await expect(day(page, '2026-12-31')).toHaveAccessibleName(/December 2026.*planned.*Summit/i)
  await expect(view).toContainText('2 worn')
  await expect(view).toContainText('1 planned')
  await expect(view).toContainText('4 pieces worn')
  await tap(page, 'Next month')
  await expect(view).toContainText('January 2027')
  await expect(view).toContainText('0 worn')
  await expect(day(page, '2027-01-04')).toHaveAccessibleName(/planned.*Train/i)
  await tap(page, 'Previous month')
  await day(page, '2026-12-31').click()
  await expect(page.getByLabel('Choose date')).toHaveValue('2026-12-31')
  await expect(page.locator('.week-strip [aria-pressed="true"]')).toBeFocused()
  await expect(page.locator('.day-card')).toContainText('Summit')
  await tap(page, /Month view/)
  await day(page, '2026-12-02').click()
  await expect(page.locator('.day-card')).toContainText('Train')
  await tap(page, 'Lookbook')
  await expect(button(page, 'Unlock bottom')).toBeVisible()
  await expect(button(page, 'View Olive Twill Overshirt')).toBeVisible()
})

test('keyboard users can cross month boundaries, cancel browsing, and pick leap day', async ({
  page,
}) => {
  await open(page)
  const view = sheet(page)
  await day(page, '2026-12-31').press('ArrowRight')
  await expect(day(page, '2027-01-01')).toBeFocused()
  await page.keyboard.press('Home')
  await expect(day(page, '2026-12-28')).toBeFocused()
  await page.keyboard.press('End')
  await expect(day(page, '2027-01-03')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(view).toHaveCount(0)
  await expect(page.getByLabel('Choose date')).toHaveValue('2026-12-20')
  await page.getByLabel('Choose date').fill('2027-01-31')
  await tap(page, /Month view/)
  await day(page, '2027-01-31').press('Shift+PageDown')
  await expect(day(page, '2028-01-31')).toBeFocused()
  await page.keyboard.press('PageDown')
  await expect(day(page, '2028-02-29')).toBeFocused()
  await expect(view.locator('[data-date]')).toHaveCount(29)
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Choose date')).toHaveValue('2028-02-29')
  await tap(page, 'Plan for Tuesday')
  await tap(page, /Month view/)
  await expect(day(page, '2028-02-29')).toHaveAccessibleName(/planned/i)
  await tap(page, 'Go to today')
  await expect(page.getByLabel('Choose date')).toHaveValue('2026-12-20')
})

test('a scheduled look stays a proposal when the month picker lands on an occupied day', async ({
  page,
}) => {
  await open(page)
  await tap(page, 'Close')
  await tap(page, 'Saved (1)')
  await tap(page, 'Schedule Train')
  await tap(page, /Month view/)
  await day(page, '2026-12-31').click()
  await expect(page.locator('.day-warning')).toContainText('Summit')
  await tap(page, 'Cancel change')
  await expect(page.locator('.day-card')).toContainText('Summit')
  await tap(page, /Month view/)
  await tap(page, 'Next year')
  await expect(sheet(page)).toContainText('December 2027')
  await tap(page, 'Previous year')
  await expect(sheet(page)).toContainText('December 2026')
  await tap(page, 'Close')
  await expect(page.getByLabel('Choose date')).toHaveValue('2026-12-31')
})

test('month thumbnails and counts follow another window while the sheet stays open', async ({
  page,
  context,
}) => {
  await open(page)
  const other = await context.newPage()
  await other.clock.setFixedTime(today)
  await other.goto('/#calendar')
  await tap(other, 'Remove from calendar')
  await expect(sheet(page)).toContainText('1 worn')
  await expect(day(page, '2026-12-20').locator('img')).toHaveCount(0)
  await tap(other, 'Undo')
  await expect(sheet(page)).toContainText('2 worn')
  await expect(day(page, '2026-12-20').locator('img')).toBeVisible()
  await other.close()
})

test('month controls fit at 320px through the year and Back keeps the original date', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await open(page)
  const view = sheet(page)
  for (let m = 12; m >= 1; --m) {
    await expect(day(page, `2026-${String(m).padStart(2, '0')}-01`)).toBeVisible()
    expect(await view.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
    await tap(page, 'Previous month')
  }
  await page.goBack()
  await expect(view).toHaveCount(0)
  await expect(page.getByLabel('Choose date')).toHaveValue('2026-12-20')
  await expect(button(page, /Month view.*December 2026/)).toBeVisible()
})

test('Chinese six-week months fit small screens and the date picker remains usable', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.clock.setFixedTime(new Date(2026, 2, 22, 12))
  await seed(page, state)
  await page.evaluate(() => localStorage.setItem('atelier:language', 'zh-CN'))
  await page.goto('/#calendar')
  await tap(page, /月视图.*2026年3月/)
  const view = sheet(page)
  await expect(view.locator('[data-date]')).toHaveCount(31)
  await expect(view).toContainText('已穿 0 天')
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [590, 360],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    expect(await view.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
    expect(await page.locator('main').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  }
  await day(page, '2026-03-31').click()
  await expect(page.locator('.date-jump input')).toHaveValue('2026-03-31')
})
