import { describe, expect, it } from 'vitest'
import { owned, prototype } from '../../tests/wardrobes'
import { parseSnapshot } from '../storage/schema'
import { changeDay, currentLook, dayOffset, wearStats } from './calendar'
import { initial } from './collection'
import { organize } from './organize'
import { createTrip, packingList, saveTrip } from './packing'
import type { Piece, Wardrobe } from './types'
import { putPiece, saveLook, shift, wearPiece } from './wardrobe'
import { addWeek, planWeek, type WeekLook } from './week'

const today = '2028-02-28'
const jacket: Piece = {
  ...owned.closet[2],
  id: 'jacket',
  name: 'Denim jacket',
  category: 'outerwear',
}
const dress: Piece = { ...owned.closet[2], id: 'dress', name: 'Shift dress', category: 'dress' }
function lookFor(state: Wardrobe) {
  const look = currentLook(state)
  if (!look) throw new Error('A complete look is required for this fixture')
  return look
}
const withDress = putPiece(putPiece(owned, dress), jacket)
const key = (look: WeekLook) =>
  look.pieces
    .map((p) => p.id)
    .sort()
    .join('/')
const lead = (look: WeekLook) =>
  look.pieces.find((p) => p.category === 'top' || p.category === 'dress')?.id
const next = (state: Wardrobe) =>
  planWeek(state, today, today, 'closet')
    .map((day) => day.options[0])
    .filter(Boolean)

describe('a seven-day preview', () => {
  it('starts no earlier than today, skips occupied dates and crosses leap and year boundaries', () => {
    const state = changeDay(owned, today, today, { status: 'worn', look: lookFor(owned) })
    const week = planWeek(state, '2028-02-24', today, 'closet')
    expect(week.map((d) => d.date)).toEqual([
      '2028-02-28',
      '2028-02-29',
      '2028-03-01',
      '2028-03-02',
      '2028-03-03',
      '2028-03-04',
      '2028-03-05',
    ])
    expect(week[0].existing).toBe(state.calendar?.[0])
    expect(week[0].options).toHaveLength(0)
    expect(week[1].options.length).toBeGreaterThan(1)
    expect(planWeek(state, '2028-12-29', today, 'closet').at(-1)?.date).toBe('2029-01-04')
    expect(planWeek(owned, '9999-12-30', today, 'closet')).toHaveLength(2)
    expect(planWeek(state, 'bad', today, 'saved')).toEqual([])
  })
  it('rotates through different bases and avoids the previous day and tomorrow’s booking', () => {
    const previous = changeDay(owned, dayOffset(today, -1), today, {
      status: 'worn',
      look: lookFor(owned),
    })
    const tomorrow = shift(owned, 'top', 1)
    const state = changeDay(previous, dayOffset(today, 1), today, {
      status: 'planned',
      look: lookFor(tomorrow),
    })
    const looks = next(state)
    expect(looks).toHaveLength(6)
    expect([owned.outfit.top, tomorrow.outfit.top]).not.toContain(lead(looks[0]))
    expect(new Set(looks.map(key)).size).toBe(6)
    expect(new Set(looks.map(lead)).size).toBe(4)
    expect(next(state)).toEqual(looks)
    expect(state.calendar).toHaveLength(2)
  })
  it('avoids yesterday’s exact outfit even when a pinned top leaves only shoe choices', () => {
    const pinned: Wardrobe = { ...owned, locks: ['top', 'hat', 'bottom'] }
    const best = next(pinned)[0]
    const state = changeDay(pinned, dayOffset(today, -1), today, {
      status: 'worn',
      look: { ...best, id: 'yesterday', created: 1 },
    })
    expect(key(next(state)[0])).not.toBe(key(best))
  })
  it('can alternate a dress with separates, following pins and skipped optional rows', () => {
    const pinned: Wardrobe = { ...wearPiece(withDress, 'hat', null), locks: ['outerwear'] }
    const proposals = next(pinned)
    expect(proposals.some((l) => lead(l) === 'dress')).toBe(true)
    expect(proposals.some((l) => lead(l) !== 'dress')).toBe(true)
    for (const l of proposals) {
      expect(l.pieces).toContain(jacket)
      expect(l.pieces.some((p) => p.category === 'hat')).toBe(false)
      expect(l.pieces.some((p) => p.category === 'bottom')).toBe(lead(l) !== 'dress')
    }
    const locked: Wardrobe = { ...pinned, locks: ['outerwear', 'dress'] }
    expect(next(locked).every((l) => lead(l) === 'dress')).toBe(true)
    const pants = wearPiece(pinned, 'bottom', owned.outfit.bottom)
    expect(next({ ...pants, locks: ['bottom'] }).every((l) => lead(l) !== 'dress')).toBe(true)
    const omitted = wearPiece(pinned, 'outerwear', null)
    expect(next(omitted).some((l) => l.pieces.includes(jacket))).toBe(false)
  })
  it('uses eligible weather, occasion, season and style before looking for variety', () => {
    const state: Wardrobe = {
      ...owned,
      preferences: { weather: 'warm', occasion: 'work', season: 'summer', style: 'smart' },
      closet: owned.closet.map((p) =>
        p.category === 'top'
          ? { ...p, occasions: ['work'], seasons: p.id === 'owned-c3' ? ['winter'] : ['summer'] }
          : p,
      ),
    }
    const choices = planWeek(state, today, today, 'closet').flatMap((d) => d.options)
    expect(choices.length).toBeGreaterThan(0)
    for (const look of choices) {
      expect(lead(look)).toBe('owned-c2')
      expect(look.pieces.some((p) => p.weather === 'cool')).toBe(false)
      expect(look.preferences).toEqual(state.preferences)
    }
  })
  it('handles a tiny wardrobe and avoids creating a look from accessories alone', () => {
    expect(next(initial)).toEqual([])
    expect(next(putPiece(putPiece(initial, jacket), owned.closet[0]))).toEqual([])
    const only = putPiece(initial, dress)
    expect(next(only)).toHaveLength(7)
    expect(planWeek(only, today, today, 'closet')[0].options).toHaveLength(1)
  })
  it('uses only active compatible bookmarks, keeping names and original preferences', () => {
    const one = saveLook(owned, 'Monday')
    const two = saveLook(shift(one, 'top', 1), 'Weekend')
    const three = saveLook(shift(two, 'top', 1), 'Garden')
    const history = saveLook(prototype, 'Earlier')
    const both = organize(organize(three, [owned.closet[3]], { kind: 'wash' }), [owned.closet[4]], {
      kind: 'archive',
    })
    const source: Wardrobe = {
      ...both,
      preferences: { weather: 'mild', style: 'casual' },
      saved: [...both.saved, ...history.saved],
    }
    const choices = planWeek(source, today, today, 'saved')[0].options
    expect(choices.map((l) => l.name)).toEqual(['Monday'])
    expect(choices[0].preferences).toEqual(owned.preferences)
    expect(
      planWeek(
        { ...wearPiece(source, 'top', 'owned-c4'), locks: ['top'] },
        today,
        today,
        'saved',
      )[0].options,
    ).toEqual([])
    expect(
      next(source)
        .flatMap((l) => l.pieces)
        .some((p) => ['owned-c2', 'owned-c3'].includes(p.id)),
    ).toBe(false)
  })
  it('does not mistake differently ordered pieces with the same IDs for a new outfit', () => {
    const state = saveLook(owned, 'Pinned')
    const reversed = {
      ...state.saved[0],
      id: 'other',
      pieces: [...state.saved[0].pieces].reverse(),
    }
    const choices = planWeek(
      { ...state, saved: [...state.saved, reversed] },
      today,
      today,
      'saved',
    )[0].options
    expect(choices).toHaveLength(1)
    expect(choices[0].name).toBe('Pinned')
  })
})
describe('saving a week', () => {
  const trip = createTrip({ name: 'North', start: today, end: dayOffset(today, 6) })
  const state = saveTrip(saveLook(owned, 'Office'), trip)
  const week = planWeek(state, today, today, 'saved')
  const changes = [week[0], week[2]].map(({ date, options }) => ({ date, look: options[0] }))
  it('adds only reviewed dates, links trip items and keeps usage, bookmarks and current outfit intact', () => {
    const next = addWeek(state, today, changes)
    expect(next.calendar?.map((d) => d.date)).toEqual([today, dayOffset(today, 2)])
    expect(next.calendar?.map((d) => d.status)).toEqual(['planned', 'planned'])
    expect(next.calendar?.map((d) => d.look.name)).toEqual(['Office', 'Office'])
    expect(new Set(next.calendar?.map((d) => d.look.id)).size).toBe(2)
    expect(next.calendar?.[0].look.id).not.toBe(state.saved[0].id)
    expect(next.outfit).toBe(state.outfit)
    expect(next.saved).toBe(state.saved)
    expect(next.closet).toBe(state.closet)
    expect(wearStats(next, dayOffset(today, 10)).size).toBe(0)
    expect(packingList(next, trip).garments).toHaveLength(4)
    expect(parseSnapshot({ revision: 1, wardrobe: next }).wardrobe).toEqual(next)
  })
  it('rejects a whole stale batch if a date became occupied, midnight passed or a piece changed', () => {
    const occupied = changeDay(state, changes[1].date, today, {
      look: lookFor(owned),
      status: 'planned',
    })
    expect(addWeek(occupied, today, changes)).toBe(occupied)
    expect(addWeek(state, dayOffset(today, 1), changes)).toBe(state)
    expect(addWeek(state, today, [changes[0], changes[0]])).toBe(state)
    const first = changes[0].look.pieces[0]
    expect(
      addWeek(state, today, [
        { date: today, look: { ...changes[0].look, pieces: [first, first] } },
      ]),
    ).toBe(state)
    expect(addWeek(state, today, [changes[0], { ...changes[1], date: dayOffset(today, 7) }])).toBe(
      state,
    )
    const shirt = owned.closet[2]
    for (const updated of [
      organize(state, [shirt], { kind: 'wash' }),
      putPiece(state, { ...shirt, name: 'Changed' }),
    ])
      expect(addWeek(updated, today, changes)).toBe(updated)
  })
})
