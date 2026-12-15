import { expect, test } from '@playwright/test'
import { seed } from './fixtures'

test('a full device leaves the form and its photo intact so a save can be retried', async ({
  page,
  context,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  // Apply the quota before the first write. A previous write can leave a
  // storage allowance available for another small transaction in Chromium.
  const client = await context.newCDPSession(page)
  const origin = new URL(page.url()).origin
  await client.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: 1 })
  await page.getByRole('button', { name: 'Add piece' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Garment photo').setInputFiles('public/garments/c4.jpg')
  await page.getByRole('button', { name: 'Use photo', exact: true }).click()
  await dialog.getByLabel('Piece name').fill('Blue jumper')
  const save = dialog.getByRole('button', { name: 'Save piece' })
  await save.click()
  await expect(dialog.getByRole('alert')).toContainText('storage is full')
  await expect(dialog.getByLabel('Piece name')).toHaveValue('Blue jumper')
  await expect(dialog.getByAltText('Garment preview')).toBeVisible()
  await expect(save).toBeEnabled()
  await expect(page.locator('[aria-label=Main]')).toContainText('Closet (0)')
  await client.send('Storage.overrideQuotaForOrigin', { origin })
  await save.click()
  await expect(dialog).toHaveCount(0)
  await page.reload()
  await expect(
    page.getByRole('button', { name: 'View Blue jumper' }).locator('img'),
  ).toHaveAttribute('src', /^blob:/)
  await expect(page.getByRole('button', { name: 'Closet (1)' })).toBeVisible()
  expect(errors).toEqual([])
})

test('an unsaved swipe rolls back and does not poison the next selection', async ({ page }) => {
  await seed(page)
  // Chromium can keep a small allowance after seeding a test wardrobe. Reject
  // exactly one state write here. The first test uses actual browser quota.
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (value: unknown, key?: IDBValidKey) {
      if (this.name === 'state' && key === 'current') {
        IDBObjectStore.prototype.put = put
        throw new DOMException('Test quota', 'QuotaExceededError')
      }
      return put.call(this, value, key)
    }
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Next top' }).click()
  await expect(page.getByRole('alert')).toContainText('storage is full')
  await expect(page.getByRole('button', { name: 'View Olive Twill Overshirt' })).toBeVisible()
  await page.getByRole('button', { name: 'Dismiss' }).click()
  await page.getByRole('button', { name: 'Next top' }).click()
  await page.getByRole('button', { name: 'Lock top' }).click()
  await expect(page.getByRole('status')).toContainText('Top locked')
  await page.reload()
  await expect(page.getByRole('button', { name: 'View Crisp White Oxford' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Unlock top' })).toBeVisible()
})
