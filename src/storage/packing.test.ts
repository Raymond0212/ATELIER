import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { expect, it } from 'vitest'
import { owned } from '../../tests/wardrobes'
import { initial } from '../domain/collection'
import { organize } from '../domain/organize'
import { createTrip, packingList, saveTrip } from '../domain/packing'
import { selectWardrobe } from '../domain/selection'
import { putPiece, saveLook, shift } from '../domain/wardrobe'
import { createBackup, readBackup } from './backup'
import { mergeBackup } from './merge'
import { isDamaged, parseSnapshot } from './schema'

const start = '2026-12-21'
const tee = owned.closet[2]
const extra = owned.closet[4]
const trip = {
  ...createTrip({ name: 'Private trip', start, end: '2026-12-24' }),
  manual: [extra.id],
  packed: [tee.id, extra.id],
  essentials: [{ id: 'stuff', name: 'Passport', quantity: 1, packed: true }],
}
const planned = saveLook(owned, 'Friday')
const state = saveTrip(
  { ...planned, calendar: [{ date: start, status: 'planned', look: planned.saved[0] }] },
  trip,
)
const zip = (data: unknown) =>
  new Blob([zipSync({ 'wardrobe.json': strToU8(JSON.stringify(data)) }, { level: 0 })])
const json = async (file: Blob) =>
  strFromU8(unzipSync(new Uint8Array(await file.arrayBuffer()))['wardrobe.json'])

it('round trips trips and checklists in IndexedDB and v8 backups only, including trip-only states', async () => {
  const only = saveTrip(initial, { ...trip, manual: [], packed: [] })
  for (const wardrobe of [state, only]) {
    expect(parseSnapshot({ revision: 4, wardrobe }).wardrobe).toEqual(wardrobe)
    const backup = await createBackup(wardrobe, async () => undefined)
    const data = JSON.parse(await json(backup))
    expect(data.version).toBe(8)
    expect((await readBackup(backup)).wardrobe).toEqual(wardrobe)
    await expect(readBackup(zip({ ...data, version: 7 }))).rejects.toThrow()
    await expect(readBackup(zip({ ...data, selection: true }))).rejects.toThrow()
  }
  const selected = selectWardrobe(state, state.closet, false)
  expect(selected?.trips).toBeUndefined()
  const part = await createBackup(state, async () => undefined, 'selection')
  const contents = await json(part)
  expect(contents).not.toContain('Private trip')
  expect(contents).not.toContain('Passport')
  expect((await readBackup(part)).wardrobe.trips).toBeUndefined()
})
it('rejects impossible dates, cross-references, repeats, malformed checklists and dangling IDs', () => {
  const item = trip.essentials[0]
  for (const trips of [
    [trip, trip],
    [{ ...trip, end: '2026-12-20' }],
    [{ ...trip, name: '  ' }],
    [{ ...trip, start: '2026-02-29' }],
    [{ ...trip, packed: ['not-a-piece'] }],
    [{ ...trip, packed: [tee.id, tee.id] }],
    [{ ...trip, manual: ['missing'] }],
    [{ ...trip, manual: [extra.id, extra.id] }],
    [{ ...trip, essentials: [item, item] }],
    [{ ...trip, essentials: [{ ...item, packed: 1 }] }],
    ...[0, -5, 100, 2.5].map((quantity) => [{ ...trip, essentials: [{ ...item, quantity }] }]),
  ])
    expect(isDamaged({ revision: 1, wardrobe: { ...state, trips } })).toBe(true)
  expect(
    isDamaged({
      revision: 1,
      wardrobe: { ...organize(state, [extra], { kind: 'wash' }), trips: [trip] },
    }),
  ).toBe(true)
})
it('does not mark a conflicting garment packed when it shares an ID and date', async () => {
  const changed = putPiece(state, { ...tee, name: 'A local different item' })
  const backup = await readBackup(await createBackup(state, async () => undefined))
  const merged = mergeBackup({ ...changed, trips: undefined }, backup)
  expect(merged.tripsAdded).toBe(1)
  expect(merged.wardrobe.trips?.[0].packed).toEqual([extra.id])
  expect(merged.wardrobe.calendar).toEqual(changed.calendar)
})
it('preserves occupied dates, recalculates packed IDs and never overwrites or duplicates an existing trip on merge', async () => {
  const local = saveLook(shift(owned, 'top', 1))
  const backup = await readBackup(await createBackup(state, async () => undefined))
  const merged = mergeBackup(
    { ...local, calendar: [{ date: start, status: 'worn', look: local.saved[0] }] },
    backup,
  )
  expect(merged.tripsAdded).toBe(1)
  expect(merged.daysSkipped).toBe(1)
  expect(merged.wardrobe.trips?.[0].packed).toEqual([extra.id])
  expect(
    packingList(merged.wardrobe, trip).garments.find((item) => item.piece.id === tee.id),
  ).toBeUndefined()
  expect(isDamaged({ revision: 2, wardrobe: merged.wardrobe })).toBe(false)
  const again = mergeBackup(merged.wardrobe, backup)
  expect(again.tripsAdded).toBe(0)
  expect(again.wardrobe.trips).toEqual(merged.wardrobe.trips)
  const conflict = mergeBackup({ ...initial, closet: [{ ...extra, name: 'Another item' }] }, backup)
  expect(conflict.tripsAdded).toBe(0)
  expect(conflict.tripsSkipped).toBe(1)
  expect(isDamaged({ revision: 2, wardrobe: conflict.wardrobe })).toBe(false)
})
