import { expect, type Page } from '@playwright/test'
import { dayOffset } from '../../src/domain/dates'
import { organize } from '../../src/domain/organize'
import type { Wardrobe } from '../../src/domain/types'
import { saveLook, shift } from '../../src/domain/wardrobe'
import { owned } from '../wardrobes'
import { seed, test } from './fixtures'

const now = new Date(2026, 11, 20, 12)
const train = saveLook(owned, 'Café express').saved[0]
const summit = saveLook(shift(owned, 'top', 1), 'Summit').saved[0]
const state: Wardrobe = {
  ...owned,
  locks: ['bottom'],
  calendar: [
    { date: '2025-03-10', status: 'worn', look: train },
    { date: '2026-11-13', status: 'worn', look: train },
    { date: '2026-12-02', status: 'worn', look: summit },
    { date: '2027-01-01', status: 'planned', look: summit },
  ],
}
const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })
const tap = (page: Page, name: string | RegExp) => button(page, name).click()
const sheet = (page: Page) => page.getByRole('dialog')
const date = (page: Page) => page.locator('.date-jump input')
async function start(page: Page, wardrobe = state, language = 'en') {
  await page.clock.setFixedTime(now)
  await seed(page, wardrobe)
  await page.evaluate((code) => localStorage.setItem('atelier:language', code), language)
  await page.goto('/#calendar')
}
test('find a calendar-only look, jump to it and reuse it offline without moving the source or changing Lookbook', async ({
  page,
  context,
}) => {
  await start(page)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await tap(page, 'Search calendar')
  const dialog = sheet(page)
  const search = dialog.getByRole('searchbox')
  await expect(dialog).toContainText('4 dates')
  await search.fill('cafe 2025 上衣')
  await expect(dialog).toContainText('1 date')
  await expect(dialog).not.toContainText('Summit')
  await expect(dialog.locator('img')).toHaveCount(4)
  await tap(page, /View .*10 Mar 2025.*Café express/)
  await expect(date(page)).toHaveValue('2025-03-10')
  await expect(page.locator('.week-strip [aria-pressed="true"]')).toBeFocused()
  await tap(page, 'Today')
  await tap(page, 'Search calendar')
  await tap(page, 'Planned')
  await expect(dialog).toContainText('1 date')
  await tap(page, 'Worn')
  await search.fill('summit 2026')
  await expect(dialog).toContainText('1 date')
  await tap(page, /Use on 20 Dec 2026.*Summit/)
  await expect(page.locator('.day-card')).toContainText('Summit')
  await expect(button(page, 'Cancel change')).toBeVisible()
  await tap(page, 'Wore today')
  await expect(button(page, 'Undo')).toBeVisible()
  await page.reload()
  await expect(page.locator('.day-card')).toContainText('Summit')
  await tap(page, 'Search calendar')
  await expect(dialog).toContainText('5 dates')
  await expect(button(page, /Use on 20 Dec 2026.*20 Dec 2026/)).toHaveCount(0)
  await tap(page, /View .*2 Dec 2026.*Summit/)
  await expect(date(page)).toHaveValue('2026-12-02')
  await tap(page, 'Lookbook')
  await expect(button(page, 'Unlock bottom')).toBeVisible()
  await expect(button(page, 'View Olive Twill Overshirt')).toBeVisible()
  await expect(button(page, 'Saved (0)')).toBeVisible()
})

test('reusing a look on an occupied day requires confirmation, supports cancel and undo and protects the original plan', async ({
  page,
}) => {
  await start(page, { ...state, saved: [summit] })
  await date(page).fill('2027-01-01')
  await tap(page, 'Change outfit')
  await sheet(page).getByRole('button', { name: 'Search calendar' }).click()
  await tap(page, /Use on 1 Jan 2027.*13 Nov 2026/)
  await expect(page.locator('.day-warning')).toContainText('Summit')
  await tap(page, 'Cancel change')
  await expect(page.locator('.day-card')).toContainText('Summit')
  await tap(page, 'Search calendar')
  await tap(page, /Use on 1 Jan 2027.*13 Nov 2026/)
  await expect(button(page, 'Wore today')).toHaveCount(0)
  await tap(page, 'Replace plan')
  await expect(page.locator('.day-card')).toContainText('Café express')
  await tap(page, 'Undo')
  await expect(page.locator('.day-card')).toContainText('Summit')
  await tap(page, 'Search calendar')
  await tap(page, /View .*13 Nov 2026/)
  await expect(page.locator('.day-card')).toContainText('Café express')
})

test('do not revive archived or dirty pieces, even when Lookbook and Saved are empty', async ({
  page,
}) => {
  const washed = organize(state, [owned.closet[2]], { kind: 'wash' })
  await start(page, organize(washed, washed.closet, { kind: 'archive' }))
  await tap(page, 'Search calendar')
  await tap(page, /Use on 20 Dec 2026.*13 Nov 2026/)
  await expect(page.locator('.day-card')).toContainText('3 pieces are outside')
  await expect(page.locator('.day-card')).toContainText('laundry')
  await tap(page, 'Plan for today')
  await expect(button(page, 'Check laundry')).toBeVisible()
  await expect(button(page, 'Closet (0)')).toBeVisible()
  await tap(page, 'Change outfit')
  await expect(sheet(page).getByRole('searchbox')).toBeVisible()
  await tap(page, 'Close')
  await page.reload()
  await expect(button(page, 'Check laundry')).toBeVisible()
  await expect(button(page, 'Closet (0)')).toBeVisible()
})

test('a second tab can update open results but cannot silently replace a pending choice', async ({
  page,
  context,
}) => {
  await start(page)
  await tap(page, 'Search calendar')
  const other = await context.newPage()
  await other.clock.setFixedTime(now)
  await other.goto('/#calendar')
  await tap(other, 'Plan for today')
  await expect(sheet(page)).toContainText('5 dates')
  await tap(page, /Use on 20 Dec 2026.*2 Dec 2026/)
  await expect(page.locator('.day-warning')).toBeVisible()
  await tap(other, 'Remove from calendar')
  await expect(page.getByRole('alert')).toContainText('Your closet changed')
  await tap(page, 'See latest')
  await expect(button(page, 'Wore today')).toBeVisible()
  await other.close()
})

test('search history in Chinese, load more days and recover from empty results on narrow screens', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const look = { ...train, name: '日常通勤'.repeat(12) }
  const calendar = Array.from({ length: 27 }, (_, i) => ({
    date: dayOffset('2026-12-19', -i),
    status: 'worn' as const,
    look,
  }))
  await start(page, { ...state, calendar }, 'zh-CN')
  await tap(page, '搜索日历')
  const view = sheet(page)
  await expect(view.locator('.history-result')).toHaveCount(12)
  await tap(page, '显示更多日期')
  await expect(view.locator('.history-result')).toHaveCount(24)
  await tap(page, '显示更多日期')
  await expect(view.locator('.history-result')).toHaveCount(27)
  await expect(button(page, '显示更多日期')).toHaveCount(0)
  const search = view.getByRole('searchbox')
  await search.fill('2025')
  await expect(view).toContainText('没有找到符合条件的穿搭')
  await search.fill('通勤 2026年12月13日')
  await expect(view.locator('.history-result')).toHaveCount(1)
  for (const width of [320, 375, 600, 1200]) {
    await page.setViewportSize({ width, height: 640 })
    expect(await view.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  }
  await tap(page, /用于2026年12月20日/)
  await expect(page.locator('.day-card')).toContainText('日常通勤')
  await tap(page, '取消更改')
  await expect(date(page)).toHaveValue('2026-12-20')
})
