import { locale } from '../i18n'
import type { CalendarEntry } from './types'

// A calendar key is the local civil day the wearer picked. Use UTC only
// for arithmetic on those keys, so DST and travel never move a saved date.
export function calendarDay(value = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${value.getFullYear()}-${two(value.getMonth() + 1)}-${two(value.getDate())}`
}

function civil(date: string) {
  return new Date(`${date}T12:00:00Z`)
}
export function validDay(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000')) return false
  const parsed = civil(date)
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === date
}
export function dayOffset(date: string, offset: number) {
  const day = civil(date)
  day.setUTCDate(day.getUTCDate() + offset)
  if (day.getUTCFullYear() < 1) return '0001-01-01'
  if (day.getUTCFullYear() > 9999) return '9999-12-31'
  return day.toISOString().slice(0, 10)
}
export function firstOpenDay(start: string, entries?: CalendarEntry[]) {
  const taken = new Set(entries?.map((entry) => entry.date))
  let day = start
  while (taken.has(day) && day < '9999-12-31') day = dayOffset(day, 1)
  return day
}

export function isWeekday(date: string) {
  const day = civil(date).getUTCDay()
  return day > 0 && day < 6
}

export function chooseWeek(date: string) {
  const index = (civil(date).getUTCDay() + 6) % 7
  return [...new Set(Array.from({ length: 7 }, (_, i) => dayOffset(date, i - index)))]
}
const formats = {
  dated: { day: 'numeric', month: 'short', year: 'numeric' },
  short: { day: 'numeric', month: 'short' },
  month: { month: 'long', year: 'numeric' },
  day: { weekday: 'short' },
  weekday: { weekday: 'long' },
  full: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
} as const

const formatters = new Map<string, Intl.DateTimeFormat>()
export function dateLabel(date: string, format: keyof typeof formats = 'short') {
  const language = locale()
  const key = `${language}:${format}`
  let formatter = formatters.get(key)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(language, {
      ...formats[format],
      timeZone: 'UTC',
      calendar: 'gregory',
    })
    formatters.set(key, formatter)
  }
  return formatter.format(civil(date))
}

export function dateRange(start: string, end: string) {
  return new Intl.DateTimeFormat(locale(), {
    ...formats.dated,
    timeZone: 'UTC',
    calendar: 'gregory',
  }).formatRange(civil(start), civil(end))
}

export function dayCount(start: string, end: string) {
  return 1 + (civil(end).getTime() - civil(start).getTime()) / 86400000
}
