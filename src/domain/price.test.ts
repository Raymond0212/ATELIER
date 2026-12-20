import { describe, expect, it } from 'vitest'
import { owned } from '../../tests/wardrobes'
import { samePiece } from './identity'
import { costPerWear, editAmount, formatMoney, parsePrice, rankCosts } from './price'

describe('Purchase prices', () => {
  it('stores exact minor units and distinguishes a free piece, no price and invalid input', () => {
    expect(parsePrice(' 19.90 ', 'SGD')).toEqual({ currency: 'SGD', minor: 1990 })
    expect(parsePrice('0.29', 'USD')?.minor).toBe(29)
    expect(parsePrice('０．２９', 'CNY')?.minor).toBe(29)
    expect(parsePrice('.5', 'EUR')?.minor).toBe(50)
    expect(parsePrice('10,05', 'EUR')?.minor).toBe(1005)
    expect(parsePrice('0', 'JPY')).toEqual({ currency: 'JPY', minor: 0 })
    expect(parsePrice('   ', 'GBP')).toBeUndefined()
    for (const text of [
      '-2',
      '1,000',
      '34.123',
      '+.5',
      '14.5.0',
      '0xFF',
      'NaN',
      'Infinity',
      '1e3',
      '1 000',
      '12345678912345',
      '.',
    ]) {
      expect(parsePrice(text, 'USD'), text).toBeNull()
    }
    expect(parsePrice('14.1', 'JPY')).toBeNull()
    expect(parsePrice('50', 'KRW')?.minor).toBe(50)
  })
  it('round trips editable amounts, rounds only for display and never divides by zero', () => {
    const price = { currency: 'CNY' as const, minor: 1000 }
    expect(parsePrice(editAmount(price), price.currency)).toEqual(price)
    expect(editAmount({ currency: 'JPY', minor: 3500 })).toBe('3500')
    expect(editAmount()).toBe('')
    expect(formatMoney(price)).toMatch(/CNY\s*10\.00/)
    expect(costPerWear(price, 3)).toMatch(/CNY\s*3\.33/)
    expect(costPerWear({ currency: 'JPY', minor: 5 }, 2)).toMatch(/JPY\s*3$/)
    expect(costPerWear({ ...price, minor: 0 }, 1)).toMatch(/CNY\s*0\.00/)
    expect(costPerWear({ ...price, minor: 1 }, 3)).toMatch(/<\s*CNY\s*0\.01/)
    expect(costPerWear(price, 0)).toBeUndefined()
  })
  it('groups by currency, ranks by lifetime cost and keeps unworn purchases distinct', () => {
    const pieces = owned.closet.slice(0, 5).map((p, i) => ({
      ...p,
      price:
        i === 4
          ? undefined
          : {
              currency: i === 2 ? ('JPY' as const) : ('CNY' as const),
              minor: [200, 390, 99999, 100, 0][i],
            },
    }))
    const wears = new Map(
      pieces.slice(0, 3).map((p, i) => [p.id, { count: i + 1, last: '2026-12-01' }]),
    )
    expect(rankCosts(pieces, wears).map((p) => p.id)).toEqual([
      'owned-c2',
      'owned-h1',
      'owned-h2',
      'owned-c1',
    ])
  })
  it('compares price as part of the piece when checking stale edits', () => {
    const piece = owned.closet[0]
    const priced = { ...piece, price: { currency: 'SGD' as const, minor: 3990 } }
    expect(samePiece(piece, priced)).toBe(false)
    expect(samePiece(priced, { ...priced, price: { ...priced.price } })).toBe(true)
    expect(samePiece(priced, { ...priced, price: { ...priced.price, currency: 'CNY' } })).toBe(
      false,
    )
  })
})
