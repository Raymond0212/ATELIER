import { readFileSync } from 'node:fs'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { describe, expect, it, vi } from 'vitest'
import { owned } from '../../tests/wardrobes'
import { organize } from '../domain/organize'
import { createTrip } from '../domain/packing'
import type { Wardrobe } from '../domain/types'
import { saveLook } from '../domain/wardrobe'
import { prepareDownloads, readBackup } from './backup'

const date = '2026-12-20'
const seen = saveLook(
  {
    ...owned,
    closet: owned.closet.map((piece, i) => ({
      ...piece,
      photo: `local-${i}`,
      price: { currency: 'CNY' as const, minor: 4500 },
    })),
  },
  'Departure',
)
const all: Wardrobe = organize(
  {
    ...seen,
    profile: { swatch: '#abcdef', warmth: 'warm', effect: 'bold' },
    calendar: [{ date, status: 'worn', look: seen.saved[0] }],
    trips: [
      {
        ...createTrip({ name: 'Winter break', start: date, end: date }),
        packed: [seen.closet[2].id],
      },
    ],
  },
  [seen.closet[1]],
  { kind: 'wash' },
)
const bytes = readFileSync('public/garments/c1.jpg')
function store(wardrobe = all) {
  const snapshot = { wardrobe, revision: 8 }
  const photo = vi.fn(
    async (key: string): Promise<Blob | undefined> =>
      new Blob([bytes, key], { type: 'image/jpeg' }),
  )
  return { snapshot, storage: { photo, read: async () => snapshot } }
}
async function build(state = all, include = false) {
  const { snapshot, storage } = store(state)
  const parts = await prepareDownloads(snapshot, storage, include, true)
  expect(parts.length).toBeGreaterThanOrEqual(2)
  return Promise.all(parts.map((p) => p.create()))
}
const files = async (blob: Blob) => unzipSync(new Uint8Array(await blob.arrayBuffer()))
const zip = (data: Record<string, Uint8Array>) =>
  new Blob([zipSync(data, { level: 0 })], { type: 'application/zip' })
describe('Multipart wardrobe backups', () => {
  it('keeps ordinary one-click ZIPs readable by earlier versions and reads each photo only once', async () => {
    const { snapshot, storage } = store()
    const plans = await prepareDownloads(snapshot, storage, false, false)
    expect(plans).toHaveLength(1)
    const file = await plans[0].create()
    expect(file.size).toBe(plans[0].size)
    expect(plans[0].name).toMatch(/^atelier-\d{4}-\d\d-\d\d\.zip$/)
    expect(storage.photo).toHaveBeenCalledTimes(10)
    const content = await files(file)
    expect(content['part.json']).toBeUndefined()
    expect(JSON.parse(strFromU8(content['wardrobe.json'])).version).toBe(8)
    expect((await readBackup([file])).wardrobe).toEqual({ ...all, profile: undefined })
  })
  it('restores in any file order with one manifest and one copy per photo, including laundry and historical outfits', async () => {
    const set = await build()
    const entries = await Promise.all(set.map(files))
    expect(entries.filter((data) => data['wardrobe.json'])).toHaveLength(1)
    expect(entries.every((data) => data['part.json'])).toBe(true)
    const copy = await readBackup([...set].reverse())
    expect(copy.wardrobe).toEqual({ ...all, profile: undefined })
    expect(copy.photos.size).toBe(10)
    for (const [key, photo] of copy.photos) {
      const actual = Buffer.from(await photo.arrayBuffer())
      expect(actual.equals(Buffer.concat([bytes, Buffer.from(key)]))).toBe(true)
    }
    const personal = await readBackup(await build(all, true))
    expect(personal.wardrobe).toEqual(all)
    const minimal = store(owned)
    const one = await prepareDownloads(minimal.snapshot, minimal.storage, false, true)
    expect(one).toHaveLength(1)
  })
  it('fails closed on missing parts, mixed sets, repeated files, mixed single exports and wrong declared indices', async () => {
    const first = await build()
    const second = await build()
    const { snapshot, storage } = store()
    const single = await (await prepareDownloads(snapshot, storage, false, false))[0].create()
    for (const bad of [
      [],
      [first[0]],
      first.slice(1),
      [...first, first[0]],
      [...first.slice(1), second[0]],
      [first[0], first[0]],
      [first[0], single],
      [single, single],
    ])
      await expect(readBackup(bad)).rejects.toThrow()
    const content = await files(first[0])
    const part = JSON.parse(strFromU8(content['part.json']))
    for (const change of [
      { number: 0 },
      { number: 2 },
      { total: 999 },
      { id: 'mixed' },
      { format: 'unknown' },
    ]) {
      const invalid = zip({
        ...content,
        'part.json': strToU8(JSON.stringify({ ...part, ...change })),
      })
      await expect(readBackup([invalid, ...first.slice(1)])).rejects.toThrow()
    }
  })
  it('rejects extra, duplicated and missing photos across parts before review', async () => {
    const parts = await build()
    const a = await files(parts[0])
    const b = await files(parts[1])
    const photo = Object.keys(a).find((key) => key.startsWith('photos/'))
    if (!photo) throw Error('missing test photo')
    for (const changed of [
      { ...b, [photo]: a[photo] },
      { ...b, 'photos/new.jpg': a[photo] },
      { ...b, 'wardrobe.json': a['wardrobe.json'] },
    ]) {
      await expect(readBackup([parts[0], zip(changed), ...parts.slice(2)])).rejects.toThrow()
    }
    const manifest = JSON.parse(strFromU8(a['wardrobe.json']))
    const selection = zip({
      ...a,
      'wardrobe.json': strToU8(JSON.stringify({ ...manifest, selection: true })),
    })
    await expect(readBackup([selection, ...parts.slice(1)])).rejects.toThrow()
    delete a[photo]
    await expect(readBackup([zip(a), ...parts.slice(1)])).rejects.toThrow()
  })
  it('stops a download when another tab advances the revision, refuses a changed or missing photo and supports retries', async () => {
    const { snapshot, storage } = store()
    const parts = await prepareDownloads({ ...snapshot }, storage, false, true)
    storage.photo.mockResolvedValueOnce(undefined)
    await expect(parts[0].create()).rejects.toThrow()
    storage.photo.mockResolvedValueOnce(new Blob(['wrong size'], { type: 'image/jpeg' }))
    await expect(parts[0].create()).rejects.toThrow()
    const file = await parts[0].create()
    expect(file.size).toBe(parts[0].size)
    expect(parts[0].name).toContain('01-of-02')
    snapshot.revision++
    await expect(parts[1].create()).rejects.toMatchObject({ key: 'parts.changed' })
    await expect(
      prepareDownloads({ ...snapshot, revision: 7 }, storage, false, false),
    ).rejects.toMatchObject({ key: 'parts.changed' })
  })
  it('automatically splits a large wardrobe and checks size limits before reading the entire set', async () => {
    // Return size-only stand-ins during planning. No large arrays necessary.
    const MiB = 1024 * 1024
    const wardrobe = {
      ...all,
      closet: [
        ...all.closet,
        ...Array.from({ length: 10 }, (_, i) => ({
          ...all.closet[0],
          id: `p${i}`,
          photo: `extra${i}`,
        })),
      ],
    }
    const { snapshot, storage } = store(wardrobe)
    storage.photo.mockImplementation(async () => ({ type: 'image/jpeg', size: 8 * MiB }) as Blob)
    const parts = await prepareDownloads(snapshot, storage, false, false)
    expect(parts.length).toBeGreaterThan(1)
    expect(parts.every((p) => p.size <= 32 * MiB)).toBe(true)
    const large = { size: 120 * MiB, arrayBuffer: vi.fn() } as unknown as Blob
    await expect(readBackup(Array.from({ length: 6 }, () => large))).rejects.toThrow()
    expect(large.arrayBuffer).not.toHaveBeenCalled()
    storage.photo.mockImplementation(async () => ({ type: 'image/jpeg', size: 11 * MiB }) as Blob)
    await expect(prepareDownloads(snapshot, storage, false, true)).rejects.toThrow()
  })
})
