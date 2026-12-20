import { expect, type Page } from '@playwright/test'
import { dayOffset } from '../../src/domain/calendar'
import { saveLook, shift } from '../../src/domain/wardrobe'
import { owned } from '../wardrobes'
import { seed, test } from './fixtures'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const today = '2024-03-29'
const when = new Date(2024, 2, 29, 9, 0)
async function populated(page: Page, zh = false) {
  await page.clock.setFixedTime(when)
  const first = saveLook(owned, 'Market day').saved[0]
  const other = saveLook(shift(owned, 'top', 1), 'Picnic').saved[0]
  await seed(page, {
    ...owned,
    calendar: [
      { date: today, status: 'planned', look: other },
      { date: dayOffset(today, -1), status: 'worn', look: first },
      { date: dayOffset(today, -29), status: 'worn', look: first },
      { date: dayOffset(today, -30), status: 'worn', look: other },
    ],
  })
  if (zh) await page.evaluate(() => localStorage.setItem('atelier:language', 'zh-CN'))
  await page.goto('/#closet')
}

test('discover pieces outside this month’s rotation and build a new look offline', async ({
  page,
  context,
}) => {
  await populated(page)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await button(page, 'Insights').click()
  const sheet = page.getByRole('dialog')
  await expect(sheet.locator('.insight-percent')).toHaveText('40%')
  await expect(sheet).toContainText('2 days logged')
  await expect(sheet).toContainText('4 of 10')
  await expect(sheet).toContainText('Crisp White Oxford')
  await button(page, '90 days').click()
  await expect(sheet).toContainText('50%')
  await expect(sheet).toContainText('3 days logged')
  await expect(sheet).not.toContainText('Crisp White Oxford')
  await button(page, 'Most worn (5)').click()
  await expect(sheet.locator('.insight-piece').first()).toContainText('3 wears')
  await button(page, '30 days').click()
  await button(page, 'Rediscover (6)').click()
  await button(page, 'Plan with Crisp White Oxford').click()
  await expect(sheet).toHaveAccessibleName('Plan a look')
  await expect(sheet).toContainText('Built around Crisp White Oxford')
  await button(page, 'Use this look').click()
  await expect(button(page, 'View Crisp White Oxford')).toBeVisible()
  await button(page, 'Calendar').click()
  await expect(page.locator('.day-card')).toContainText('Picnic')
})

test('insights follow the local calendar across tabs, including removal and undo', async ({
  page,
  context,
}) => {
  await page.clock.setFixedTime(when)
  await page.goto('/#closet')
  await button(page, 'Insights').click()
  const sheet = page.getByRole('dialog')
  await expect(sheet.locator('.insight-percent')).toHaveText('0%')
  await expect(button(page, 'Open Lookbook')).toBeVisible()
  const other = await context.newPage()
  await other.clock.setFixedTime(when)
  await other.goto('/')
  await button(other, 'Wore today').click()
  await expect(sheet.locator('.insight-percent')).toHaveText('40%')
  await button(other, 'Undo').click()
  await expect(sheet.locator('.insight-percent')).toHaveText('0%')
  await other.close()
  await button(page, 'Open Lookbook').click()
  await button(page, 'Wore today').click()
  await button(page, 'Closet (10)').click()
  await button(page, 'Insights').click()
  await button(page, 'All time').click()
  await page.locator('.insight-latest').click()
  await expect(page.getByLabel('Choose date')).toHaveValue(today)
  await expect(page.locator('.day-status')).toContainText('Worn')
})

test('category filters, details and the narrow Chinese layout work together', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await populated(page, true)
  await button(page, '穿着统计').click()
  const sheet = page.getByRole('dialog')
  await expect(sheet.locator('.insight-percent')).toHaveText('40%')
  await sheet.locator('[data-category="top"]').click()
  await expect(sheet.locator('.insight-piece')).toHaveCount(3)
  await expect(sheet.locator('.insight-piece').last()).toContainText('Crisp White Oxford')
  expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  await sheet
    .getByRole('button', { name: /Crisp White Oxford/ })
    .first()
    .click()
  await expect(sheet).toContainText('Crisp White Oxford')
  await expect(sheet.locator('.last-worn')).toBeVisible()
})

test('a large closet remains browsable and planning respects locks', async ({ page }) => {
  const extras = Array.from({ length: 28 }, (_, i) => ({
    ...owned.closet[3],
    name: `Tee ${i}`,
    id: `extra-${i}`,
  }))
  await seed(page, { ...owned, closet: [...owned.closet, ...extras], locks: ['top'] })
  await page.goto('/#closet')
  await button(page, 'Insights').click()
  const sheet = page.getByRole('dialog')
  await expect(sheet.locator('.insight-piece')).toHaveCount(12)
  await expect(button(page, 'Plan with Crisp White Oxford')).toHaveCount(0)
  await expect(button(page, 'Plan with Olive Twill Overshirt')).toBeVisible()
  await button(page, 'Show more pieces · 12 of 38').click()
  await expect(sheet.locator('.insight-piece')).toHaveCount(24)
  await sheet.locator('[data-category="top"]').click()
  await expect(sheet.locator('.insight-piece')).toHaveCount(12)
  await button(page, 'Clear filter · Tops').click()
  await expect(button(page, 'Rediscover (38)')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
})
