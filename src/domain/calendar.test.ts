import { describe, expect, it } from 'vitest'
import {
  calendarDay,
  changeDay,
  chooseWeek,
  currentLook,
  dayOffset,
  firstOpenDay,
  validDay,
  wearStats,
} from './calendar'
import { initial } from './collection'
import { organize } from './organize'
import type { Look, Piece, Wardrobe } from './types'
import { putPiece, removePiece, saveLook } from './wardrobe'

const dress: Piece = {
  id: 'slip',
  name: 'Pearl slip',
  category: 'dress',
  style: 'smart',
  tone: 'neutral',
  weather: 'warm',
  photo: 'pearl',
  colors: ['#f5ead4'],
}
const state: Wardrobe = { ...putPiece(initial, dress), locks: ['dress'] }
const look: Look = {
  id: 'dinner',
  name: 'Dinner',
  created: 1,
  preferences: initial.preferences,
  pieces: [dress],
}
const today = '2026-12-15'

describe('Calendar days', () => {
  it('offers the next open day when a new plan would replace another outfit', () => {
    const occupied = ['2028-03-01', '2028-02-28', '2028-02-29'].map((date) => ({
      date,
      status: 'planned' as const,
      look,
    }))
    expect(firstOpenDay('2028-02-28', occupied)).toBe('2028-03-02')
    expect(firstOpenDay('2028-02-27', occupied)).toBe('2028-02-27')
    expect(firstOpenDay(today)).toBe(today)
    expect(firstOpenDay('9999-12-31', [{ date: '9999-12-31', status: 'planned', look }])).toBe(
      '9999-12-31',
    )
  })
  it('uses the local date even on either side of midnight, with ISO keys that sort correctly', () => {
    expect(calendarDay(new Date(2026, 0, 3, 0, 1))).toBe('2026-01-03')
    expect(calendarDay(new Date(2026, 8, 1, 23, 59))).toBe('2026-09-01')
    expect(validDay('2028-02-29')).toBe(true)
    for (const invalid of [
      '2026-02-29',
      '2026-04-31',
      '2026-00-00',
      '2025-12-1',
      '2026-01-02T00:00:00',
      '01/01/2026',
      '',
    ])
      expect(validDay(invalid)).toBe(false)
  })
  it('moves by civil days across years, leap years and daylight saving changes', () => {
    expect(chooseWeek('2027-01-01')).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ])
    expect(dayOffset('2028-03-01', -1)).toBe('2028-02-29')
    expect(dayOffset('2026-03-08', 1)).toBe('2026-03-09')
    expect(dayOffset('2026-11-01', 1)).toBe('2026-11-02')
  })
  it('keeps a planned or worn outfit independent of bookmarks, locks and today’s look', () => {
    const planned = changeDay(state, '2026-12-16', today, { look, status: 'planned' })
    expect(planned.saved).toEqual([])
    expect(planned.locks).toEqual(['dress'])
    expect(planned.outfit).toBe(state.outfit)
    expect(planned.calendar?.[0].look.name).toBe('Dinner')
    expect(changeDay(planned, '2026-12-16', today, { look, status: 'worn' })).toBe(planned)
    expect(changeDay(planned, '2026-02-29', today, { look, status: 'worn' })).toBe(planned)
    expect(
      changeDay(planned, '2026-12-16', '2026-12-16', { look, status: 'worn' }).calendar,
    ).toEqual([{ date: '2026-12-16', look, status: 'worn' }])
    expect(changeDay(planned, '2026-12-16', today, null).calendar?.length ?? 0).toBe(0)
    expect(currentLook(initial)).toBeUndefined()
    expect(currentLook(state)?.pieces).toEqual([dress])
    expect(currentLook(saveLook(state, 'Movie night'))?.name).toBe('Movie night')
  })
  it('counts only confirmed days per piece with the latest wear date, never an expired plan', () => {
    const planned = changeDay(state, '2026-12-14', today, { look, status: 'planned' })
    expect(wearStats(planned, today).size).toBe(0)
    const day = changeDay(planned, today, today, { look, status: 'worn' })
    const other = changeDay(day, '2026-12-10', today, { look, status: 'worn' })
    expect(wearStats(other, today).get('slip')).toEqual({ count: 2, last: today })
    expect(wearStats(other, '2026-12-11').get('slip')).toEqual({ count: 1, last: '2026-12-10' })
    const twice = changeDay(other, today, today, { look, status: 'worn' })
    expect(wearStats(twice, today).get('slip')?.count).toBe(2)
    expect(wearStats(changeDay(other, today, today, null), today).get('slip')?.count).toBe(1)
  })
  it('keeps edits and bulk tagging linked and keeps the old outfit when recategorized or removed', () => {
    const worn = changeDay(state, today, today, { look, status: 'worn' })
    const next = { ...dress, name: 'Linen slip', photo: 'linen' }
    const updated = putPiece(worn, next)
    expect(updated.calendar?.[0].look.pieces).toEqual([next])
    const tagged = organize(updated, [next], { kind: 'tags', mode: 'add', occasions: ['formal'] })
    expect(tagged.calendar?.[0].look.pieces[0].occasions).toEqual(['formal'])
    const removed = removePiece(updated, next.id)
    expect(removed.closet).toEqual([])
    expect(removed.calendar?.[0].look.pieces).toEqual([next])
    const moved = putPiece(updated, { ...next, category: 'top' })
    expect(moved.closet[0].id).not.toBe(dress.id)
    expect(moved.calendar?.[0].look.pieces).toEqual([next])
  })
})
