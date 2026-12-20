import { chooseWeek, dayOffset } from './dates'
import type { CalendarEntry } from './types'

function monthLength(year: number, month: number) {
  // setUTCFullYear also works for the four-digit dates before 0100.
  const date = new Date(0)
  date.setUTCFullYear(year, month, 0)
  return date.getUTCDate()
}

const number = (value: number) => String(value).padStart(2, '0')
export function monthDays(date: string) {
  const [year, month] = date.split('-').map(Number)
  const prefix = date.slice(0, 8)
  const dates = Array.from({ length: monthLength(year, month) }, (_, i) => prefix + number(i + 1))
  return { dates, offset: chooseWeek(dates[0]).indexOf(dates[0]) }
}

export function monthOffset(date: string, months: number) {
  const [year, month, day] = date.split('-').map(Number)
  const position = (year - 1) * 12 + month - 1 + months
  if (position < 0 || position >= 9999 * 12) return date
  const nextYear = Math.floor(position / 12) + 1
  const nextMonth = (position % 12) + 1
  const nextDay = Math.min(day, monthLength(nextYear, nextMonth))
  return `${String(nextYear).padStart(4, '0')}-${number(nextMonth)}-${number(nextDay)}`
}

export function moveDate(date: string, key: string, shift = false) {
  switch (key) {
    case 'ArrowLeft':
      return dayOffset(date, -1)
    case 'ArrowRight':
      return dayOffset(date, 1)
    case 'ArrowUp':
      return dayOffset(date, -7)
    case 'ArrowDown':
      return dayOffset(date, 7)
    case 'Home':
      return chooseWeek(date)[0]
    case 'End':
      return chooseWeek(date).at(-1)
    case 'PageUp':
      return monthOffset(date, shift ? -12 : -1)
    case 'PageDown':
      return monthOffset(date, shift ? 12 : 1)
  }
}

export function monthSummary(
  dates: string[],
  days: ReadonlyMap<string, CalendarEntry>,
  today: string,
) {
  const pieces = new Set<string>()
  let worn = 0,
    planned = 0
  for (const date of dates) {
    const entry = days.get(date)
    if (!entry) continue
    if (entry.status === 'planned') planned++
    else if (date <= today) {
      worn++
      for (const piece of entry.look.pieces) pieces.add(piece.id)
    }
  }
  return { worn, planned, pieces: pieces.size }
}
