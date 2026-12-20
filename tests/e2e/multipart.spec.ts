import { readFile } from 'node:fs/promises'
import { expect, type Page, type TestInfo } from '@playwright/test'
import { initial } from '../../src/domain/collection'
import { createTrip } from '../../src/domain/packing'
import { saveLook } from '../../src/domain/wardrobe'
import { readBackup } from '../../src/storage/backup'
import { owned } from '../wardrobes'
import { seed, test } from './fixtures'

const first = saveLook(
  {
    ...owned,
    closet: owned.closet.map((p, i) => ({
      ...p,
      photo: `upload-${i}`,
      price: { currency: 'SGD' as const, minor: 2200 },
    })),
  },
  'Flight',
)
const date = '2027-01-02'
const source = {
  ...first,
  calendar: [{ date, look: first.saved[0], status: 'planned' as const }],
  trips: [
    { ...createTrip({ name: 'Sapporo', start: date, end: date }), packed: [first.closet[2].id] },
  ],
  profile: { swatch: '#bb7766', effect: 'bold' as const, warmth: 'warm' as const },
}
const tap = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()
const dialog = (page: Page) => page.getByRole('dialog')
async function load(page: Page) {
  await seed(page, source)
  await page.evaluate(async () => {
    const file = await (await fetch('/garments/c1.jpg')).arrayBuffer()
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('atelier')
      req.onerror = () => reject(req.error)
      req.onsuccess = () => {
        const db = req.result
        const tx = db.transaction('photos', 'readwrite')
        const photos = tx.objectStore('photos')
        for (let i = 0; i < 10; i++) photos.put({ bytes: file, type: 'image/jpeg' }, `upload-${i}`)
        tx.oncomplete = () => {
          db.close()
          resolve()
        }
        tx.onabort = () => reject(tx.error)
      }
    })
  })
  await page.goto('/#closet')
  await tap(page, 'Manage closet')
}
async function part(page: Page, testInfo: TestInfo, number: number) {
  const event = page.waitForEvent('download')
  await page.getByRole('button', { name: `Download part ${number} of 2` }).click()
  const file = await event
  expect(file.suggestedFilename()).toMatch(/-0[12]-of-02\.zip$/)
  const path = testInfo.outputPath(file.suggestedFilename())
  await file.saveAs(path)
  return path
}

test('split a private wardrobe offline, restore parts out of order and preserve dated outfits and photo links', async ({
  page,
  context,
  browser,
}, info) => {
  await load(page)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await tap(page, 'Download in parts')
  await expect(dialog(page)).toContainText('0 of 2 requested')
  const last = await part(page, info, 2)
  await expect(dialog(page)).toContainText('1 of 2 requested')
  await part(page, info, 2)
  await expect(dialog(page)).toContainText('1 of 2 requested')
  const first = await part(page, info, 1)
  await expect(dialog(page)).toContainText('2 of 2 requested')
  const restored = await readBackup([
    new Blob([await readFile(last)]),
    new Blob([await readFile(first)]),
  ])
  expect(restored.wardrobe).toEqual({ ...source, profile: undefined })
  const fresh = await browser.newContext()
  try {
    const target = await fresh.newPage()
    await target.goto('/#closet')
    await target.waitForFunction(() => !!navigator.serviceWorker.controller)
    await fresh.setOffline(true)
    await tap(target, 'Manage closet')
    const input = target.getByLabel('Restore backup')
    await input.setInputFiles([last])
    await expect(dialog(target).getByRole('alert')).toContainText('Some parts are missing')
    await expect(target.getByRole('button', { name: 'Closet (0)' })).toBeVisible()
    await input.setInputFiles([last, first])
    await expect(dialog(target)).toContainText('2 ZIPs checked together')
    await expect(dialog(target)).toContainText('1 packing list')
    await tap(target, 'Replace wardrobe')
    await expect(dialog(target)).toHaveCount(0)
    await target.reload()
    await expect(target.getByRole('button', { name: 'Closet (10)' })).toBeVisible()
    await expect(target.locator('.closet-item img').first()).toHaveAttribute('src', /^blob:/)
    await tap(target, 'Calendar')
    await tap(target, 'Packing lists')
    await expect(dialog(target)).toContainText('Sapporo')
    await expect(dialog(target).getByRole('checkbox', { name: /Olive Twill/ })).toBeChecked()
  } finally {
    await fresh.close()
  }
})

test('compare a complete set offline without losing personal colors or replacing local photo bytes', async ({
  page,
  context,
}, info) => {
  await load(page)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await tap(page, 'Download in parts')
  const first = await part(page, info, 1)
  const last = await part(page, info, 2)
  await tap(page, 'Back to settings')
  const view = dialog(page)
  const choose = page.getByLabel('Compare backup')
  await choose.setInputFiles([first])
  await expect(view.getByRole('alert')).toContainText('Some parts are missing')
  await choose.setInputFiles([last, first])
  await expect(view).toContainText('Everything except personal colors matches')
  const photos = view.getByRole('row', { name: /Photos/ })
  await expect(photos.getByRole('cell')).toHaveText(['10', '10', 'Match'])
  await tap(page, 'Back to settings')
  // Simulate a same-ID, same-size replacement. A matching count is insufficient.
  const marker = await page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open('atelier')
        open.onsuccess = () => {
          const db = open.result
          const tx = db.transaction('photos', 'readwrite')
          const images = tx.objectStore('photos')
          const read = images.get('upload-3')
          let marker = 0
          read.onsuccess = () => {
            const data = read.result
            const bytes = new Uint8Array(data.bytes)
            marker = bytes[bytes.length - 1] ^ 1
            bytes[bytes.length - 1] = marker
            images.put(data, 'upload-3')
          }
          tx.oncomplete = () => {
            db.close()
            resolve(marker)
          }
          tx.onabort = () => reject(tx.error)
        }
        open.onerror = () => reject(open.error)
      }),
  )
  await choose.setInputFiles([first, last])
  await expect(view).toContainText('This backup differs')
  await expect(photos.getByRole('cell')).toHaveText(['10', '10', 'Different'])
  await expect(view.getByRole('row', { name: /Closet/ })).toContainText('Match')
  await tap(page, 'Back to settings')
  await view.getByRole('checkbox', { name: /Include my skin/ }).check()
  const event = page.waitForEvent('download')
  await tap(page, 'Download backup')
  const path = info.outputPath('after-comparison.zip')
  await (await event).saveAs(path)
  const recovered = await readBackup(new Blob([await readFile(path)]))
  expect(recovered.wardrobe).toEqual(source)
  const bytes = await recovered.photos.get('upload-3')?.arrayBuffer()
  expect(bytes && new Uint8Array(bytes).at(-1)).toBe(marker)
})

test('another tab blocks unfinished parts and the new set never mixes old and new photos', async ({
  page,
  context,
}, info) => {
  await load(page)
  await tap(page, 'Download in parts')
  const old = await part(page, info, 1)
  const other = await context.newPage()
  await other.goto('/')
  await tap(other, 'Next top')
  await expect(dialog(page).getByRole('alert')).toContainText('wardrobe changed')
  await expect(page.getByRole('button', { name: 'Download part 2 of 2' })).toBeDisabled()
  await tap(page, 'Back to settings')
  await page.getByLabel(/Include my skin swatch/).check()
  await tap(page, 'Download in parts')
  const next = await part(page, info, 1)
  const last = await part(page, info, 2)
  await tap(page, 'Back to settings')
  await page.getByLabel('Restore backup').setInputFiles([old, last])
  await expect(dialog(page).getByRole('alert')).toContainText('do not form one set')
  await page.getByLabel('Restore backup').setInputFiles([next, last])
  await expect(dialog(page)).toContainText('Nothing new to add')
  expect(
    (await readBackup([new Blob([await readFile(next)]), new Blob([await readFile(last)])]))
      .wardrobe.profile,
  ).toEqual(source.profile)
  await other.close()
})

test('narrow Chinese controls report part count and keep single ZIP restores available', async ({
  page,
}) => {
  await load(page)
  await page.setViewportSize({ width: 320, height: 568 })
  await page.evaluate(() => localStorage.setItem('atelier:language', 'zh-CN'))
  await page.reload()
  await tap(page, '管理衣橱')
  await tap(page, '分卷下载')
  const sheet = dialog(page)
  await expect(sheet).toContainText('0 / 2')
  expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
  await seed(page, initial)
  await page.goto('/')
  await tap(page, '管理衣橱')
  await expect(page.getByRole('button', { name: '分卷下载' })).toHaveCount(0)
  await expect(page.getByLabel('恢复备份')).toHaveAttribute('multiple', '')
})
