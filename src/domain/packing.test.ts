import { describe, expect, it } from 'vitest'
import { owned } from '../../tests/wardrobes'
import { changeDay, dayOffset } from './calendar'
import { organize } from './organize'
import { createTrip, deleteTrip, packingList, saveTrip, tripDraft, validTripDates } from './packing'
import type { Trip, Wardrobe } from './types'
import { putPiece, removePiece, saveLook, shift } from './wardrobe'

const start = '2024-02-28',
  end = '2024-03-01'
const fields = { name: '  Seoul  ', start, end }
const tee = owned.closet[2]
const spare = owned.closet[4]
const first = saveLook(owned, 'Flight').saved[0]
const second = saveLook(shift(owned, 'top', 1), 'Walk').saved[0]
const hat = owned.closet[0]
const base: Wardrobe = {
  ...owned,
  calendar: [
    { date: end, status: 'planned', look: second },
    { date: dayOffset(start, -1), status: 'worn', look: second },
    { date: start, status: 'worn', look: first },
    { date: dayOffset(end, 1), status: 'planned', look: first },
  ],
}
function plan() {
  const trip: Trip = {
    ...createTrip(fields),
    manual: [spare.id, hat.id],
    packed: [tee.id, hat.id, spare.id],
    essentials: [{ id: 'plug', name: 'Adapters', quantity: 2, packed: true }],
  }
  return { trip, state: saveTrip(base, trip) }
}
describe('Packing lists', () => {
  it('uses civil dates, deduplicates shared garments and finds the first gap across leap day', () => {
    const { trip, state } = plan()
    expect(trip.name).toBe('Seoul')
    const list = packingList(state, trip)
    expect(list.days.map((entry) => entry.date)).toEqual([start, end])
    expect(list.duration).toBe(3)
    expect(list.gap).toBe('2024-02-29')
    expect(list.garments).toHaveLength(6)
    expect(list.garments.find((p) => p.piece.id === hat.id)).toMatchObject({
      dates: [start, end],
      manual: true,
      packed: true,
    })
    expect(list.packed).toBe(4)
    expect(list.total).toBe(7)
    expect(validTripDates(start, end)).toBe(true)
    expect(validTripDates(end, start)).toBe(false)
    expect(validTripDates('2024-02-30', end)).toBe(false)
    const last = { ...trip, start: '9999-12-31', end: '9999-12-31' }
    expect(packingList(state, last).duration).toBe(1)
    expect(packingList(state, last).gap).toBe(last.start)
    expect(
      packingList(
        { ...state, calendar: [{ date: last.start, look: first, status: 'planned' }] },
        last,
      ).gap,
    ).toBeUndefined()
  })
  it('follows calendar edits, keeps other checkmarks and forgets a piece when its last date is removed', () => {
    const { state, trip } = plan()
    const changed = changeDay(state, start, start, { status: 'worn', look: second })
    const latest = changed.trips?.[0]
    if (!latest) throw Error('missing trip')
    expect(latest.packed).toEqual([hat.id, spare.id])
    expect(latest.essentials[0].packed).toBe(true)
    const filled = changeDay(changed, '2024-02-29', start, { status: 'planned', look: first })
    expect(packingList(filled, latest).gap).toBeUndefined()
    const noDate = changeDay(changeDay(changed, start, start, null), end, start, null)
    expect(packingList(noDate, latest).garments).toHaveLength(2)
    const newDates = saveTrip(state, { ...trip, start: end }, trip)
    expect(newDates.trips?.[0].packed).toEqual([hat.id, spare.id])
  })
  it('respects laundry, archive, garment edits, removal and new purchases without copying photos', () => {
    const { state } = plan()
    const washed = organize(state, [tee], { kind: 'wash' })
    const current = washed.trips?.[0]
    if (!current) throw Error('missing trip')
    expect(current.packed).not.toContain(tee.id)
    const pending = packingList(washed, current).garments.find((p) => p.piece.id === tee.id)
    expect(pending?.laundry).toBe(true)
    const changed = putPiece(state, { ...spare, name: 'Extra tee' })
    const archived = organize(changed, [changed.closet[4]], { kind: 'archive' })
    expect(
      packingList(archived, current).garments.find((p) => p.piece.id === spare.id),
    ).toMatchObject({ unavailable: true, piece: { name: 'Extra tee' } })
    const removed = removePiece(removePiece(state, spare.id), tee.id)
    expect(removed.trips?.[0].manual).toEqual([hat.id])
    expect(removed.trips?.[0].packed).toEqual([tee.id, hat.id])
    expect(JSON.stringify(removed.trips)).not.toContain('"photo"')
  })
  it('keeps a hand-picked spare and its check when correcting the garment category', () => {
    const { state } = plan()
    const moved = putPiece(state, { ...spare, category: 'outerwear' })
    const trip = moved.trips?.[0]
    if (!trip) throw Error('missing trip')
    expect(trip.manual).toContain(moved.closet[0].id)
    expect(trip.packed).toContain(moved.closet[0].id)
    expect(trip.packed).not.toContain(spare.id)
    expect(packingList(moved, trip).garments).toHaveLength(6)
  })
  it('can reuse a list without duplicating a calendar or carrying old checks and refuses stale edits', () => {
    const { trip, state } = plan()
    const copy = tripDraft(state, trip, '2024-07-01')
    expect(copy.start).toBe('2024-07-01')
    expect(copy.end).toBe('2024-07-03')
    expect(copy.packed).toEqual([])
    expect(copy.essentials).toMatchObject([{ name: 'Adapters', quantity: 2, packed: false }])
    expect(copy.manual).toHaveLength(6)
    expect(copy.id).not.toBe(trip.id)
    const next = saveTrip(state, copy)
    expect(next.trips).toHaveLength(2)
    expect(next.calendar).toBe(state.calendar)
    expect(deleteTrip(next, { ...copy })).toBe(next)
    expect(saveTrip(next, { ...copy, name: 'Changed' }, { ...copy })).toBe(next)
    expect(saveTrip(next, copy)).toBe(next)
    expect(saveTrip(next, { ...copy, start: '2025-01-01' }, copy)).toBe(next)
    expect(deleteTrip(next, copy).trips).toEqual([trip])
  })
})
