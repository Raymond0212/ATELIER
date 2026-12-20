import { stat } from 'node:fs/promises'
import { expect, type Page, test } from '@playwright/test'
import type { Wardrobe } from '../../src/domain/types'
import { saveLook } from '../../src/domain/wardrobe'
import { owned } from '../wardrobes'
import { seed } from './fixtures'

const MiB = 1024 * 1024
const count = 17
const size = 8 * MiB

function wardrobeWithPhotos(): Wardrobe {
  const closet = Array.from({ length: count }, (_, i) => ({
    ...owned.closet[i % owned.closet.length],
    id: `piece-${i}`,
    name: `Piece ${i}`,
    photo: `image-${i}`,
    price: { currency: 'USD' as const, minor: 10 + i },
  }))
  const outfit = {
    ...owned.outfit,
    hat: closet[0].id,
    top: closet[2].id,
    bottom: closet[6].id,
    shoes: closet[8].id,
  }
  const saved = saveLook({ ...owned, closet, outfit }, 'Arrival')
  const trip = {
    id: 'a',
    name: 'Test',
    start: '2027-04-07',
    end: '2027-04-12',
    packed: [closet[2].id],
    manual: [closet[15].id],
    essentials: [],
  }
  return {
    ...saved,
    calendar: [{ date: trip.start, status: 'planned', look: saved.saved[0] }],
    trips: [trip],
  }
}

const tap = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()

async function addPhotos(page: Page) {
  await page.evaluate(
    async ({ size, count }) => {
      // The real fixture stays small. Pad after the JPEG end marker and give
      // each image a distinct final byte to catch swaps and truncation.
      const data = new Uint8Array(size)
      data.set(new Uint8Array(await (await fetch('/garments/c1.jpg')).arrayBuffer()))
      await new Promise<void>((resolve, reject) => {
        const conn = indexedDB.open('atelier')
        conn.onerror = () => reject(conn.error)
        conn.onsuccess = () => {
          const db = conn.result
          const tx = db.transaction('photos', 'readwrite')
          for (let i = 0; i < count; i++) {
            data[data.length - 1] = i
            tx.objectStore('photos').put({ bytes: data.buffer, type: 'image/jpeg' }, `image-${i}`)
          }
          tx.oncomplete = () => {
            db.close()
            resolve()
          }
          tx.onabort = () => reject(tx.error)
        }
      })
    },
    { size, count },
  )
}

async function offline(page: Page) {
  await page.goto('/#closet')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.context().setOffline(true)
  await tap(page, 'Manage closet')
}

async function compare(page: Page, paths: string[]) {
  await page.getByLabel('Compare backup').setInputFiles(paths)
  await expect(page.getByRole('dialog')).toContainText('This backup matches your wardrobe')
  await expect(page.getByRole('row', { name: /Photos/ }).getByRole('cell')).toHaveText([
    String(count),
    String(count),
    'Match',
  ])
  await tap(page, 'Back to settings')
  await tap(page, 'Close')
}

async function inspect(page: Page) {
  return page.evaluate(async (count) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('atelier')
      open.onsuccess = () => resolve(open.result)
      open.onerror = () => reject(open.error)
    })
    const read = <T>(store: string, key: string) =>
      new Promise<T>((resolve, reject) => {
        const req = db.transaction(store).objectStore(store).get(key)
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
    try {
      const state = await read<{ wardrobe: Wardrobe }>('state', 'current')
      const photos = []
      for (let i = 0; i < count; i++) {
        const photo = await read<{ bytes: ArrayBuffer; type: string }>('photos', `image-${i}`)
        const bytes = new Uint8Array(photo.bytes)
        photos.push([photo.type, bytes.length, bytes.at(-1)])
      }
      return { stored: state.wardrobe, photos }
    } finally {
      db.close()
    }
  }, count)
}

test('compare and restore a 136 MiB photo wardrobe offline in a fresh browser profile', async ({
  page,
  browser,
}) => {
  const wardrobe = wardrobeWithPhotos()
  await seed(page, wardrobe)
  await addPhotos(page)
  await offline(page)
  await tap(page, 'Download backup')
  const buttons = page.getByRole('button', { name: /^Download part / })
  await expect(buttons).toHaveCount(6)
  let total = 0
  const paths: string[] = []
  for (let i = (await buttons.count()) - 1; i >= 0; i--) {
    const next = page.waitForEvent('download')
    await buttons.nth(i).click()
    const path = await (await next).path()
    const { size } = await stat(path)
    expect(size).toBeLessThanOrEqual(32 * MiB)
    paths.push(path)
    total += size
  }
  expect(total).toBeGreaterThan(128 * MiB)
  await tap(page, 'Back to settings')
  await compare(page, paths)
  const fresh = await browser.newContext()
  try {
    const other = await fresh.newPage()
    await offline(other)
    await other.getByLabel('Restore backup').setInputFiles(paths)
    await tap(other, 'Replace wardrobe')
    await expect(other.getByRole('dialog')).toHaveCount(0)
    await other.reload()
    await expect(other.getByRole('button', { name: `Closet (${count})` })).toBeVisible()
    const result = await inspect(other)
    expect(result.stored).toEqual(wardrobe)
    expect(result.photos).toEqual(Array.from({ length: count }, (_, i) => ['image/jpeg', size, i]))
    await tap(other, 'Manage closet')
    await compare(other, [...paths].reverse())
  } finally {
    await fresh.close()
  }
})
