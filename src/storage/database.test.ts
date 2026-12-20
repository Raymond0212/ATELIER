import 'fake-indexeddb/auto'
import { openDB } from 'idb'
import { describe, expect, it } from 'vitest'
import { owned as initial } from '../../tests/wardrobes'
import type { Piece } from '../domain/types'
import { putPiece, removePiece, saveLook } from '../domain/wardrobe'
import { openStorage, StaleWrite } from './database'

const custom: Piece = {
  id: 'coat',
  name: 'Coat',
  category: 'top',
  style: 'smart',
  tone: 'earth',
  weather: 'cool',
  photo: 'upload1',
}
const blob = new Blob(['a'], { type: 'image/webp' })
const photos = new Map([['upload1', blob]])
describe('Local wardrobe', () => {
  it('can replace damaged storage but refuses to replace a record recovered by another tab', async () => {
    const name = crypto.randomUUID()
    const db = await openStorage(name)
    const raw = await openDB(name)
    await db.write(0, putPiece(initial, custom), photos)
    await expect(db.write('recover', initial)).rejects.toBeInstanceOf(StaleWrite)
    expect(await db.photo('upload1')).toBeDefined()
    await raw.put('state', { revision: 1, wardrobe: null }, 'current')
    const restored = saveLook(initial, 'After recovery')
    await db.write('recover', restored)
    expect((await db.read()).wardrobe).toEqual(restored)
    expect(await db.photo('upload1')).toBeUndefined()
    await expect(db.write('recover', initial)).rejects.toBeInstanceOf(StaleWrite)
    expect((await db.read()).wardrobe).toEqual(restored)
    db.close()
    raw.close()
  })
  it('detects a damaged local record without falling back to a new persisted closet', async () => {
    const name = crypto.randomUUID()
    const db = await openStorage(name)
    const raw = await openDB(name)
    const damaged = { revision: 5, wardrobe: { closet: [], outfit: null } }
    await raw.put('state', damaged, 'current')
    await expect(db.read()).rejects.toThrow()
    expect(await raw.get('state', 'current')).toEqual(damaged)
    raw.close()
    db.close()
  })
  it('persists an intentionally empty closet without reseeding on reload', async () => {
    const name = crypto.randomUUID()
    const db = await openStorage(name)
    const { wardrobe, revision } = await db.read()
    expect(wardrobe.closet).toHaveLength(0)
    await db.write(revision, {
      ...wardrobe,
      closet: [],
      outfit: { outerwear: null, hat: null, top: null, bottom: null, dress: null, shoes: null },
    })
    db.close()
    const next = await openStorage(name)
    expect((await next.read()).wardrobe.closet).toHaveLength(0)
    next.close()
  })
  it('commits photos together with the look and preferences, then removes only unreferenced photos', async () => {
    const db = await openStorage(crypto.randomUUID())
    const wardrobe = saveLook(
      {
        ...putPiece(initial, custom),
        locks: ['bottom'],
        preferences: { weather: 'warm', style: 'casual' },
      },
      'Sunny',
    )
    const revision = await db.write(0, wardrobe, photos)
    const { wardrobe: back } = await db.read()
    expect(back).toEqual(wardrobe)
    const removed = removePiece(back, 'coat')
    const next = await db.write(revision, removed)
    expect(await (await db.photo('upload1'))?.text()).toBe('a')
    await db.write(next, { ...removed, saved: [] })
    expect(await db.photo('upload1')).toBeUndefined()
    db.close()
  })
  it('prevents a stale tab from overwriting a newer closet or orphaning a photo', async () => {
    const name = crypto.randomUUID()
    const first = await openStorage(name)
    const second = await openStorage(name)
    await first.write(0, saveLook(initial))
    await expect(second.write(0, putPiece(initial, custom), photos)).rejects.toBeInstanceOf(
      StaleWrite,
    )
    expect((await second.read()).wardrobe.saved).toHaveLength(1)
    expect(await second.photo('upload1')).toBeUndefined()
    first.close()
    second.close()
  })
})
