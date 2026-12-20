import { describe, expect, it } from 'vitest'
import { owned } from '../../tests/wardrobes'
import { calendarResults } from './calendarSearch'
import type { CalendarEntry, Look } from './types'
import { saveLook, shift } from './wardrobe'

const train: Look = {
  ...saveLook(owned, 'Café express').saved[0],
  preferences: { style: 'all', weather: 'all', season: 'winter', occasion: 'travel' },
}
const summit = saveLook(shift(owned, 'top', 1), 'Summit').saved[0]
const today = '2026-12-20'
const days: CalendarEntry[] = [
  { date: '2027-02-12', status: 'planned', look: train },
  { date: '2026-12-04', status: 'worn', look: train },
  { date: '2026-12-18', status: 'planned', look: summit },
  { date: '2026-12-21', status: 'planned', look: summit },
  { date: today, status: 'worn', look: train },
  { date: '2025-04-12', status: 'worn', look: train },
]
describe('Calendar search', () => {
  function find(query = '', status: 'all' | CalendarEntry['status'] = 'all') {
    return calendarResults(days, today, query, status).map((d) => d.date)
  }
  it('starts with today and previous days, then shows the nearest future plans and keeps repeated wears', () => {
    const order = [...days]
    expect(find()).toEqual([
      today,
      '2026-12-18',
      '2026-12-04',
      '2025-04-12',
      '2026-12-21',
      '2027-02-12',
    ])
    expect(find('', 'planned')).toEqual(['2026-12-21', '2027-02-12', '2026-12-18'])
    expect(find('cafe', 'worn')).toEqual([today, '2026-12-04', '2025-04-12'])
    expect(days).toEqual(order)
  })
  it('combines years, named months, weekdays, garment names, plans and bilingual terms', () => {
    expect(find('2026 december cafe winter 旅行 olive')).toEqual([today, '2026-12-04'])
    expect(find('friday 2026 december')).toEqual(['2026-12-18', '2026-12-04'])
    expect(find('summit winter')).toEqual([])
    expect(find('2026-12-04 外套')).toEqual([])
    expect(find('上衣 2026-12-04')).toEqual(['2026-12-04'])
    expect(find('sUmMIT 2026-12', 'planned')).toEqual(['2026-12-21', '2026-12-18'])
  })
  it('keeps day and month numbers separate from garment names and color digits', () => {
    const dated = ['2026-09-11', '2026-09-12', '2026-02-12', '2026-12-12', '2025-09-12'].map(
      (date) => ({
        ...days[0],
        date,
        look: { ...train, name: 'Day 12 · 2026' },
      }),
    )
    const results = (query: string) =>
      calendarResults(dated, today, query, 'all').map((day) => day.date)
    for (const query of [
      '12 September 2026',
      'olive 2026 sept 12',
      'Sep 12, 2026',
      '2026年9月12日上衣',
      '2026-9-12',
    ]) {
      expect(results(query), query).toEqual(['2026-09-12'])
    }
    expect(results('2月12日')).toEqual(['2026-02-12'])
    expect(results('day 12')).toHaveLength(5)
  })
  it('keeps an outfit name searchable when it includes a month without date numbers', () => {
    const dress = { ...days[0], look: { ...train, name: 'May concert' } }
    expect(calendarResults([dress], today, 'may concert', 'all')).toEqual([dress])
  })
  it('treats a full civil date or year and month as a unit, not separate numbers', () => {
    const name = 'Trip 2026 12 04'
    const day = { ...days[0], look: { ...train, name } }
    expect(calendarResults([day], today, '2026-12-04', 'all')).toEqual([])
    expect(calendarResults([day], today, '2026-12', 'all')).toEqual([])
    expect(calendarResults([day], today, '2027-02 Trip', 'all')).toEqual([day])
    expect(find('2026-04-12')).toEqual([])
    expect(find('2026-12-32')).toEqual([])
  })
})
