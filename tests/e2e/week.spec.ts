import { readFile } from 'node:fs/promises'
import { expect, type Page } from '@playwright/test'
import { createTrip } from '../../src/domain/packing'
import type { Wardrobe } from '../../src/domain/types'
import { putPiece, saveLook, shift } from '../../src/domain/wardrobe'
import { readBackup } from '../../src/storage/backup'
import { owned } from '../wardrobes'
import { seed, test } from './fixtures'

const time = new Date(2028, 1, 28, 12)
const today = '2028-02-28'
const last = '2028-03-05'
const jacket = {
  ...owned.closet[2],
  id: 'jacket',
  name: 'City coat',
  category: 'outerwear' as const,
}
const base = saveLook(putPiece(owned, jacket), 'Airport')
const trip = createTrip({ name: 'Fukuoka', start: today, end: last })
const state: Wardrobe = {
  ...base,
  locks: ['outerwear'],
  calendar: [
    { date: today, status: 'worn', look: base.saved[0] },
    {
      date: '2028-03-02',
      status: 'planned',
      look: saveLook(shift(base, 'top', 1), 'Dinner').saved[0],
    },
  ],
  trips: [trip],
}
const btn = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })
const tap = (page: Page, name: string | RegExp) => btn(page, name).click()
const sheet = (page: Page) => page.getByRole('dialog')
const picks = (page: Page) => sheet(page).getByRole('checkbox')

async function open(page: Page, seedState: Wardrobe = state) {
  await page.clock.setFixedTime(time)
  await seed(page, seedState)
  await page.goto('/#calendar')
  await tap(page, 'Plan a week')
}
async function backup(page: Page) {
  await tap(page, 'Manage closet')
  const file = page.waitForEvent('download')
  await tap(page, 'Download backup')
  const bytes = await readFile(await (await file).path())
  await tap(page, 'Close')
  return (await readBackup(new Blob([bytes]))).wardrobe
}

test('review the next seven days offline, adjust a single day, skip weekends and undo together', async ({
  page,
  context,
}) => {
  await open(page)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await expect(picks(page)).toHaveCount(5)
  await expect(sheet(page)).toContainText('Dinner')
  await expect(sheet(page)).toContainText('Airport')
  await expect(btn(page, 'Plan 5 days')).toBeEnabled()
  await tap(page, 'Select none')
  await expect(btn(page, 'Select a day')).toBeDisabled()
  await expect(picks(page).first()).not.toBeChecked()
  await tap(page, 'Weekdays')
  await expect(btn(page, 'Plan 3 days')).toBeEnabled()
  const day = sheet(page)
    .locator('li')
    .filter({ has: page.getByRole('checkbox', { name: /29 February/ }) })
  const caption = day.locator('.week-option p')
  const before = await caption.innerText()
  await day.getByRole('button', { name: /Next outfit/ }).click()
  await expect(caption).not.toHaveText(before)
  await day.getByRole('button', { name: /Previous outfit/ }).click()
  await expect(caption).toHaveText(before)
  await picks(page).nth(1).uncheck()
  await tap(page, 'Plan 2 days')
  await expect(sheet(page)).toHaveCount(0)
  await expect(page.getByLabel('Choose date')).toHaveValue('2028-02-29')
  await expect(page.locator('.day-status')).toContainText('Planned')
  await tap(page, 'Undo')
  await expect(page.locator('.day-status')).toContainText('From Lookbook')
  await page.reload()
  const restored = await backup(page)
  expect(restored.calendar).toEqual(state.calendar)
  expect(restored.outfit).toEqual(state.outfit)
  expect(restored.locks).toEqual(state.locks)
})

test('a saved rotation keeps the original bookings, updates a packing list and survives an offline reload and ZIP', async ({
  page,
  context,
}) => {
  await open(page)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await tap(page, 'Saved looks')
  await expect(btn(page, /Next outfit/)).toHaveCount(0)
  await expect(sheet(page)).toContainText('Some outfits repeat')
  await tap(page, 'Select none')
  await picks(page).first().check()
  await expect(sheet(page)).toContainText('Some outfits repeat')
  await tap(page, 'All open days')
  await tap(page, 'Plan 5 days')
  await expect(sheet(page)).toHaveCount(0)
  await expect(page.getByLabel('Choose date')).toHaveValue('2028-02-29')
  await expect(page.locator('.day-status')).toContainText('Planned')
  await expect(page.locator('.day-card')).toContainText('Airport')
  await page.reload()
  await tap(page, 'Packing lists')
  await expect(sheet(page)).toContainText('7 of 7 days')
  await tap(page, 'Close')
  await tap(page, 'Plan a week')
  await expect(sheet(page)).toContainText('Every day already has an outfit')
  await expect(picks(page)).toHaveCount(0)
  await page.getByLabel('Week starts on').fill('2028-03-05')
  await expect(btn(page, 'Plan 6 days')).toBeEnabled()
  await page.keyboard.press('Escape')
  const saved = await backup(page)
  expect(saved.calendar?.slice(0, 2)).toEqual(state.calendar)
  expect(saved.calendar?.slice(2).map((day) => day.look.name)).toEqual(Array(5).fill('Airport'))
  expect(saved.calendar?.filter((day) => day.status === 'worn')).toHaveLength(1)
  expect(saved.outfit).toEqual(state.outfit)
  expect(saved.saved).toEqual(state.saved)
  expect(saved.locks).toEqual(state.locks)
})

test('another tab booking a day invalidates the review and the next preview keeps that date', async ({
  page,
  context,
}) => {
  await open(page, owned)
  const other = await context.newPage()
  await other.clock.setFixedTime(time)
  await other.goto('/#calendar')
  await tap(other, 'Wore today')
  await expect(sheet(page).getByRole('alert')).toBeVisible()
  await expect(btn(page, 'Plan 7 days')).toHaveCount(0)
  await tap(page, 'See latest')
  await expect(picks(page)).toHaveCount(6)
  await tap(page, 'Plan 6 days')
  await expect(page.getByLabel('Choose date')).toHaveValue('2028-02-29')
  expect((await backup(page)).calendar?.find((day) => day.date === today)?.status).toBe('worn')
  await other.close()
})

test('a failed weekly write keeps every choice available for a single retry', async ({ page }) => {
  await open(page)
  await tap(page, 'Weekdays')
  const next = btn(page, /Next outfit/).first()
  await next.click()
  const choice = sheet(page).locator('.week-option').first()
  const chosen = await choice.innerText()
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (value: unknown, key?: IDBValidKey) {
      if (this.name === 'state' && key === 'current') {
        IDBObjectStore.prototype.put = put
        throw new DOMException('Test quota', 'QuotaExceededError')
      }
      return put.call(this, value, key)
    }
  })
  await tap(page, 'Plan 3 days')
  await expect(sheet(page).getByRole('alert')).toContainText('storage is full')
  await expect(picks(page).nth(4)).not.toBeChecked()
  expect(await choice.innerText()).toBe(chosen)
  await tap(page, 'Plan 3 days')
  await expect(sheet(page)).toHaveCount(0)
  await expect(page.getByLabel('Choose date')).toHaveValue('2028-02-29')
  const saved = await backup(page)
  expect(saved.calendar?.map((day) => day.date)).toEqual([
    today,
    '2028-03-02',
    '2028-02-29',
    '2028-03-01',
    '2028-03-03',
  ])
  expect(saved.calendar?.[2].look.pieces.map((p) => p.name).join(' · ')).toBe(chosen.trim())
})

test('a lost last bookmark never leaves the refreshed review stuck in Saved looks', async ({
  page,
  context,
}) => {
  await open(page)
  await tap(page, 'Saved looks')
  const other = await context.newPage()
  await other.goto('/')
  await tap(other, 'Unsave look')
  await expect(sheet(page).getByRole('alert')).toBeVisible()
  await tap(page, 'See latest')
  await expect(btn(page, 'Saved looks')).toHaveCount(0)
  await expect(btn(page, 'Plan 5 days')).toBeEnabled()
  await other.close()
})

test('check the only date left in the year range or clear every selection without a write', async ({
  page,
}) => {
  await open(page)
  await page.getByLabel('Week starts on').fill('9999-12-31')
  await expect(picks(page)).toHaveCount(1)
  await picks(page).first().uncheck()
  await expect(btn(page, 'Select a day')).toBeDisabled()
  await tap(page, 'All open days')
  await tap(page, 'Plan 1 day')
  await expect(page.getByLabel('Choose date')).toHaveValue('9999-12-31')
  await expect(page.locator('.day-status')).toContainText('Planned')
})

test('a suspended review checks the clock again before saving', async ({ page }) => {
  await open(page, owned)
  await btn(page, 'Plan 7 days').focus()
  await page.clock.setFixedTime(new Date(2028, 1, 29, 0, 2))
  // WebKit may have already removed the focused button by the time the tab resumes.
  await page.keyboard.press('Enter')
  await expect(sheet(page).getByRole('alert')).toBeVisible()
  await tap(page, 'See latest')
  await expect(page.getByLabel('Week starts on')).toHaveValue('2028-02-29')
  await page.keyboard.press('Escape')
  expect((await backup(page)).calendar).toBeUndefined()
})

test('Chinese keyboard controls on a short phone can choose one day and retain an outerwear lock', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.clock.setFixedTime(time)
  await seed(page, state)
  await page.evaluate(() => localStorage.setItem('atelier:language', 'zh-CN'))
  await page.goto('/#calendar')
  const open = btn(page, '规划一周')
  await open.press('Enter')
  await expect(picks(page)).toHaveCount(5)
  await tap(page, '工作日')
  for (const i of [1, 2]) await picks(page).nth(i).press('Space')
  await expect(btn(page, '安排 1 天')).toBeEnabled()
  expect(await sheet(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  await btn(page, '安排 1 天').press('Enter')
  await expect(page.getByLabel('选择日期')).toHaveValue('2028-02-29')
  await expect(page.locator('.day-card')).toContainText('City coat')
  await tap(page, '撤销')
  await expect(page.locator('.day-status')).toContainText('来自穿搭页')
})
