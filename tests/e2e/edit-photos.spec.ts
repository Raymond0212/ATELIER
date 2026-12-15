import { expect, type Page, test } from '@playwright/test'
import type { Wardrobe } from '../../src/domain/types'
import { seed } from './fixtures'

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })
const tap = (page: Page, name: string | RegExp) => button(page, name).click()

async function stored(page: Page) {
  return page.evaluate(
    () =>
      new Promise<{ wardrobe: Wardrobe; keys: string[]; hashes: string[] }>((resolve, reject) => {
        const request = indexedDB.open('atelier', 1)
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
          const db = request.result
          const transaction = db.transaction(['state', 'photos'])
          const state = transaction.objectStore('state').get('current')
          const keys = transaction.objectStore('photos').getAllKeys()
          const images = transaction.objectStore('photos').getAll()
          transaction.oncomplete = async () => {
            db.close()
            const hashes = await Promise.all(
              images.result.map(async ({ bytes }) =>
                Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).join('.'),
              ),
            )
            resolve({ wardrobe: state.result.wardrobe, keys: keys.result as string[], hashes })
          }
          transaction.onabort = () => reject(transaction.error)
        }
      }),
  )
}
async function add(page: Page, two = false) {
  await page.goto('/')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page
    .getByLabel('Garment photo')
    .setInputFiles(
      two ? ['public/garments/c1.jpg', 'public/garments/p1.jpg'] : ['public/garments/c1.jpg'],
    )
  await tap(page, 'Quick save as Top')
  if (two) await tap(page, 'Quick save as Bottom')
  await expect(button(page, `Closet (${two ? 2 : 1})`)).toBeVisible()
}
async function group(page: Page) {
  await tap(page, 'Closet (2)')
  await tap(page, 'Select pieces')
  await tap(page, /^Select all/)
  await tap(page, 'Edit selected photos')
  await expect(page.getByRole('dialog')).toContainText('Photo 1 of 2')
}

test('edit an existing photo offline and undo restores the exact photo and all outfit links', async ({
  page,
  context,
}) => {
  await add(page, true)
  await tap(page, 'Lock top')
  await tap(page, 'Save look')
  await button(page, 'Unsave look').waitFor()
  await tap(page, 'Calendar')
  await tap(page, 'Wore today')
  await button(page, 'Remove from calendar').waitFor()
  await tap(page, 'Lookbook')
  await context.setOffline(true)
  const before = await stored(page)
  const top = before.wardrobe.closet.find((p) => p.category === 'top')
  if (!top) throw new Error('Missing top')
  await tap(page, `View ${top.name}`)
  await tap(page, 'Edit photo')
  await expect(button(page, 'Review change')).toBeDisabled()
  await tap(page, 'Rotate')
  await tap(page, 'Original')
  await expect(button(page, 'Review change')).toBeDisabled()
  await tap(page, 'Preview')
  await tap(page, 'Review change')
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Review edits')
  expect(await stored(page)).toEqual(before)
  await tap(page, 'Save changes')
  await button(page, 'Undo').waitFor()
  const after = await stored(page)
  const changed = after.wardrobe.closet.find((p) => p.id === top.id)
  if (!changed) throw new Error('Missing edited top')
  expect(changed.photo).not.toBe(top.photo)
  expect(changed).toEqual({ ...top, photo: changed.photo })
  expect(after.keys).not.toContain(top.photo)
  expect(after.keys).toHaveLength(2)
  expect(after.wardrobe.saved[0].pieces).toContainEqual(changed)
  expect(after.wardrobe.calendar?.[0].look.pieces).toContainEqual(changed)
  expect(after.wardrobe.locks).toEqual(['top'])
  await tap(page, 'Undo')
  await expect(page.getByRole('status')).toContainText('Changes undone')
  expect(await stored(page)).toEqual(before)
  await page.reload()
  await expect(button(page, 'Unlock top')).toBeVisible()
})

test('review multiple existing photos, exclude one and commit a color edit without recompressing', async ({
  page,
  context,
}) => {
  await add(page, true)
  const before = await stored(page)
  await context.setOffline(true)
  await group(page)
  await tap(page, 'Rotate')
  await tap(page, 'Keep edit & next')
  await expect(page.getByRole('dialog')).toContainText('Photo 2 of 2')
  await tap(page, /^Edit photo colors/)
  await tap(page, 'Choose manually')
  await tap(page, 'Burgundy')
  await tap(page, 'Use colors')
  await tap(page, 'Review change')
  const boxes = page.getByRole('dialog').getByRole('checkbox')
  await expect(boxes).toHaveCount(2)
  await boxes.first().uncheck()
  expect(await stored(page)).toEqual(before)
  await tap(page, 'Save changes')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const after = await stored(page)
  expect(after.hashes).toEqual(before.hashes)
  expect(after.keys).toEqual(before.keys)
  expect(
    after.wardrobe.closet.filter((p, i) => p.colors?.[0] !== before.wardrobe.closet[i].colors?.[0]),
  ).toHaveLength(1)
  await page.reload()
  await page.getByRole('searchbox').fill('burgundy')
  await expect(page.locator('.closet-item')).toHaveCount(1)
})

test('batch cutouts can be inspected and discarded without writing any closet photos', async ({
  page,
}) => {
  await add(page, true)
  const before = await stored(page)
  await group(page)
  await tap(page, 'Auto cutout')
  await tap(page, 'Preview all 2')
  await expect(button(page, 'Keep background')).toBeVisible({ timeout: 12000 })
  await tap(page, 'Keep edit & next')
  await expect(page.getByRole('dialog')).toContainText('Photo 2 of 2')
  await expect(button(page, 'Keep background')).toBeVisible({ timeout: 12000 })
  await tap(page, 'Review change')
  await expect(page.getByRole('dialog').getByRole('checkbox')).toHaveCount(2)
  await tap(page, 'Discard edits')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await stored(page)).toEqual(before)
})

test('an edit from a second window prevents replacing that photo from an older review', async ({
  page,
  context,
}) => {
  await add(page)
  const title = (await stored(page)).wardrobe.closet[0].name
  await tap(page, `View ${title}`)
  await tap(page, 'Edit photo')
  await tap(page, 'Rotate')
  await tap(page, 'Review change')
  const other = await context.newPage()
  await other.goto('/')
  await tap(other, `View ${title}`)
  await tap(other, 'Edit piece')
  await other.getByLabel('Piece name').fill('New name elsewhere')
  await tap(other, 'Save changes')
  await button(other, 'View New name elsewhere').waitFor()
  await page.bringToFront()
  await expect(page.getByRole('dialog')).toContainText('changed in another window')
  await expect(button(page, 'Save changes')).toBeDisabled()
  await tap(page, 'Discard edits')
  await button(page, 'View New name elsewhere').waitFor()
  await other.close()
})

test('removing an unreferenced piece and undoing recovers its photo bytes', async ({ page }) => {
  await add(page)
  const before = await stored(page)
  await tap(page, `View ${before.wardrobe.closet[0].name}`)
  await tap(page, 'Remove piece')
  await tap(page, 'Remove from Closet')
  await button(page, 'Photograph your first piece').waitFor()
  expect((await stored(page)).keys).toEqual([])
  await tap(page, 'Undo')
  await expect(page.getByRole('status')).toContainText('Changes undone')
  expect(await stored(page)).toEqual(before)
})

test('resuming after the discard prompt paints the edited pixels again', async ({ page }) => {
  await add(page)
  const { wardrobe } = await stored(page)
  await tap(page, `View ${wardrobe.closet[0].name}`)
  await tap(page, 'Edit photo')
  await tap(page, 'Rotate')
  const pixels = () =>
    page.getByLabel('Photo preview').evaluate((el: HTMLCanvasElement) => el.toDataURL())
  const before = await pixels()
  await tap(page, 'Close')
  await tap(page, 'Keep editing')
  expect((await pixels()) === before).toBe(true)
  await tap(page, 'Review change')
  await tap(page, 'Discard edits')
  expect((await stored(page)).wardrobe).toEqual(wardrobe)
})

test('a synchronous failure writing the last photo rolls back the entire batch and allows retry', async ({
  page,
}) => {
  await add(page, true)
  const before = await stored(page)
  await group(page)
  await tap(page, 'Rotate')
  await tap(page, 'Keep edit & next')
  await expect(page.getByRole('dialog')).toContainText('Photo 2 of 2')
  await tap(page, 'Rotate')
  await tap(page, 'Review change')
  await expect(page.getByRole('checkbox')).toHaveCount(2)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put
    let count = 0
    IDBObjectStore.prototype.put = function (value: unknown, key?: IDBValidKey) {
      if (this.name === 'photos' && ++count === 2) {
        IDBObjectStore.prototype.put = original
        throw new DOMException('Test write', 'QuotaExceededError')
      }
      return original.call(this, value, key)
    }
  })
  await tap(page, 'Save changes')
  await expect(page.getByRole('alert')).toBeVisible()
  expect(await stored(page)).toEqual(before)
  await expect(button(page, 'Save changes')).toBeEnabled()
  await tap(page, 'Save changes')
  await button(page, 'Undo').waitFor()
  expect((await stored(page)).keys.every((key) => !before.keys.includes(key))).toBe(true)
  await tap(page, 'Undo')
  await expect(page.getByRole('status')).toContainText('Changes undone')
  expect(await stored(page)).toEqual(before)
  expect(errors).toEqual([])
})

test('a legacy photo without swatches keeps its tone until the user accepts a suggestion', async ({
  page,
}) => {
  await seed(page)
  await page.goto('/')
  const choose = async () => {
    await tap(page, 'View Olive Twill Overshirt')
    await tap(page, 'Edit photo')
    await expect(page.getByRole('dialog')).toContainText('Suggested colors')
    await expect(button(page, 'Review change')).toBeDisabled()
  }
  const before = (await stored(page)).wardrobe.closet.find((p) => p.id === 'owned-c1')
  expect(before?.colors).toBeUndefined()
  await choose()
  await tap(page, 'Close')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await choose()
  await tap(page, /^Edit photo colors/)
  await tap(page, 'Use colors')
  await tap(page, 'Review change')
  await expect(page.getByRole('dialog')).toContainText('Colors only')
  await tap(page, 'Save changes')
  await button(page, 'Undo').waitFor()
  const after = (await stored(page)).wardrobe.closet.find((p) => p.id === 'owned-c1')
  expect(after?.photo).toBe(before?.photo)
  expect(after?.colors?.length).toBeGreaterThanOrEqual(1)
  await tap(page, 'Undo')
  await expect(page.getByRole('status')).toContainText('Changes undone')
  expect((await stored(page)).wardrobe.closet.find((p) => p.id === 'owned-c1')).toEqual(before)
})

test('Undo can be retried when the device temporarily rejects a restored photo', async ({
  page,
}) => {
  await add(page)
  const before = await stored(page)
  await tap(page, `View ${before.wardrobe.closet[0].name}`)
  await tap(page, 'Remove piece')
  await tap(page, 'Remove from Closet')
  await button(page, 'Undo').waitFor()
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (value: unknown, key?: IDBValidKey) {
      if (this.name === 'photos') {
        IDBObjectStore.prototype.put = original
        throw new DOMException('Test write', 'QuotaExceededError')
      }
      return original.call(this, value, key)
    }
  })
  await tap(page, 'Undo')
  await expect(page.getByRole('alert')).toContainText('Device storage is full')
  expect((await stored(page)).keys).toEqual([])
  await tap(page, 'Retry undo')
  await expect(page.getByRole('status')).toContainText('Changes undone')
  expect(await stored(page)).toEqual(before)
})
