import { describe, expect, it } from 'vitest'
import { initial } from '../domain/collection'
import type { Look, Piece, Wardrobe } from '../domain/types'
import { mergeBackup } from './merge'
import { parseSnapshot } from './schema'

const shirt: Piece = {
  id: 'linen',
  name: 'Linen blouse',
  photo: 'photo01',
  category: 'top',
  colors: ['#91c7ea'],
  weather: 'mild',
  tone: 'cool',
  style: 'smart',
  occasions: ['work'],
}
const skirt: Piece = {
  ...shirt,
  id: 'skirt',
  name: 'Indigo',
  photo: 'photo02',
  category: 'bottom',
  seasons: ['spring'],
}
const dress: Piece = {
  ...shirt,
  id: 'slip',
  name: 'Silk slip',
  photo: 'photo03',
  category: 'dress',
}
const boots: Piece = {
  ...shirt,
  id: 'boots',
  name: 'Tall boots',
  photo: 'photo04',
  category: 'shoes',
}
const look = (id: string, pieces: Piece[]): Look => ({
  id,
  pieces,
  name: 'Working lunch',
  preferences: { ...initial.preferences, season: 'spring' },
  created: 1,
})
const current: Wardrobe = {
  ...initial,
  closet: [shirt],
  outfit: { ...initial.outfit, top: shirt.id },
  locks: ['top'],
  profile: { swatch: '#654321', effect: 'soft', warmth: 'warm' },
}
const incoming: Wardrobe = {
  ...initial,
  closet: [skirt, shirt],
  archived: [boots],
  saved: [look('lunch', [shirt, skirt]), look('evening', [dress])],
  profile: { swatch: '#f5d0c8', effect: 'bold', warmth: 'cool' },
  preferences: { style: 'street', weather: 'warm' },
}
function file(wardrobe = incoming) {
  return {
    wardrobe,
    photos: new Map([shirt, skirt, dress, boots].map((p) => [p.photo as string, new Blob([p.id])])),
  }
}
describe('Adding only new backup items to this closet', () => {
  it('brings in active, archived and saved-only photos once, preserving local selection and privacy', () => {
    const merged = mergeBackup(current, file())
    const { wardrobe, photos } = merged
    expect(wardrobe.closet).toEqual([skirt, shirt])
    expect(wardrobe.archived).toEqual([boots])
    expect(wardrobe.saved).toEqual(incoming.saved)
    expect(wardrobe.saved[0].preferences.season).toBe('spring')
    expect(wardrobe.profile).toBe(current.profile)
    expect(wardrobe.preferences).toBe(current.preferences)
    expect(wardrobe.outfit).toBe(current.outfit)
    expect(wardrobe.locks).toBe(current.locks)
    expect([...photos.keys()].sort()).toEqual(['photo02', 'photo03', 'photo04'])
    expect(merged.added).toEqual({ active: 1, archived: 1, looks: 2 })
    expect(parseSnapshot({ revision: 1, wardrobe }).wardrobe).toEqual(wardrobe)
    const again = mergeBackup(wardrobe, file())
    expect(again.added).toEqual({ active: 0, archived: 0, looks: 0 })
    expect(again.photos.size).toBe(0)
    expect(again.conflicts).toBe(0)
  })
  it('never revives an archived or saved-only item or copies a private swatch into a fresh profile', () => {
    const local = { ...initial, archived: [shirt], saved: [look('only', [dress])] }
    const { wardrobe } = mergeBackup(local, file({ ...incoming, closet: [skirt, shirt, dress] }))
    expect(wardrobe.profile).toBeUndefined()
    expect(wardrobe.closet).toEqual([skirt])
    expect(wardrobe.archived).toContain(shirt)
    expect(wardrobe.saved).toHaveLength(2)
    expect(wardrobe.outfit.bottom).toBe(skirt.id)
  })
  it('skips same-ID edits and affected looks, without overwriting any local photo key', () => {
    const updated = { ...shirt, name: 'Custom embroidery' }
    const collision = { ...skirt, photo: shirt.photo }
    const backup = file({
      ...incoming,
      closet: [updated, collision],
      saved: [look('lunch', [updated, collision]), look('evening', [dress])],
    })
    const merged = mergeBackup(current, backup)
    expect(merged.conflicts).toBe(2)
    expect(merged.wardrobe.closet).toEqual([shirt])
    expect(merged.wardrobe.saved.map((item) => item.id)).toEqual(['evening'])
    expect([...merged.photos.keys()].sort()).toEqual(['photo03', 'photo04'])
  })
  it('keeps a locally renamed look once even with reversed order and a second id', () => {
    const active = {
      ...current,
      closet: [shirt, skirt],
      saved: [{ ...look('existing', [skirt, shirt]), name: 'Keep this title' }],
    }
    const merged = mergeBackup(active, file())
    expect(merged.added.looks).toBe(1)
    expect(merged.wardrobe.saved.at(-1)?.name).toBe('Keep this title')
  })
})
