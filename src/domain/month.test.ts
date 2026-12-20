import { describe, expect, it } from 'vitest'
import { owned } from '../../tests/wardrobes'
import { dayOffset } from './dates'
import { monthDays, monthOffset, monthSummary, moveDate } from './month'
import type { CalendarEntry } from './types'
import { saveLook, shift } from './wardrobe'

describe('Month view', () => {
  it('lays out civil days in a Monday week across DST, leap days and century boundaries', () => {
    const march = monthDays('2026-03-08')
    expect(march.offset).toBe(6)
    expect(march.dates).toHaveLength(31)
    expect(march.dates.at(-1)).toBe('2026-03-31')
    const dates = monthDays('2028-02-29')
    expect(dates.offset).toBe(1)
    expect(dates.dates).toHaveLength(29)
    expect(dates.dates[0]).toBe('2028-02-01')
    expect(monthDays('1900-02-01').dates).toHaveLength(28)
    expect(monthDays('2000-02-01').dates).toHaveLength(29)
    expect(monthDays('0001-01-01').offset).toBe(0)
    expect(monthDays('9999-12-31').dates).toHaveLength(31)
  })
  it('keeps the closest valid date when moving between months or years and stops at supported edges', () => {
    expect(monthOffset('2028-01-31', 1)).toBe('2028-02-29')
    expect(monthOffset('2028-02-29', -12)).toBe('2027-02-28')
    expect(monthOffset('2026-01-15', -1)).toBe('2025-12-15')
    expect(monthOffset('2026-12-31', 2)).toBe('2027-02-28')
    expect(monthOffset('0001-01-21', -1)).toBe('0001-01-21')
    expect(monthOffset('9999-12-02', 1)).toBe('9999-12-02')
  })
  it('supports keyboard navigation across year boundaries and weeks with no invalid keys', () => {
    const first = '2027-01-01'
    expect(moveDate(first, 'ArrowLeft')).toBe('2026-12-31')
    expect(moveDate(first, 'ArrowRight')).toBe('2027-01-02')
    expect(moveDate(first, 'ArrowUp')).toBe('2026-12-25')
    expect(moveDate(first, 'ArrowDown')).toBe('2027-01-08')
    expect(moveDate(first, 'Home')).toBe('2026-12-28')
    expect(moveDate(first, 'End')).toBe('2027-01-03')
    expect(moveDate(first, 'PageUp')).toBe('2026-12-01')
    expect(moveDate(first, 'PageDown', true)).toBe('2028-01-01')
    expect(moveDate('9999-12-31', 'End')).toBe('9999-12-31')
    expect(moveDate('0001-01-01', 'ArrowLeft')).toBe('0001-01-01')
    expect(moveDate(first, 'Tab')).toBeUndefined()
  })
  it('counts each confirmed day and each distinct worn piece once without counting later travel dates or plans', () => {
    const today = '2026-12-20'
    const look = saveLook(owned).saved[0]
    const other = saveLook(shift(owned, 'top', 1)).saved[0]
    const dates: CalendarEntry[] = [
      { date: today, status: 'worn', look },
      { date: dayOffset(today, -1), status: 'worn', look },
      { date: dayOffset(today, 1), status: 'planned', look: other },
      { date: dayOffset(today, 2), status: 'worn', look: other },
      { date: '2027-01-01', status: 'planned', look: other },
      { date: '2026-11-30', status: 'worn', look: other },
    ]
    const days = new Map(dates.map((entry) => [entry.date, entry]))
    expect(monthSummary(monthDays(today).dates, days, today)).toEqual({
      worn: 2,
      planned: 1,
      pieces: 4,
    })
    expect(monthSummary(monthDays(today).dates, days, '2026-12-24')).toEqual({
      worn: 3,
      planned: 1,
      pieces: 5,
    })
    expect(monthSummary(monthDays('2027-01-01').dates, days, today)).toEqual({
      worn: 0,
      planned: 1,
      pieces: 0,
    })
  })
})
