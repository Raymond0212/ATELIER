import { readFileSync } from 'node:fs'
import { strToU8, unzipSync, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { owned as initial, prototype } from '../../tests/wardrobes'
import { selectWardrobe } from '../domain/selection'
import type { Wardrobe } from '../domain/types'
import { putPiece, removePiece, saveLook } from '../domain/wardrobe'
import { createBackup, prepareSelection, readBackup } from './backup'

const jpeg = new Blob([readFileSync('public/garments/c1.jpg')], { type: 'image/jpeg' })
const user = { ...initial.closet[2], id: 'personal', name: 'Écru 衬衫', photo: 'myPhoto' }
const withPersonal = putPiece(initial, user)
const saved = removePiece(saveLook(withPersonal), 'personal')
const file = async (state: Wardrobe) =>
  createBackup(state, async (key) => (key === 'myPhoto' ? jpeg : undefined))
function archive(contents: unknown) {
  return new Blob([
    zipSync(
      {
        'wardrobe.json': strToU8(
          JSON.stringify({ app: 'ATELIER', version: 1, wardrobe: contents }),
        ),
      },
      { level: 0 },
    ),
  ])
}

describe('Private backups', () => {
  it('round trips new drape preferences only in an explicitly personalized v4 backup', async () => {
    const profile = {
      swatch: '#d8ab90',
      effect: 'bold',
      warmth: 'cool',
      intensity: 'muted',
    } as const
    const state = { ...initial, profile }
    const standard = await file(state)
    expect((await readBackup(standard)).wardrobe.profile).toBeUndefined()
    const included = await createBackup(state, async () => undefined, 'with-profile')
    const manifest = JSON.parse(
      new TextDecoder().decode(
        unzipSync(new Uint8Array(await included.arrayBuffer()))['wardrobe.json'],
      ),
    )
    expect(manifest.version).toBe(4)
    expect((await readBackup(included)).wardrobe.profile).toEqual(profile)
  })
  it('checks the reviewed revision before and after preparing selected photos', async () => {
    const wardrobe = selectWardrobe(withPersonal, [user], false)
    if (!wardrobe) throw Error('Invalid selection')
    const snapshot = { wardrobe, revision: 2 }
    const storage = {
      read: async () => ({ wardrobe: withPersonal, revision: 2 }),
      photo: async () => jpeg,
    }
    await expect(prepareSelection({ ...snapshot, revision: 1 }, storage)).rejects.toMatchObject({
      key: 'export.stale',
    })
    const plan = await prepareSelection(snapshot, storage)
    storage.read = async () => ({ wardrobe: withPersonal, revision: 3 })
    await expect(plan.create()).rejects.toMatchObject({ key: 'export.stale' })
  })

  it('exports only selected records, eligible looks and their photos, leaving private settings behind', async () => {
    const dress = {
      ...user,
      category: 'dress' as const,
      id: 'dress',
      name: 'Rose dress',
      photo: 'rose',
    }
    const wardrobe: Wardrobe = {
      ...saved,
      closet: [dress, ...saved.closet],
      profile: { swatch: '#b39255', warmth: 'cool', effect: 'soft' },
      preferences: { style: 'street', weather: 'warm' },
      locks: ['top'],
    }
    const selected = selectWardrobe(wardrobe, [dress], false)
    if (!selected) throw Error('Invalid selection')
    expect(selected.closet).toEqual([dress])
    expect(selected.saved).toHaveLength(0)
    expect(selected.profile).toBeUndefined()
    expect(selected.locks).toEqual([])
    expect(selected.preferences).toEqual({ style: 'all', weather: 'all' })
    expect(selected.outfit.dress).toBe('dress')
    const downloaded: string[] = []
    const part = await createBackup(
      selected,
      async (key) => {
        downloaded.push(key)
        return jpeg
      },
      'selection',
    )
    expect(downloaded).toEqual(['rose'])
    const restored = await readBackup(part)
    expect(restored.selection).toBe(true)
    expect(restored.wardrobe.closet).toEqual([dress])
    expect(restored.wardrobe.profile).toBeUndefined()
    expect(Array.from(restored.photos.keys())).toEqual(['rose'])
    const history = saveLook(
      { ...selected, outfit: { ...selected.outfit, dress: dress.id } },
      'Garden party',
    )
    expect(selectWardrobe(history, [dress], false)?.saved[0].name).toBe('Garden party')
    expect(selectWardrobe(history, [{ ...dress, name: 'changed' }], false)).toBeUndefined()
    expect(selectWardrobe(history, [], false)).toBeUndefined()
    expect(selectWardrobe(history, [dress], true)).toBeUndefined()
    const archived = selectWardrobe({ ...history, closet: [], archived: [dress] }, [dress], true)
    expect(archived?.archived).toEqual([dress])
    expect(archived?.closet).toEqual([])
    expect(archived?.outfit.dress).toBeNull()
  })

  it('leaves a personal color reference out by default and offers an explicit round trip', async () => {
    const profile = { swatch: '#bf9163', effect: 'bold', warmth: 'cool' } as const
    const state = { ...initial, profile }
    const plain = await file(state)
    const bytes = unzipSync(new Uint8Array(await plain.arrayBuffer()))
    expect(new TextDecoder().decode(bytes['wardrobe.json'])).not.toContain(profile.swatch)
    expect((await readBackup(plain)).wardrobe.profile).toBeUndefined()
    const included = await createBackup(state, async () => undefined, 'with-profile')
    expect((await readBackup(included)).wardrobe.profile).toEqual(profile)
    for (const invalid of [
      { swatch: '#445566' },
      { ...profile, swatch: '#123' },
      { ...profile, warmth: 'invalid' },
      { ...profile, effect: 'invalid' },
      { ...profile, photo: 'hidden' },
    ]) {
      await expect(readBackup(archive({ ...initial, profile: invalid }))).rejects.toThrow()
    }
  })
  it('rejects a saved look that points to a different personal item under the same ID', async () => {
    const custom = { ...user, photo: null }
    const data = saveLook(putPiece(initial, custom))
    const inconsistent = {
      ...data,
      closet: [{ ...custom, name: 'Wrong garment' }, ...initial.closet],
    }
    await expect(readBackup(archive(inconsistent))).rejects.toThrow()
  })
  it('separates edited starter IDs from the originals when importing older wardrobes', async () => {
    const original = saveLook(prototype)
    const archived = original.saved[0]
    const old = {
      ...original,
      saved: [
        {
          ...archived,
          pieces: archived.pieces.map((p) =>
            p.id === 'c1' ? { ...p, name: 'My personal edit' } : p,
          ),
        },
      ],
    }
    const { wardrobe } = await readBackup(archive(old))
    expect(wardrobe.closet).toEqual([])
    const top = wardrobe.saved[0].pieces.find((p) => p.category === 'top')
    expect(top?.name).toBe('My personal edit')
    expect(top?.id).not.toBe('c1')
    expect((await readBackup(archive(wardrobe))).wardrobe).toEqual(wardrobe)
  })
  it('round-trips locally, including photos only referenced by saved looks', async () => {
    const exported = await file(saved)
    const entries = unzipSync(new Uint8Array(await exported.arrayBuffer()))
    expect(Object.keys(entries).sort()).toEqual(['photos/myPhoto.jpg', 'wardrobe.json'])
    const restored = await readBackup(exported)
    expect(restored.wardrobe).toEqual(saved)
    expect(restored.photos.size).toBe(1)
    const restoredJpeg = restored.photos.get('myPhoto')
    expect(restoredJpeg?.type).toBe('image/jpeg')
    expect(await restoredJpeg?.arrayBuffer()).toEqual(await jpeg.arrayBuffer())
  })
  it('refuses to silently discard a missing photo during export', async () => {
    await expect(createBackup(saved, async () => undefined)).rejects.toThrow()
  })
  it('rejects an invalid ZIP and a non-ATELIER document', async () => {
    await expect(readBackup(new Blob(['Hello']))).rejects.toThrow()
    await expect(readBackup(archive({}))).rejects.toThrow()
  })
  it.each([
    ['duplicate ids', { ...initial, closet: [...initial.closet, initial.closet[0]] }],
    ['missing selection', { ...initial, outfit: { ...initial.outfit, top: 'deleted' } }],
    ['wrong category', { ...initial, outfit: { ...initial.outfit, bottom: 'owned-c1' } }],
    ['missing archive image', saved],
    ['empty archived look', { ...initial, saved: [{ ...saved.saved[0], pieces: [] }] }],
    ['unknown preference', { ...initial, preferences: { style: 'unknown', weather: 'mild' } }],
    [
      'remote source',
      {
        ...initial,
        closet: [...initial.closet, { ...user, photo: 'https://example.com/unused.jpg' }],
      },
    ],
  ])('rejects %s before replacing anything', async (_, state) => {
    await expect(readBackup(archive(state))).rejects.toThrow()
  })
  it('detects image contents that do not match the advertised format', async () => {
    const contents = unzipSync(new Uint8Array(await (await file(saved)).arrayBuffer()))
    contents['photos/myPhoto.jpg'] = strToU8('<svg/>')
    const changed = new Blob([zipSync(contents, { level: 0 })])
    await expect(readBackup(changed)).rejects.toThrow()
  })
})
