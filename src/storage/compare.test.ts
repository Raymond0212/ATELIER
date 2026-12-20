import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { owned } from '../../tests/wardrobes'
import { organize } from '../domain/organize'
import { createTrip } from '../domain/packing'
import type { Wardrobe } from '../domain/types'
import { saveLook } from '../domain/wardrobe'
import { createBackup, prepareDownloads, readBackup } from './backup'
import { compareBackup } from './compare'

const booked = saveLook(
  {
    ...owned,
    closet: owned.closet.map((p, i) => ({
      ...p,
      photo: i === 2 || i === 4 ? `local-${i}` : p.photo,
      price: { currency: 'EUR' as const, minor: 3450 },
    })),
  },
  'Library',
)
const wardrobe: Wardrobe = {
  ...booked,
  calendar: [
    { date: '2026-12-19', status: 'worn', look: booked.saved[0] },
    { date: '2026-12-22', status: 'planned', look: booked.saved[0] },
  ],
  trips: [createTrip({ name: 'Osaka', start: '2026-12-22', end: '2026-12-25' })],
  profile: { swatch: '#bf9276', warmth: 'warm', effect: 'soft', intensity: 'clear' },
  locks: ['bottom', 'hat'],
}
const jpeg = readFileSync('public/garments/c1.jpg')
const photo = async (key: string) => new Blob([jpeg, key], { type: 'image/jpeg' })
const store = (local = wardrobe, revision = 12) => ({
  photo,
  read: async () => ({ wardrobe: local, revision }),
})
async function backup(scope: 'with-profile' | 'wardrobe' | 'selection' = 'with-profile') {
  return readBackup(await createBackup(wardrobe, photo, scope))
}
describe('Read-only comparison with a local wardrobe', () => {
  it('matches a round trip including current settings, saved looks, shared photos, laundry and trips', async () => {
    const washed = organize(wardrobe, [wardrobe.closet[5]], { kind: 'wash' })
    const state = organize(washed, [wardrobe.closet[1]], { kind: 'archive' })
    const storage = { ...store(state), photo: vi.fn(photo) }
    const file = await readBackup(await createBackup(state, photo, 'with-profile'))
    const result = await compareBackup(file, storage, 12)
    expect(result.status).toBe('same')
    expect(result.rows.every((row) => row.status === 'same')).toBe(true)
    expect(
      result.rows.filter((row) => row.key === 'laundry' || row.key === 'archived'),
    ).toHaveLength(2)
    expect(storage.photo).toHaveBeenCalledTimes(2)
    expect(result.rows.find((row) => row.key === 'photos')).toEqual({
      key: 'photos',
      local: 2,
      file: 2,
      status: 'same',
    })
  })
  it('treats omitted personal colors separately and never presents a selection as a full backup', async () => {
    const regular = await compareBackup(await backup('wardrobe'), store(), 12)
    expect(regular.status).toBe('omitted')
    expect(regular.rows.find((row) => row.key === 'profile')?.status).toBe('omitted')
    const file = await backup('selection')
    await expect(compareBackup(file, store(), 12)).rejects.toMatchObject({
      key: 'compare.selection',
    })
    const local = { ...wardrobe, profile: undefined }
    expect((await compareBackup(await backup('wardrobe'), store(local), 12)).status).toBe('same')
    expect((await compareBackup(await backup(), store(local), 12)).status).toBe('different')
  })
  it('finds edits when every count stays identical, including dates, costs, locks and packing checks', async () => {
    const file = await backup()
    const local: Wardrobe = {
      ...wardrobe,
      closet: wardrobe.closet.map((piece, i) =>
        i === 4 ? { ...piece, price: { currency: 'EUR', minor: 3400 } } : piece,
      ),
      calendar: wardrobe.calendar?.map((entry) => ({ ...entry, status: 'planned' })),
      saved: wardrobe.saved.map((look) => ({ ...look, name: 'Evening' })),
      locks: ['bottom'],
      trips: wardrobe.trips?.map((trip) => ({ ...trip, name: 'Kyoto' })),
    }
    const result = await compareBackup(file, store(local), 12)
    expect(result.status).toBe('different')
    expect(
      result.rows
        .filter((row) => row.status === 'different')
        .map((row) => row.key)
        .sort(),
    ).toEqual(['calendar', 'closet', 'saved', 'settings', 'trips'])
    expect(result.rows.every((row) => row.local === row.file)).toBe(true)
  })
  it('ignores object property order, calendar insertion order and lock order', async () => {
    const local: Wardrobe = {
      ...wardrobe,
      calendar: wardrobe.calendar?.slice().reverse(),
      locks: ['hat', 'bottom'],
      profile: { intensity: 'clear', effect: 'soft', warmth: 'warm', swatch: '#bf9276' },
      archived: [],
      laundry: [],
    }
    expect((await compareBackup(await backup(), store(local), 12)).status).toBe('same')
  })
  it('compares actual bytes, including same-size local replacements, missing photos and MIME changes', async () => {
    const file = await backup()
    for (const replacement of [
      undefined,
      new Blob([jpeg, 'local-0'], { type: 'image/jpeg' }),
      new Blob([jpeg, 'local-2'], { type: 'image/png' }),
    ]) {
      const result = await compareBackup(
        file,
        { ...store(), photo: async (key) => (key === 'local-2' ? replacement : photo(key)) },
        12,
      )
      expect(result.status).toBe('different')
      expect(result.rows.filter((row) => row.status !== 'same').map((row) => row.key)).toEqual([
        'photos',
      ])
    }
  })
  it('refuses to compare against an old revision, including changes during slow photo reads', async () => {
    const file = await backup()
    const changed = {
      ...store(),
      read: vi
        .fn()
        .mockResolvedValueOnce({ wardrobe, revision: 12 })
        .mockResolvedValue({ wardrobe, revision: 13 }),
    }
    await expect(compareBackup(file, store(wardrobe, 14), 12)).rejects.toMatchObject({
      key: 'compare.stale',
    })
    await expect(compareBackup(file, changed, 12)).rejects.toMatchObject({ key: 'compare.stale' })
  })
  it('compares the final partial chunk and retains no wardrobe details in the report', async () => {
    const bytes = new Uint8Array(512 * 1024 + 3)
    const local = (last: number) =>
      new Blob([jpeg, bytes, new Uint8Array([last])], { type: 'image/jpeg' })
    const file = await readBackup(
      await createBackup(wardrobe, async () => local(0), 'with-profile'),
    )
    const result = await compareBackup(file, { ...store(), photo: async () => local(1) }, 12)
    expect(result.status).toBe('different')
    expect(JSON.stringify(result)).not.toMatch(/Library|Osaka|local-2|#bf9276|EUR|3450|2026-12/)
  })
  it('also checks complete multipart sets in reverse order', async () => {
    const storage = store()
    const plans = await prepareDownloads(await storage.read(), storage, true, true)
    const files = await Promise.all(plans.map((part) => part.create()))
    expect(files).toHaveLength(2)
    const result = await compareBackup(await readBackup(files.reverse()), storage, 12)
    expect(result.status).toBe('same')
  })
})
