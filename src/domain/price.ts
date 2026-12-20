import { locale } from '../i18n'
import type { Wear } from './calendar'
import type { Piece } from './types'

export const currencies = [
  'AED',
  'AUD',
  'BRL',
  'CAD',
  'CHF',
  'CNY',
  'DKK',
  'EUR',
  'GBP',
  'HKD',
  'IDR',
  'INR',
  'JPY',
  'KRW',
  'MXN',
  'MYR',
  'NOK',
  'NZD',
  'PHP',
  'PLN',
  'SEK',
  'SGD',
  'THB',
  'TRY',
  'TWD',
  'USD',
  'VND',
  'ZAR',
] as const
export type Currency = (typeof currencies)[number]
export interface Price {
  currency: Currency
  minor: number
}

// The unit is part of the storage format. A locale change must never
// reinterpret a stored amount. Leave headroom for integer arithmetic.
export const maxMinor = 999_999_999_999
export function wholeUnits(currency: Currency) {
  return currency === 'JPY' || currency === 'KRW' || currency === 'VND'
}

export function editAmount(price?: Price) {
  if (!price) return ''
  if (wholeUnits(price.currency)) return String(price.minor)
  const padded = String(price.minor).padStart(3, '0')
  return `${padded.slice(0, -2)}.${padded.slice(-2)}`
}

// A blank field clears the price, while an invalid entry blocks the save.
// Parse decimal digits directly. Never round a typed price or accept grouping.
export function parsePrice(text: string, currency: Currency): Price | null | undefined {
  const value = text.normalize('NFKC').trim()
  if (!value) return
  const whole = wholeUnits(currency)
  if (!(whole ? /^\d+$/ : /^(?:\d+(?:[.,]\d{0,2})?|[.,]\d{1,2})$/).test(value)) return null
  const [units, fraction = ''] = value.split(/[.,]/)
  const minor = Number(whole ? units : units + fraction.padEnd(2, '0'))
  return Number.isSafeInteger(minor) && minor <= maxMinor ? { currency, minor } : null
}

const formats = new Map<string, Intl.NumberFormat>()
export function formatMoney({ currency, minor }: Price) {
  const language = locale()
  const key = `${language}:${currency}`
  let format = formats.get(key)
  const digits = wholeUnits(currency) ? 0 : 2
  if (!format) {
    format = new Intl.NumberFormat(language, {
      style: 'currency',
      currency,
      currencyDisplay: 'code',
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    })
    formats.set(key, format)
  }
  return format.format(minor / (digits ? 100 : 1))
}

// There is no exchange-rate service. Compare numeric costs only within
// a currency, starting each group with purchases still awaiting a wear.
export function rankCosts(pieces: Piece[], history: ReadonlyMap<string, Wear>) {
  const priced = pieces.filter((piece): piece is Piece & { price: Price } => !!piece.price)
  return priced.sort((a, b) => {
    const currency = a.price.currency.localeCompare(b.price.currency)
    if (currency) return currency
    const left = history.get(a.id)?.count
    const right = history.get(b.id)?.count
    if (!left || !right) return Number(!!left) - Number(!!right) || b.price.minor - a.price.minor
    return b.price.minor / right - a.price.minor / left
  })
}

export function costPerWear(price: Price, wears: number) {
  if (!Number.isSafeInteger(wears) || wears <= 0) return
  const minor = Math.round(price.minor / wears)
  if (price.minor && !minor) return `< ${formatMoney({ ...price, minor: 1 })}`
  return formatMoney({ ...price, minor })
}
