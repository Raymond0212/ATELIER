import { readFile } from 'node:fs/promises'
import { expect, type Page } from '@playwright/test'
import { strToU8, zipSync } from 'fflate'
import { createTrip } from '../../src/domain/packing'
import type { Wardrobe } from '../../src/domain/types'
import { saveLook } from '../../src/domain/wardrobe'
import { createBackup } from '../../src/storage/backup'
import { owned } from '../wardrobes'
import { seed, test } from './fixtures'

const booked = saveLook(owned, 'First flight')
const day = '2026-12-01'
const rich: Wardrobe = {
  ...booked,
  calendar: [{ date: day, look: booked.saved[0], status: 'worn' }],
  trips: [createTrip({ name: 'Seoul', start: day, end: '2026-12-07' })],
  profile: { swatch: '#c49981', warmth: 'warm', effect: 'soft' },
}
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const tap = (page: Page, name: string) => button(page, name).click()
const dialog = (page: Page) => page.getByRole('dialog')
const file = (buffer: Buffer) => ({ name: 'wardrobe.zip', mimeType: 'application/zip', buffer })
const check = (page: Page, buffer: Buffer) =>
  page.getByLabel('Compare backup').setInputFiles(file(buffer))
const zip = async (
  state = owned,
  mode: 'with-profile' | 'wardrobe' | 'selection' = 'with-profile',
) => Buffer.from(await (await createBackup(state, async () => undefined, mode)).arrayBuffer())
function snapshot(page: Page) {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('atelier')
        req.onerror = () => reject(req.error)
        req.onsuccess = () => {
          const db = req.result
          const tx = db.transaction('state')
          const data = tx.objectStore('state').get('current')
          tx.oncomplete = () => {
            db.close()
            resolve(data.result)
          }
          tx.onabort = () => reject(tx.error)
        }
      }),
  )
}

test('compare a real offline download without importing it and distinguish omitted profile data', async ({
  page,
  context,
}, info) => {
  await seed(page, rich)
  await page.goto('/#closet')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await tap(page, 'Manage closet')
  const original = await snapshot(page)
  const view = dialog(page)
  for (const include of [false, true]) {
    if (include) await view.getByRole('checkbox', { name: /Include my skin/ }).check()
    const pending = page.waitForEvent('download')
    await tap(page, 'Download backup')
    const path = info.outputPath(`backup-${include}.zip`)
    await (await pending).saveAs(path)
    await check(page, await readFile(path))
    await expect(view).toHaveAccessibleName('Backup comparison')
    await expect(view).toContainText(
      include ? 'This backup matches your wardrobe' : 'Everything except personal colors matches',
    )
    await expect(view.getByRole('row', { name: /Personal colors/ })).toContainText(
      include ? 'Match' : 'Left out',
    )
    await expect(view.getByRole('row', { name: /Calendar days/ })).toContainText('Match')
    await expect(view.getByRole('row', { name: /Packing lists/ })).toContainText('Match')
    await expect(button(page, 'Replace wardrobe')).toHaveCount(0)
    await expect(button(page, 'Add new items')).toHaveCount(0)
    await expect(view).toContainText('Nothing was imported or changed')
    await tap(page, 'Back to settings')
    await expect(view).toHaveAccessibleName('Manage closet')
    expect(await snapshot(page)).toEqual(original)
  }
})

test('explain changes with equal counts and flag results made stale by another tab', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await tap(page, 'Manage closet')
  const edited = {
    ...owned,
    closet: owned.closet.map((p, i) => (i === 3 ? { ...p, name: 'New title' } : p)),
  }
  await check(page, await zip(edited))
  const view = dialog(page)
  await expect(view).toContainText('This backup differs from your wardrobe')
  const closet = view.getByRole('row', { name: /Closet/ })
  await expect(closet.getByRole('cell')).toHaveText(['10', '10', 'Different'])
  await expect(view.getByRole('row', { name: /Lookbook/ })).toContainText('Match')
  await tap(page, 'Back to settings')
  const original = await zip()
  await check(page, original)
  await expect(view).toContainText('This backup matches your wardrobe')
  const other = await context.newPage()
  await other.goto('/')
  await tap(other, 'Lock bottom')
  await expect(view.getByRole('alert')).toContainText('The wardrobe changed')
  await expect(view).not.toContainText('This backup matches')
  await tap(page, 'Back to settings')
  await check(page, original)
  await expect(view.getByRole('row', { name: /Lookbook/ })).toContainText('Different')
  await other.close()
})

test('reject unreadable files, undecodable photos and selections, then accept a full backup', async ({
  page,
}) => {
  await page.goto('/')
  await tap(page, 'Manage closet')
  const original = await snapshot(page)
  const error = dialog(page).getByRole('alert')
  await check(page, Buffer.from('corrupt'))
  await expect(error).toContainText('incomplete or unreadable')
  const localPhoto = {
    ...owned,
    closet: owned.closet.map((p, i) => (i === 1 ? { ...p, photo: 'mine' } : p)),
  }
  const damaged = await createBackup(
    localPhoto,
    async () => new Blob([new Uint8Array([255, 216, 255, 1])], { type: 'image/jpeg' }),
  )
  await check(page, Buffer.from(await damaged.arrayBuffer()))
  await expect(error).toContainText('could not be read')
  await check(page, await zip(owned, 'selection'))
  await expect(error).toContainText('full wardrobe backup')
  await check(page, await zip())
  await expect(dialog(page)).toContainText('This backup matches')
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveAccessibleName('Manage closet')
  await tap(page, 'Close')
  expect(await snapshot(page)).toEqual(original)
})

test('a version-one backup compares in Chinese on narrow screens without losing the local wardrobe', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.evaluate(() => localStorage.setItem('atelier:language', 'zh-CN'))
  await page.goto('/')
  await tap(page, '管理衣橱')
  const { outerwear: _layer, dress: _dress, bottom, ...outfit } = owned.outfit
  const old = {
    ...owned,
    outfit: { ...outfit, pants: bottom },
    closet: owned.closet.map((p) => (p.category === 'bottom' ? { ...p, category: 'pants' } : p)),
  }
  const data = zipSync(
    { 'wardrobe.json': strToU8(JSON.stringify({ app: 'ATELIER', version: 1, wardrobe: old })) },
    { level: 0 },
  )
  const view = dialog(page)
  await page.getByLabel('核对备份').setInputFiles(file(Buffer.from(data)))
  await expect(view).toContainText('备份与当前衣橱一致')
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [580, 370],
    [1200, 840],
  ]) {
    await page.setViewportSize({ width, height })
    expect(await view.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  }
  await page.goBack()
  await expect(view).toHaveAccessibleName('管理衣橱')
  await tap(page, '关闭')
  await expect(page.getByRole('button', { name: /Olive Twill Overshirt/ })).toBeVisible()
})
