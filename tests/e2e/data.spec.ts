import { expect, type Page } from '@playwright/test'
import { test } from './fixtures'

async function manage(page: Page) {
  await page.getByRole('button', { name: 'Manage closet', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
}

test('the settings panel never installs a sample collection', async ({ page }) => {
  await page.goto('/#closet')
  await manage(page)
  await expect(page.getByRole('dialog')).not.toContainText(/starter|sample/i)
  await expect(page.getByRole('dialog')).toContainText('10 pieces')
  await expect(
    page.getByRole('dialog').getByRole('button', { name: 'Download backup' }),
  ).toBeEnabled()
})

test('downloaded backup restores a personal photo and settings into a fresh browser after review', async ({
  page,
  browser,
}, testInfo) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Add piece' }).click()
  await page.locator('input[type=file]').first().setInputFiles('public/garments/h2.jpg')
  await page.getByRole('button', { name: 'Use photo', exact: true }).click()
  await page.getByLabel('Piece name').fill('My beanie')
  await page.getByRole('combobox', { name: 'Category' }).selectOption('hat')
  await page.getByRole('button', { name: 'Save piece' }).click()
  await expect(page.getByRole('button', { name: 'View My beanie' })).toBeVisible()
  await page.getByRole('button', { name: 'Lock hat' }).click()
  await page.getByRole('button', { name: 'Save look' }).click()
  await expect(page.getByRole('button', { name: 'Unsave look' })).toBeVisible()
  await page.getByRole('button', { name: 'Closet (11)' }).click()
  await manage(page)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download backup' }).click()
  const path = testInfo.outputPath('wardrobe.zip')
  await (await download).saveAs(path)

  const fresh = await browser.newPage()
  await fresh.goto(page.url())
  await fresh.getByRole('button', { name: 'Closet (0)' }).click()
  await manage(fresh)
  await fresh.getByLabel('Restore backup').setInputFiles(path)
  const modal = fresh.getByRole('dialog')
  await expect(modal).toContainText('11 pieces')
  await expect(modal).toContainText('1 saved look')
  await expect(fresh.getByRole('button', { name: 'Closet (0)' })).toBeAttached()
  await modal.getByRole('button', { name: 'Replace wardrobe' }).click()
  await expect(modal).toHaveCount(0)
  await fresh.reload()
  await expect(fresh.getByRole('heading', { name: 'My Closet' })).toBeVisible()
  await fresh.getByRole('button', { name: 'Lookbook', exact: true }).click()
  await expect(fresh.getByRole('button', { name: 'Unlock hat' })).toBeVisible()
  await expect(
    fresh.getByRole('button', { name: 'View My beanie' }).locator('img'),
  ).toHaveAttribute('src', /^blob:/)
  await expect(fresh.getByRole('button', { name: 'Saved (1)' })).toBeVisible()
  await fresh.close()
})

test('an unreadable backup leaves the current closet alone', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Closet (10)' }).click()
  await manage(page)
  await page.getByLabel('Restore backup').setInputFiles({
    name: 'not-a-backup.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from('bad file'),
  })
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Closet (10)' })).toBeVisible()
})

test('a deleted personal garment can be recovered from its saved outfit without adding other pieces', async ({
  page,
}) => {
  await page.goto('/')
  const button = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: typeof name === 'string' })
  await button('Save look').click()
  await expect(button('Unsave look')).toBeVisible()
  await button('View Olive Twill Overshirt').click()
  await button('Edit piece').click()
  await page.getByLabel('Piece name').fill('Forest linen')
  await page.getByLabel('Garment photo').setInputFiles('public/garments/c2.jpg')
  await page.getByRole('button', { name: 'Use photo', exact: true }).click()
  await button('Save changes').click()
  await button('View Forest linen').click()
  await button('Remove piece').click()
  await button('Remove from Closet').click()
  await expect(button('Closet (9)')).toBeVisible()
  await button('Saved (1)').click()
  await button('Restore & wear').click()
  await expect(button('View Forest linen').locator('img')).toHaveAttribute('src', /^blob:/)
  await page.reload()
  await expect(button('View Forest linen').locator('img')).toHaveAttribute('src', /^blob:/)
  await button('Closet (10)').click()
  await expect(button(/Top · Casual Olive Twill Overshirt/i)).toHaveCount(0)
  await expect(button(/Top · Casual Forest linen/i)).toBeVisible()
})

test('damaged local data is preserved until a verified backup is accepted', async ({
  page,
}, testInfo) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Save look' }).click()
  await expect(page.getByRole('button', { name: 'Saved (1)' })).toBeVisible()
  await page.getByRole('button', { name: /^Closet/ }).click()
  await manage(page)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download backup' }).click()
  const file = testInfo.outputPath('healthy.zip')
  await (await download).saveAs(file)
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('atelier')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const db = open.result
          const tx = db.transaction('state', 'readwrite')
          tx.objectStore('state').put({ revision: 7, wardrobe: null }, 'current')
          tx.oncomplete = () => {
            db.close()
            resolve()
          }
          tx.onabort = () => reject(tx.error)
        }
      }),
  )
  await page.reload()
  const warning = page.getByRole('alert')
  await expect(warning).toContainText('original data')
  await page.getByRole('button', { name: /^Closet/ }).click()
  await manage(page)
  await expect(page.getByLabel('Compare backup')).toHaveCount(0)
  await page.getByLabel('Restore backup').setInputFiles(file)
  await expect(page.getByRole('dialog')).toContainText('unreadable wardrobe')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await page.reload()
  await expect(warning).toContainText('original data')
  await page.getByRole('button', { name: /^Closet/ }).click()
  await manage(page)
  await page.getByLabel('Restore backup').setInputFiles(file)
  await page.getByRole('button', { name: 'Replace wardrobe' }).click()
  await page.getByRole('button', { name: 'Confirm replacement' }).click()
  await expect(page.getByRole('button', { name: 'Saved (1)' })).toBeVisible()
  await expect(warning).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'My Closet' })).toBeVisible()
  await page.getByRole('button', { name: 'Lookbook', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Unsave look' })).toBeVisible()
})
