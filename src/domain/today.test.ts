import { describe, expect, it } from 'vitest'
import { owned } from '../../tests/wardrobes'
import { changeDay, wearStats } from './calendar'
import { initial } from './collection'
import { recordToday, todayAction } from './today'
import type { Wardrobe } from './types'
import { saveLook, shift } from './wardrobe'

const today = '2026-12-20'
const state: Wardrobe = { ...saveLook(owned, 'Weekend'), locks: ['bottom'] }
const planned = {
  ...state.saved[0],
  name: 'Brunch',
  preferences: { ...state.preferences, season: 'winter' as const },
}
const withPlan = changeDay(state, today, today, { status: 'planned', look: planned })

describe('Wearing today’s outfit from Lookbook', () => {
  it('records complete looks once and preserves a matched plan even if the bookmark was renamed', () => {
    expect(todayAction(initial, today)).toBe('unavailable')
    expect(recordToday(initial, today)).toBe(initial)
    expect(todayAction(state, today)).toBe('record')
    const logged = recordToday(state, today)
    expect(logged.calendar?.[0].look.name).toBe('Weekend')
    expect(logged.locks).toEqual(['bottom'])
    expect(logged.outfit).toEqual(state.outfit)
    expect(todayAction(withPlan, today)).toBe('confirm')
    const worn = recordToday(withPlan, today)
    expect(worn.calendar).toEqual([{ date: today, status: 'worn', look: planned }])
    expect(todayAction(worn, today)).toBe('logged')
    expect(recordToday(worn, today)).toBe(worn)
    expect(wearStats(worn, today).get('owned-c1')?.count).toBe(1)
  })
  it('protects a different plan or wear until the wearer explicitly chooses a look', () => {
    const other = shift(withPlan, 'top', 1)
    expect(todayAction(other, today)).toBe('review')
    expect(recordToday(other, today)).toBe(other)
    const kept = recordToday(other, today, 'planned')
    expect(kept.calendar?.[0].look).toEqual(planned)
    expect(kept.outfit.top).toBe('owned-c2')
    expect(kept.calendar?.[0].status).toBe('worn')
    expect(recordToday(kept, today)).toBe(kept)
    expect(recordToday(kept, today, 'planned')).toBe(kept)
    const changed = recordToday(kept, today, 'current')
    expect(changed.calendar).toHaveLength(1)
    expect(wearStats(changed, today).get('owned-c1')).toBeUndefined()
    expect(wearStats(changed, today).get('owned-c2')?.count).toBe(1)
  })
  it('distinguishes a missing garment from a reorder and never changes a different date', () => {
    const reordered = { ...planned, pieces: [...planned.pieces].reverse() }
    const same = changeDay(state, today, today, { status: 'planned', look: reordered })
    expect(todayAction(same, today)).toBe('confirm')
    const lighter = { ...same, outfit: { ...same.outfit, hat: null } }
    expect(todayAction(lighter, today)).toBe('review')
    const tomorrow = '2026-12-21'
    expect(todayAction(lighter, tomorrow)).toBe('record')
    expect(recordToday(lighter, tomorrow).calendar?.map((day) => day.status)).toEqual([
      'planned',
      'worn',
    ])
  })
})
