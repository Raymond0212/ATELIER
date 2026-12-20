import { describe, expect, it } from 'vitest'
import { owned } from '../../tests/wardrobes'
import { dayOffset, wearStats } from './calendar'
import { wardrobeInsights } from './insights'
import { organize } from './organize'
import type { CalendarEntry, Look, Wardrobe } from './types'
import { saveLook, shift } from './wardrobe'

const today = '2024-03-29'
const base = saveLook(owned, 'Regular').saved[0]
const first = saveLook(shift(owned, 'top', 1), 'Earlier').saved[0]
const dated = (offset: number, look: Look, status: CalendarEntry['status'] = 'worn') => ({
  date: dayOffset(today, offset),
  look,
  status,
})
const state: Wardrobe = {
  ...owned,
  calendar: [
    dated(-30, first),
    dated(0, base),
    dated(-29, base),
    dated(-2, first, 'planned'),
    dated(1, first),
    dated(-90, first),
  ],
}
const insights = (wardrobe: Wardrobe, period: 30 | 90 | 'all') =>
  wardrobeInsights(wardrobe, today, period, wearStats(wardrobe, today))

describe('Wardrobe insights', () => {
  it('counts local calendar days inclusively across leap day, excludes plans and future entries', () => {
    const month = insights(state, 30)
    expect(month.start).toBe('2024-02-29')
    expect(month.days).toBe(2)
    expect(month.latest).toBe(today)
    expect(month.worn).toHaveLength(4)
    expect(month.unworn).toHaveLength(6)
    expect(month.wears.get('owned-c1')).toEqual({ count: 2, last: today })
    expect(month.wears.has('owned-c2')).toBe(false)
    expect(month.byCategory.find((x) => x.category === 'top')).toEqual({
      category: 'top',
      total: 4,
      used: 1,
    })
    expect(month.byCategory.some((x) => x.category === 'dress')).toBe(false)
    expect(insights(state, 90).days).toBe(3)
    expect(insights(state, 'all').days).toBe(4)
  })
  it('ranks by count then recency and brings never logged pieces ahead of older wears', () => {
    const all = insights(state, 'all')
    expect(all.worn.map((p) => p.id)).toEqual([
      'owned-h1',
      'owned-p1',
      'owned-s1',
      'owned-c1',
      'owned-c2',
    ])
    expect(insights(state, 30).unworn.at(-1)?.id).toBe('owned-c2')
    expect(owned.closet[2].id).toBe('owned-c1')
  })
  it('keeps coverage stable while an owned garment is in laundry', () => {
    const clean = insights(state, 30)
    const dirty = insights(organize(state, [owned.closet[2]], { kind: 'wash' }), 30)
    expect(dirty.byCategory).toEqual(clean.byCategory)
    expect(dirty.worn).toHaveLength(clean.worn.length)
    expect(dirty.worn.find((p) => p.id === owned.closet[2].id)).toBeDefined()
  })
  it('keeps day totals when an item leaves the active closet, and handles an empty wardrobe', () => {
    const archived = organize(state, [owned.closet[2]], { kind: 'archive' })
    const current = insights(archived, 30)
    expect(current.worn).toHaveLength(3)
    expect(current.unworn).toHaveLength(6)
    expect(current.byCategory.find((x) => x.category === 'top')).toEqual({
      category: 'top',
      total: 3,
      used: 0,
    })
    const empty = insights(organize(state, owned.closet, { kind: 'archive' }), 30)
    expect(empty.days).toBe(2)
    expect(empty.worn).toEqual([])
    expect(empty.byCategory).toEqual([])
    const fresh = insights(owned, 'all')
    expect(fresh.days).toBe(0)
    expect(fresh.latest).toBeUndefined()
    expect(fresh.unworn).toEqual(owned.closet)
  })
})
