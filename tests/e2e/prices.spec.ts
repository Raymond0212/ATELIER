import { readFile } from 'node:fs/promises'
import { expect, type Page } from '@playwright/test'
import { calendarDay, dayOffset } from '../../src/domain/calendar'
import { saveLook } from '../../src/domain/wardrobe'
import { readBackup } from '../../src/storage/backup'
import { owned } from '../wardrobes'
import { seed, test } from './fixtures'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const view = (page: Page) => button(page, 'View Olive Twill Overshirt').click()
const calendar = calendarDay()
const look = saveLook(owned, 'Day').saved[0]
async function edit(page: Page) {
  await view(page)
  await button(page, 'Edit piece').click()
  await page.locator('.price-editor summary').click()
  return page.getByRole('textbox', { name: 'Amount', exact: true })
}

test('an optional price validates before save, persists offline and uses all confirmed wears', async ({
  page,
  context,
}) => {
  await seed(page, {
    ...owned,
    calendar: [
      { date: calendar, status: 'planned', look },
      { date: dayOffset(calendar, -21), status: 'worn', look },
      { date: dayOffset(calendar, -91), status: 'worn', look },
    ],
  })
  await page.goto('/')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  const amount = await edit(page)
  await page.getByRole('combobox', { name: 'Currency', exact: true }).selectOption('JPY')
  await amount.fill('70.50')
  const dialog = page.getByRole('dialog')
  await expect(amount).toHaveAttribute('aria-invalid', 'true')
  await expect(button(page, 'Save changes')).toBeDisabled()
  await expect(dialog.getByRole('alert')).toContainText('whole')
  await page.getByRole('combobox', { name: 'Currency', exact: true }).selectOption('SGD')
  await expect(button(page, 'Save changes')).toBeEnabled()
  await button(page, 'Save changes').click()
  await expect(dialog).toHaveCount(0)
  await page.reload()
  await view(page)
  await expect(dialog.locator('.piece-cost')).toContainText(/SGD\s*35\.25/)
  await button(page, 'Close').click()
  await button(page, 'Closet (10)').click()
  await button(page, 'Insights').click()
  await button(page, 'Costs (1)').click()
  await expect(dialog).toContainText(/SGD\s*35\.25 per wear/)
  await button(page, 'All time').click()
  await expect(dialog).toContainText(/SGD\s*35\.25 per wear/)
  await button(page, 'Close').click()
  await button(page, 'Lookbook').click()
  await button(page, 'Mark worn').click()
  await expect(button(page, 'Logged today')).toBeVisible()
  await view(page)
  await expect(dialog.locator('.piece-cost')).toContainText(/SGD\s*23\.50/)
  await button(page, 'Close').click()
  const existing = await edit(page)
  await expect(existing).toHaveValue('70.50')
  await existing.clear()
  await button(page, 'Save changes').click()
  await expect(dialog).toHaveCount(0)
  await view(page)
  await expect(dialog.locator('.piece-cost')).toHaveCount(0)
  await button(page, 'Close').click()
  await button(page, 'Undo').click()
  await view(page)
  await expect(dialog.locator('.piece-cost')).toContainText(/SGD\s*23\.50/)
})

test('a priced look survives a full backup while a selection omits every price', async ({
  page,
}, testInfo) => {
  await page.goto('/')
  const amount = await edit(page)
  await page.getByRole('combobox', { name: 'Currency', exact: true }).selectOption('USD')
  await amount.fill('105.95')
  await button(page, 'Save changes').click()
  await button(page, 'Save look').click()
  await expect(button(page, 'Unsave look')).toBeVisible()
  async function download(label: string, file: string) {
    const wait = page.waitForEvent('download')
    await button(page, label).click()
    const path = testInfo.outputPath(file)
    await (await wait).saveAs(path)
    return readBackup(new Blob([await readFile(path)]))
  }
  await button(page, 'Manage closet').click()
  const full = await download('Download backup', 'full.zip')
  expect(full.wardrobe.saved[0].pieces.find((p) => p.category === 'top')?.price).toEqual({
    currency: 'USD',
    minor: 10595,
  })
  await button(page, 'Close').click()
  await button(page, 'Closet (10)').click()
  await button(page, 'Select pieces').click()
  await button(page, 'Select all shown').click()
  await button(page, 'Export selected').click()
  await page.getByRole('checkbox', { name: /Include 1 saved look/ }).check()
  const part = await download('Download selection', 'part.zip')
  expect(part.wardrobe.saved).toHaveLength(1)
  expect(JSON.stringify(part.wardrobe)).not.toContain('"price"')
})

test('a new zero-price piece is distinct from an empty field and works in Chinese', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.evaluate(() => localStorage.setItem('atelier:language', 'zh-CN'))
  await page.goto('/')
  await page.locator('.header-actions .add').click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('input[name=name]').fill('礼物')
  await dialog.locator('.price-editor summary').click()
  await expect(dialog.getByLabel('币种')).toHaveValue('CNY')
  const price = dialog.getByLabel('金额', { exact: true })
  await price.fill('abc')
  await expect(dialog.getByRole('alert')).toBeVisible()
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  await price.fill('0')
  await dialog.locator('button[type="submit"]').click()
  await expect(dialog).toHaveCount(0)
  await page.getByRole('button', { name: /礼物/ }).first().click()
  await expect(dialog.locator('.piece-cost')).toContainText(/CNY\s*0\.00/)
  await expect(dialog.locator('.piece-cost')).toContainText('穿过后')
})
