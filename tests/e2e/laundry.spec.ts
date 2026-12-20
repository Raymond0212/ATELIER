import { readFile } from 'node:fs/promises'
import { expect, type Page } from '@playwright/test'
import { calendarDay } from '../../src/domain/calendar'
import { organize } from '../../src/domain/organize'
import { saveLook } from '../../src/domain/wardrobe'
import { readBackup } from '../../src/storage/backup'
import { owned } from '../wardrobes'
import { seed, test } from './fixtures'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const press = (page: Page, name: string) => button(page, name).click()
const top = owned.closet[2]
const trousers = owned.closet[6]
const bookmarked = saveLook(owned, 'Office')
const dated = {
  ...bookmarked,
  calendar: [{ date: calendarDay(), look: bookmarked.saved[0], status: 'worn' as const }],
}

test('send a locked item to laundry offline and return it from a saved look without losing history', async ({
  page,
  context,
}) => {
  await seed(page, { ...dated, locks: ['top', 'bottom'] })
  await page.goto('/')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await press(page, 'View Olive Twill Overshirt')
  await press(page, 'Send to laundry')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('lock')
  await press(page, 'Wash 1 piece')
  await expect(button(page, 'View Olive Twill Overshirt')).toHaveCount(0)
  await expect(button(page, 'Unlock bottom')).toBeVisible()
  await expect(button(page, 'Lock top')).toBeVisible()
  await press(page, 'Undo')
  await expect(button(page, 'Unlock top')).toBeVisible()
  await press(page, 'View Olive Twill Overshirt')
  await press(page, 'Send to laundry')
  await press(page, 'Wash 1 piece')
  await expect(button(page, 'Closet (9)')).toBeVisible()
  await page.reload()
  await press(page, 'Best Fit')
  await expect(button(page, 'View Olive Twill Overshirt')).toHaveCount(0)
  await press(page, 'Closet (9)')
  await press(page, 'Insights')
  await expect(dialog).toContainText('4 of 10')
  await press(page, 'Most worn (4)')
  await expect(dialog.locator('.insight-piece').filter({ hasText: top.name })).toContainText(
    'In laundry',
  )
  await press(page, 'Close')
  await press(page, 'Saved (1)')
  await expect(page.locator('.look-footer')).toContainText(top.name)
  await expect(button(page, 'Wear look')).toHaveCount(0)
  await press(page, 'Check laundry')
  await press(page, 'Mark 1 clean')
  await press(page, 'Wear look')
  await press(page, 'View Olive Twill Overshirt')
  await expect(dialog).toContainText('1 wear')
})

test('send only the pieces worn out of a calendar outfit and clean a subset', async ({ page }) => {
  await seed(page, dated)
  await page.goto('/#calendar')
  await press(page, 'Send to laundry')
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('checkbox')).toHaveCount(4)
  await dialog.getByRole('checkbox', { name: /Charcoal Wool Cap/ }).uncheck()
  await dialog.getByRole('checkbox', { name: /Sneakers/ }).uncheck()
  await press(page, 'Wash 2 pieces')
  await expect(page.locator('.day-status')).toContainText('Worn')
  await expect(page.locator('.day-card')).toContainText('In laundry')
  await press(page, 'Check laundry')
  await dialog.getByRole('checkbox', { name: /Olive Twill/ }).check()
  await press(page, 'Mark 1 clean')
  await expect(page.locator('.day-card')).toContainText('In laundry')
  await press(page, 'Closet (9)')
  await press(page, 'Laundry (1)')
  await expect(dialog).toContainText(trousers.name)
  await press(page, 'Mark 1 clean')
  await expect(button(page, 'Closet (10)')).toBeVisible()
  await expect(button(page, 'Laundry (1)')).toHaveCount(0)
  await press(page, 'Undo')
  await expect(button(page, 'Laundry (1)')).toBeVisible()
})

test('all pieces can go to laundry and come back, including a full backup and a narrow screen', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/#closet')
  await press(page, 'Select pieces')
  await press(page, 'Select all shown')
  const horizontal = () => page.locator('main').evaluate((el) => el.scrollWidth - el.clientWidth)
  expect(await horizontal()).toBe(0)
  await press(page, 'Wash selected pieces')
  await press(page, 'Wash 10 pieces')
  await expect(button(page, 'Closet (0)')).toBeVisible()
  await press(page, 'Lookbook')
  await page.reload()
  await press(page, 'View laundry')
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('checkbox')).toHaveCount(10)
  await press(page, 'Close')
  await press(page, 'Manage closet')
  const download = page.waitForEvent('download')
  await press(page, 'Download backup')
  const file = testInfo.outputPath('laundry.zip')
  await (await download).saveAs(file)
  const backup = await readBackup(new Blob([await readFile(file)]))
  expect(backup.wardrobe.laundry).toHaveLength(10)
  await page.getByLabel('Restore backup').setInputFiles(file)
  await expect(dialog).toContainText('10 in laundry')
  await expect(dialog).toContainText('Nothing new to add')
  await press(page, 'Replace wardrobe')
  await expect(dialog).toContainText('Confirm replacement')
  await press(page, 'Close')
  await expect(dialog).toHaveAccessibleName('Restore backup?')
  await press(page, 'Replace wardrobe')
  await press(page, 'Confirm replacement')
  await expect(dialog).toHaveCount(0)
  await page.reload()
  await press(page, 'View laundry')
  await press(page, 'Select all shown')
  await press(page, 'Mark 10 clean')
  await expect(button(page, 'Closet (10)')).toBeVisible()
  await expect(button(page, 'View Olive Twill Overshirt')).toBeVisible()
})

test('an old laundry review cannot clean a changed selection in another tab', async ({
  page,
  context,
}) => {
  await seed(page, organize(owned, [top], { kind: 'wash' }))
  await page.goto('/#closet')
  await press(page, 'Laundry (1)')
  const second = await context.newPage()
  await second.goto('/#closet')
  await press(second, 'Laundry (1)')
  await press(second, 'Mark 1 clean')
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
  await expect(button(page, 'Mark 1 clean')).toBeDisabled()
  await press(page, 'Close')
  await expect(button(page, 'Closet (10)')).toBeVisible()
  await second.close()
})

test('search laundry by translated category and keep hidden selections explicit', async ({
  page,
}) => {
  const mixed = organize(organize(owned, [owned.closet[0]], { kind: 'archive' }), [top, trousers], {
    kind: 'wash',
  })
  await seed(page, mixed)
  await page.evaluate(() => localStorage.setItem('atelier:language', 'zh-CN'))
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/#closet')
  const scopes = page.locator('.closet-actions')
  const rows = await scopes
    .locator('button')
    .evaluateAll((items) => new Set(items.map((item) => item.getBoundingClientRect().top)).size)
  expect(rows).toBe(1)
  await page.locator('.closet-actions .laundry-open').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('checkbox', { name: /Olive Twill/ }).check()
  await dialog.getByRole('searchbox').fill('下装')
  await expect(dialog.getByRole('checkbox')).toHaveCount(1)
  await expect(dialog).toContainText(trousers.name)
  await expect(dialog.locator('.laundry-count')).toContainText('1')
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  await dialog.locator('.button.solid').click()
  await expect(page.locator('.closet-item')).toHaveCount(8)
  await expect(page.locator('.closet-actions .laundry-open')).toContainText('1')
})
