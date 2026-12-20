import { readFile } from 'node:fs/promises'
import { expect, type Page } from '@playwright/test'
import { initial } from '../../src/domain/collection'
import { organize } from '../../src/domain/organize'
import { createTrip } from '../../src/domain/packing'
import type { Wardrobe } from '../../src/domain/types'
import { putPiece, saveLook, shift } from '../../src/domain/wardrobe'
import { createBackup, readBackup } from '../../src/storage/backup'
import { owned } from '../wardrobes'
import { seed, test } from './fixtures'

const time = new Date(2026, 11, 20, 12)
const start = '2026-12-20'
const end = '2026-12-22'
const first = putPiece(owned, { ...owned.closet[2], price: { currency: 'CNY', minor: 9452 } })
const trip = createTrip({ name: 'Osaka', start, end })
const base: Wardrobe = {
  ...first,
  calendar: [
    { date: start, status: 'worn', look: saveLook(first, 'Train').saved[0] },
    { date: end, status: 'planned', look: saveLook(shift(first, 'top', 1), 'Dinner').saved[0] },
  ],
}
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const tap = (page: Page, name: string) => button(page, name).click()
const sheet = (page: Page) => page.getByRole('dialog')
const pack = (page: Page, name: RegExp) => sheet(page).getByRole('checkbox', { name })
const progress = (page: Page) => sheet(page).locator('.packing-progress')
async function open(page: Page, state = base) {
  await page.clock.setFixedTime(time)
  await seed(page, state)
  await page.goto('/#calendar')
  await tap(page, 'Packing lists')
}
async function create(page: Page) {
  const dialog = sheet(page)
  await dialog.getByLabel('Trip name').fill('Osaka')
  await expect(dialog.getByLabel('Start date')).toHaveValue(start)
  await dialog.getByLabel('End date').fill('2026-12-19')
  await expect(dialog.getByRole('alert')).toBeVisible()
  await expect(button(page, 'Create list')).toBeDisabled()
  await dialog.getByLabel('End date').fill(end)
  await tap(page, 'Create list')
}

test('build a packing list from two days, pack extras offline and download a private checklist', async ({
  page,
  context,
}, testInfo) => {
  await open(page)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await create(page)
  const dialog = sheet(page)
  await expect(progress(page)).toContainText('0 of 5 packed')
  await expect(pack(page, /Sand Pleated/)).toHaveCount(1)
  await expect(dialog).toContainText('2 of 3 days')
  await pack(page, /Olive Twill/).check()
  await pack(page, /Sand Pleated/).check()
  await tap(page, 'Add pieces')
  await dialog.getByRole('searchbox').fill('black tee')
  await pack(page, /Heavyweight Black Tee/).check()
  await tap(page, 'Save changes')
  await expect(progress(page)).toContainText('2 of 6 packed')
  await tap(page, 'Add essential')
  await dialog.getByLabel('Item name').fill('Charging cable')
  await dialog.getByLabel('Quantity').fill('2')
  await tap(page, 'Add item')
  await pack(page, /Charging cable/).check()
  await expect(progress(page)).toContainText('3 of 7 packed')
  await tap(page, 'Close')
  await page.reload()
  await tap(page, 'Packing lists')
  await expect(progress(page)).toContainText('3 of 7 packed')
  await expect(pack(page, /Charging cable/)).toBeChecked()
  const download = page.waitForEvent('download')
  await tap(page, 'Download checklist')
  const path = testInfo.outputPath('packing.txt')
  await (await download).saveAs(path)
  const text = await readFile(path, 'utf8')
  expect(text).toContain('Osaka')
  expect(text).toContain('[x] Charging cable × 2')
  expect(text.match(/Sand Pleated Trousers/g)).toHaveLength(1)
  expect(text).not.toMatch(/CNY|9452|owned-|94\.52/)
  await tap(page, 'Close')
  await tap(page, 'Manage closet')
  const zip = page.waitForEvent('download')
  await tap(page, 'Download backup')
  const file = testInfo.outputPath('trip.zip')
  await (await zip).saveAs(file)
  const result = await readBackup(new Blob([await readFile(file)]))
  expect(result.wardrobe.trips?.[0].packed).toHaveLength(2)
  expect(result.wardrobe.trips?.[0].essentials[0].quantity).toBe(2)
})

test('jump to the first missing day, update the list from Calendar and remove obsolete checks', async ({
  page,
}) => {
  await open(page, { ...base, trips: [trip] })
  await pack(page, /Crisp White/).check()
  await tap(page, 'Plan 21 Dec')
  await expect(page.getByLabel('Choose date')).toHaveValue('2026-12-21')
  await page.locator('.day-buttons .solid').first().click()
  await expect(page.locator('.day-status')).toContainText('Planned')
  await tap(page, 'Packing lists')
  await expect(sheet(page)).toContainText('3 of 3 days')
  await expect(pack(page, /Crisp White/)).toBeChecked()
  await tap(page, 'Close')
  await page.getByLabel('Choose date').fill(end)
  await tap(page, 'Remove from calendar')
  await tap(page, 'Packing lists')
  await expect(pack(page, /Crisp White/)).toHaveCount(0)
  await expect(progress(page)).toContainText('0 of 4 packed')
})

test('a dirty garment needs explicit cleaning and can be checked afterwards', async ({ page }) => {
  const state = organize({ ...base, trips: [trip] }, [first.closet[2]], { kind: 'wash' })
  await open(page, state)
  await expect(pack(page, /Olive Twill/)).toBeDisabled()
  await sheet(page).getByRole('button', { name: 'Check laundry', exact: true }).click()
  await tap(page, 'Mark 1 clean')
  await expect(pack(page, /Olive Twill/)).toBeEnabled()
  await pack(page, /Olive Twill/).check()
  await expect(progress(page)).toContainText('1 of 5 packed')
})

test('copy a trip on new dates, edit an essential, and undo deleting a list', async ({ page }) => {
  const original = {
    ...trip,
    packed: [first.closet[2].id],
    essentials: [{ id: 'abc', name: 'Adaptors', packed: true, quantity: 2 }],
  }
  await open(page, { ...base, trips: [original] })
  await tap(page, 'Pack again')
  const dialog = sheet(page)
  await dialog.getByLabel('Trip name').fill('Sapporo')
  await dialog.getByLabel('Start date').fill('2027-02-01')
  await dialog.getByLabel('End date').fill('2027-02-04')
  await tap(page, 'Create list')
  await expect(progress(page)).toContainText('0 of 6 packed')
  await expect(pack(page, /Adaptors/)).not.toBeChecked()
  await tap(page, 'Edit Adaptors')
  await dialog.getByLabel('Item name').fill('Adapter')
  await dialog.getByLabel('Quantity').fill('0')
  await expect(button(page, 'Save changes')).toBeDisabled()
  await dialog.getByLabel('Quantity').fill('1')
  await tap(page, 'Save changes')
  await expect(pack(page, /Adapter/)).toHaveCount(1)
  await tap(page, 'All lists')
  await expect(dialog).toContainText('Sapporo')
  await expect(dialog).toContainText('Osaka')
  await dialog.getByRole('button', { name: /Sapporo/ }).click()
  await tap(page, 'Edit trip')
  await dialog.getByLabel('Trip name').fill('Hokkaido')
  await tap(page, 'Save changes')
  await expect(dialog).toContainText('Hokkaido')
  await tap(page, 'Delete list')
  await tap(page, 'Confirm deletion')
  await expect(dialog).toHaveCount(0)
  await tap(page, 'Undo')
  await tap(page, 'Packing lists')
  await expect(dialog).toContainText('Hokkaido')
  await tap(page, 'Close')
  await expect(page.locator('.day-card')).toContainText('Train')
})

test('an open trip edit notices a new check in another tab', async ({ page, context }) => {
  await open(page, { ...base, trips: [trip] })
  await tap(page, 'Edit trip')
  await sheet(page).getByLabel('Trip name').fill('Draft')
  const other = await context.newPage()
  await other.clock.setFixedTime(time)
  await other.goto('/#calendar')
  await tap(other, 'Packing lists')
  await pack(other, /Olive Twill/).check()
  await expect(sheet(page).getByRole('alert')).toBeVisible()
  await expect(button(page, 'Save changes')).toBeDisabled()
  await tap(page, 'See latest')
  await expect(sheet(page)).toContainText('Osaka')
  await expect(pack(page, /Olive Twill/)).toBeChecked()
  await other.close()
})

test('a list can be the only private data, and a dirty new form can be resumed or discarded', async ({
  page,
}) => {
  await open(page, initial)
  await sheet(page).getByLabel('Trip name').fill('Osaka')
  await page.keyboard.press('Escape')
  await expect(sheet(page)).toContainText('Discard')
  await tap(page, 'Keep editing')
  await expect(sheet(page).getByLabel('Trip name')).toHaveValue('Osaka')
  await tap(page, 'Create list')
  await expect(progress(page)).toContainText('0 of 0 packed')
  await tap(page, 'Close')
  await page.reload()
  await tap(page, 'Packing lists')
  await expect(sheet(page)).toContainText('Osaka')
  await tap(page, 'Close')
  await tap(page, 'Manage closet')
  await expect(sheet(page)).toContainText('1 packing list')
})

test('keyboard packing continues down the list and returns to the edited essential', async ({
  page,
}) => {
  const essentials = [
    { id: 'a', name: 'Passport', packed: true, quantity: 1 },
    { id: 'b', name: 'Soap', packed: false, quantity: 2 },
  ]
  await open(page, { ...initial, trips: [{ ...trip, essentials }] })
  await tap(page, 'Edit Passport')
  await sheet(page).getByLabel('Quantity').fill('3')
  await expect(sheet(page)).toContainText('marks the item as unpacked')
  await tap(page, 'Save changes')
  const passport = pack(page, /Passport/)
  await expect(passport).toBeFocused()
  await expect(passport).not.toBeChecked()
  await tap(page, 'Only unpacked')
  await passport.press('Space')
  await expect(passport).toHaveCount(0)
  const soap = pack(page, /Soap/)
  await expect(soap).toBeFocused()
  await soap.press('Space')
  await expect(button(page, 'Only unpacked')).toBeFocused()
  await expect(sheet(page)).toContainText('All packed')
  await tap(page, 'Only unpacked')
  await tap(page, 'Edit Soap')
  await tap(page, 'Remove item')
  await tap(page, 'Confirm removal')
  await expect(pack(page, /Soap/)).toHaveCount(0)
  await expect(button(page, 'Add essential')).toBeFocused()
  await expect(progress(page)).toContainText('1 of 1 packed')
})

test('merge lists as the only new data and ask again before replacing a trip-only wardrobe', async ({
  page,
}) => {
  const local = { ...trip, id: 'local', name: 'Bath' }
  const arriving = {
    ...trip,
    essentials: [{ id: 'extra', name: 'Sleeping bag', packed: true, quantity: 1 }],
  }
  await open(page, { ...initial, trips: [local] })
  await tap(page, 'Close')
  const file = await createBackup({ ...initial, trips: [arriving] }, async () => undefined)
  async function review() {
    await tap(page, 'Manage closet')
    await page.getByLabel('Restore backup').setInputFiles({
      name: 'osaka.zip',
      mimeType: file.type,
      buffer: Buffer.from(await file.arrayBuffer()),
    })
    await expect(sheet(page)).toHaveAccessibleName('Restore backup?')
  }
  await review()
  await expect(sheet(page)).toContainText('1 packing list')
  await tap(page, 'Replace wardrobe')
  await tap(page, 'Back to review')
  await tap(page, 'Add new items')
  await expect(sheet(page)).toHaveCount(0)
  await page.reload()
  await tap(page, 'Packing lists')
  await expect(sheet(page)).toContainText('Bath')
  await sheet(page).getByRole('button', { name: /Osaka/ }).click()
  await expect(pack(page, /Sleeping bag/)).toBeChecked()
  await tap(page, 'Close')
  await review()
  await expect(sheet(page)).toContainText('Skipped 1 duplicate or conflicting list')
  await expect(button(page, 'Add new items')).toHaveCount(0)
  await tap(page, 'Replace wardrobe')
  await expect(sheet(page)).toContainText('2 packing lists')
  await tap(page, 'Confirm replacement')
  await expect(sheet(page)).toHaveCount(0)
  await page.reload()
  await tap(page, 'Packing lists')
  await expect(pack(page, /Sleeping bag/)).toBeChecked()
  await tap(page, 'All lists')
  await expect(sheet(page)).not.toContainText('Bath')
})

test('localized packing controls support narrow screens and keyboard input', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await seed(page, { ...base, trips: [{ ...trip, name: '冬天去北海道的旅行清单'.repeat(5) }] })
  await page.evaluate(() => localStorage.setItem('atelier:language', 'zh-CN'))
  await page.goto('/#calendar')
  await tap(page, '行李清单')
  const dialog = sheet(page)
  await pack(page, /Sand Pleated/).press('Space')
  await expect(pack(page, /Sand Pleated/)).toBeChecked()
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [590, 360],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
    expect(await page.locator('main').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  }
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})
