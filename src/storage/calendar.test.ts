import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { collection, initial } from '../domain/collection'
import { selectWardrobe } from '../domain/selection'
import type { Look, Piece, Wardrobe } from '../domain/types'
import { createBackup, readBackup } from './backup'
import { userPhotos } from './database'
import { mergeBackup } from './merge'
import { parseSnapshot } from './schema'

const dress: Piece = {
  id: 'dress',
  name: 'Noir',
  category: 'dress',
  style: 'smart',
  weather: 'mild',
  photo: 'silk',
  tone: 'neutral',
}
const look: Look = {
  id: 'evening',
  created: 1,
  name: 'Late dinner',
  preferences: initial.preferences,
  pieces: [dress],
}
const entry = { date: '2026-12-15', status: 'worn' as const, look }
const wardrobe: Wardrobe = { ...initial, calendar: [entry] }
const photo = new Blob([new Uint8Array([255, 216, 255, 4])], { type: 'image/jpeg' })

describe('Outfit calendar storage', () => {
  it('keeps photos referenced only by the calendar, including through ZIP restore', async () => {
    expect(userPhotos(wardrobe)).toEqual(['silk'])
    const file = await createBackup(wardrobe, async () => photo)
    const manifest = JSON.parse(
      strFromU8(unzipSync(new Uint8Array(await file.arrayBuffer()))['wardrobe.json']),
    )
    expect(manifest.version).toBe(4)
    const backup = await readBackup(file)
    expect(backup.wardrobe).toEqual(wardrobe)
    expect(backup.photos.get('silk')?.size).toBe(4)
  })
  it('keeps dates and calendar-only photos out of selection transfers', async () => {
    const bag = { ...dress, name: 'Tee', category: 'top' as const, id: 'shirt', photo: null }
    const selected = selectWardrobe({ ...wardrobe, closet: [bag] }, [bag], false)
    expect(selected?.calendar).toBeUndefined()
    const file = await createBackup(wardrobe, async () => photo, 'selection')
    const backup = await readBackup(file)
    expect(backup.wardrobe.calendar).toBeUndefined()
    expect(backup.photos.size).toBe(0)
  })
  it('rejects duplicate or impossible dates, invalid statuses, samples and dangling edits', () => {
    for (const calendar of [
      [entry, entry],
      [{ ...entry, date: '2026-04-31' }],
      [{ ...entry, status: 'later' }],
      [{ ...entry, look: { ...look, pieces: collection.slice(1, 3) } }],
      [{ ...entry, look: { ...look, pieces: [{ ...dress, name: 'Conflict' }] } }],
    ]) {
      expect(() =>
        parseSnapshot({ revision: 2, wardrobe: { ...wardrobe, closet: [dress], calendar } }),
      ).toThrow()
    }
  })
  it('merges unoccupied dates once, preserves the local day and skips calendar references to conflicting garments', () => {
    const other = { ...entry, date: '2026-12-16' }
    const backup = {
      wardrobe: { ...initial, calendar: [entry, other] },
      photos: new Map([['silk', photo]]),
    }
    const local = { ...wardrobe, calendar: [{ ...entry, status: 'planned' as const }] }
    const merged = mergeBackup(local, backup)
    expect(merged.wardrobe.calendar).toHaveLength(2)
    expect(merged.wardrobe.calendar?.find((d) => d.date === entry.date)?.status).toBe('planned')
    expect(merged.daysAdded).toBe(1)
    expect(merged.photos.size).toBe(0)
    expect(mergeBackup(merged.wardrobe, backup).daysAdded).toBe(0)
    const disputed = mergeBackup({ ...initial, closet: [{ ...dress, name: 'Different' }] }, backup)
    expect(disputed.daysAdded).toBe(0)
    expect(disputed.conflicts).toBe(1)
    const fresh = mergeBackup(initial, backup)
    expect(fresh.daysAdded).toBe(2)
    expect(fresh.photos.size).toBe(1)
    expect(fresh.wardrobe.closet).toEqual([])
  })
})
