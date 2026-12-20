import { expect, type Page, test } from '@playwright/test'
import { owned } from '../wardrobes'
import { seed } from './fixtures'

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })
const tap = (page: Page, name: string | RegExp) => button(page, name).click()
async function start(page: Page) {
  await page.clock.setFixedTime(new Date(2026, 11, 15, 13, 20))
  await seed(page, { ...owned, locks: ['bottom'] })
  await page.goto('/')
  await tap(page, 'Calendar')
}

test('confirm this morning’s look, plan tomorrow and undo without changing bookmarks or locks', async ({
  page,
  context,
}) => {
  await start(page)
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await context.setOffline(true)
  await tap(page, 'Wore today')
  await expect(page.locator('main')).toContainText('Worn')
  await expect(button(page, 'Saved (0)')).toBeVisible()
  await page.getByLabel('Choose date').fill('2026-12-16')
  await expect(button(page, 'Wore today')).toHaveCount(0)
  await tap(page, 'Plan for Wednesday')
  await expect(button(page, 'Mark worn')).toHaveCount(0)
  await expect(button(page, 'Remove from calendar')).toBeVisible()
  await page.reload()
  await expect(button(page, /Tuesday,? 15 December 2026.*worn/i)).toBeVisible()
  await expect(button(page, /Wednesday,? 16 December 2026.*planned/i)).toBeVisible()
  await tap(page, /Wednesday,? 16 December 2026/i)
  await tap(page, 'Remove from calendar')
  await expect(button(page, 'Plan for Wednesday')).toBeVisible()
  await tap(page, 'Undo')
  await expect(button(page, 'Remove from calendar')).toBeVisible()
  await tap(page, 'Lookbook')
  await expect(button(page, 'Unlock bottom')).toBeVisible()
  await expect(button(page, 'View Olive Twill Overshirt')).toBeVisible()
})

test('planning a saved outfit never records a wear, overwrites silently or revives archived pieces', async ({
  page,
}) => {
  await start(page)
  await tap(page, 'Lookbook')
  await tap(page, 'Save look')
  await button(page, 'Unsave look').waitFor()
  await tap(page, 'Next top')
  await tap(page, 'Calendar')
  await tap(page, 'Plan for today')
  await expect(button(page, 'Mark worn')).toBeVisible()
  await tap(page, 'Saved (1)')
  await tap(page, 'Schedule Olive Twill Overshirt')
  await expect(page.locator('main')).toContainText('Crisp White Oxford')
  await tap(page, 'Cancel change')
  await expect(page.locator('main')).toContainText('Crisp White Oxford')
  await tap(page, 'Change outfit')
  await tap(page, 'Choose Olive Twill Overshirt')
  await tap(page, 'Replace plan')
  await expect(page.locator('main')).toContainText('Olive Twill Overshirt')
  await tap(page, 'Mark worn')
  await expect(button(page, 'Mark worn')).toHaveCount(0)
  await tap(page, 'Lookbook')
  await expect(button(page, 'View Crisp White Oxford')).toBeVisible()
  await expect(button(page, 'Unlock bottom')).toBeVisible()
  await tap(page, 'Calendar')
  await tap(page, 'Open in Lookbook')
  await expect(button(page, 'View Olive Twill Overshirt')).toBeVisible()
  await expect(button(page, 'Lock bottom')).toBeVisible()
})

test('calendar works with a lone dress and retains a day after removing the garment', async ({
  page,
}) => {
  await page.goto('/')
  await tap(page, 'Calendar')
  await tap(page, 'Open lookbook')
  await tap(page, 'Add without a photo')
  await page.getByLabel('Category').selectOption('dress')
  await tap(page, 'Navy')
  await tap(page, 'Save piece')
  await tap(page, 'Calendar')
  await tap(page, 'Wore today')
  await expect(button(page, 'Remove from calendar')).toBeVisible()
  await tap(page, 'Lookbook')
  await tap(page, 'View Navy dress')
  await tap(page, 'Remove piece')
  await expect(page.getByRole('dialog')).toContainText('calendar')
  await tap(page, 'Remove from Closet')
  await tap(page, 'Calendar')
  await expect(button(page, 'Closet (0)')).toBeVisible()
  await expect(page.locator('main')).toContainText('Navy dress')
  await tap(page, 'Restore & open')
  await expect(button(page, 'Closet (1)')).toBeVisible()
  await expect(button(page, 'View Navy dress')).toBeVisible()
})

test('week navigation and date selection use the wearer’s local day near midnight', async ({
  browser,
}) => {
  const context = await browser.newContext({
    timezoneId: 'Asia/Singapore',
    viewport: { width: 320, height: 568 },
  })
  const page = await context.newPage()
  await page.clock.setFixedTime(new Date('2026-12-31T16:15:00Z'))
  await seed(page)
  await page.goto('/#calendar')
  const date = page.getByLabel('Choose date')
  await expect(date).toHaveValue('2027-01-01')
  await tap(page, 'Previous week')
  await expect(date).toHaveValue('2026-12-25')
  await tap(page, 'Next week')
  await tap(page, 'Next week')
  await expect(date).toHaveValue('2027-01-08')
  await tap(page, 'Today')
  await expect(date).toHaveValue('2027-01-01')
  await expect(page.locator('main')).toContainText('January 2027')
  const overflow = await page.locator('main').evaluate((el) => el.scrollWidth - el.clientWidth)
  expect(overflow).toBeLessThanOrEqual(1)
  await context.close()
})

test('today’s primary actions fit a small phone and an undo notice never blocks the next change', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await start(page)
  const confirmation = button(page, 'Wore today')
  await expect(confirmation).toBeInViewport({ ratio: 0.99, timeout: 1200 })
  await confirmation.click()
  await button(page, 'Undo').waitFor()
  await tap(page, 'Change outfit')
  await tap(page, 'Current look')
  const action = button(page, 'Replace worn look')
  await action.scrollIntoViewIfNeeded()
  const visible = await action.evaluate((el) => {
    const box = el.getBoundingClientRect()
    return el.contains(
      document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2),
    )
  })
  expect(visible).toBe(true)
})

test('calendar-only photos survive undo, offline reload and a full backup restore', async ({
  page,
  browser,
  context,
}) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await context.setOffline(true)
  await page.getByLabel('Garment photo').setInputFiles('public/garments/c1.jpg')
  await tap(page, 'Quick save as Dress')
  await tap(page, 'Calendar')
  await tap(page, 'Wore today')
  await button(page, 'Remove from calendar').waitFor()
  await tap(page, 'Lookbook')
  await tap(page, /^View .* dress$/i)
  await tap(page, 'Remove piece')
  await tap(page, 'Remove from Closet')
  await tap(page, 'Calendar')
  const src = async (p: Page) =>
    p.locator('.day-card img').evaluate(async (el) => {
      const image = el as HTMLImageElement
      await image.decode()
      const blob = await (await fetch(image.src)).blob()
      return Array.from(
        new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())),
      )
    })
  const original = await src(page)
  await tap(page, 'Remove from calendar')
  await expect(button(page, 'Open lookbook')).toBeVisible()
  await tap(page, 'Undo')
  await button(page, 'Remove from calendar').waitFor()
  await page.reload()
  expect(await src(page)).toEqual(original)
  await tap(page, 'Closet (0)')
  await tap(page, 'Manage closet')
  await expect(page.getByRole('dialog')).toContainText('1 calendar day')
  const download = page.waitForEvent('download')
  await tap(page, 'Download backup')
  const file = await (await download).path()
  const fresh = await browser.newContext()
  const other = await fresh.newPage()
  await other.goto('/#closet')
  await other.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await fresh.setOffline(true)
  await tap(other, 'Manage closet')
  await other.getByLabel('Restore backup').setInputFiles(file)
  await expect(other.getByRole('dialog')).toContainText('1 calendar day')
  await tap(other, 'Replace wardrobe')
  await tap(other, 'Calendar')
  expect(await src(other)).toEqual(original)
  await expect(button(other, 'Closet (0)')).toBeVisible()
  await fresh.close()
})

test('other dates bring the selected day and keyboard focus back into view', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await start(page)
  await tap(page, 'Wore today')
  await page.getByLabel('Choose date').fill('2027-02-01')
  await tap(page, 'Plan for Monday')
  await button(page, 'Remove from calendar').waitFor()
  const other = page.locator('.other-days').getByRole('button', { name: /15 Dec.*worn/i })
  await other.press('Enter')
  const current = button(page, /Tuesday, 15 December 2026, worn/i)
  await expect(current).toBeFocused()
  await expect(current).toBeInViewport({ ratio: 0.99 })
  await expect(page.locator('.day-status')).toContainText('Worn')
})
