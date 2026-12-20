import { languageCodes, languages } from '../i18n'
import { daySearch } from './search'
import type { CalendarEntry } from './types'

export type CalendarFilter = 'all' | CalendarEntry['status']

// Include both the full name and abbreviations such as Sep and Sept.
// Dates in either supported language work after a language switch.
const months = new Map<string, number>()
for (const code of languageCodes) {
  for (const month of ['long', 'short'] as const) {
    const format = new Intl.DateTimeFormat(languages[code].locale, {
      month,
      timeZone: 'UTC',
      calendar: 'gregory',
    })
    for (let i = 0; i < 12; i++) {
      const name = format.format(new Date(Date.UTC(2024, i, 1))).toLowerCase()
      months.set(name, i + 1)
      if (/^[a-z]{4,}$/.test(name)) months.set(name.slice(0, 3), i + 1)
    }
  }
}

function matchQuery(query: string) {
  // A named month turns standalone numbers into date parts. Otherwise
  // numbers remain searchable in names such as "Day 12".
  const parts: [start: number, end: number, value: number][] = []
  const yearPart = (n: number) => parts.push([0, 4, n])
  const monthPart = (n: number) => parts.push([5, 7, n])
  const dayPart = (n: number) => parts.push([8, 10, n])
  const rest = query
    .toLowerCase()
    .replace(/\b(\d{4})-(\d{1,2})(?:-(\d{1,2}))?\b/g, (_, year, month, day) => {
      yearPart(Number(year))
      monthPart(Number(month))
      if (day) dayPart(Number(day))
      return ' '
    })
    .replace(/(\d{1,4})(年|月|日)/g, (_, n, key) => {
      if (key === '年') yearPart(Number(n))
      else if (key === '月') monthPart(Number(n))
      else dayPart(Number(n))
      return ' '
    })
  const terms = rest.split(/[\s,，、·]+/)
  const named =
    terms.some((word) => months.has(word)) && terms.some((word) => /^\d{1,4}$/.test(word))
  const text = terms
    .filter((word) => {
      if (!named) return true
      const month = months.get(word)
      if (month) monthPart(month)
      else if (/^\d{4}$/.test(word)) yearPart(Number(word))
      else if (/^\d{1,2}$/.test(word)) dayPart(Number(word))
      else return true
      return false
    })
    .join(' ')
  const matches = daySearch(text)
  return (entry: CalendarEntry) =>
    parts.every(([start, end, n]) => Number(entry.date.slice(start, end)) === n) && matches(entry)
}

export function calendarResults(
  days: readonly CalendarEntry[],
  today: string,
  query: string,
  status: CalendarFilter,
) {
  const matches = matchQuery(query)
  const recent: CalendarEntry[] = []
  const upcoming: CalendarEntry[] = []
  for (const day of days) {
    if ((status !== 'all' && day.status !== status) || !matches(day)) continue
    if (day.date > today || (day.date === today && status === 'planned')) upcoming.push(day)
    else recent.push(day)
  }
  recent.sort((a, b) => b.date.localeCompare(a.date))
  upcoming.sort((a, b) => a.date.localeCompare(b.date))
  // Plans start with the next relevant day. A lapsed plan is still available.
  return status === 'planned' ? upcoming.concat(recent) : recent.concat(upcoming)
}
