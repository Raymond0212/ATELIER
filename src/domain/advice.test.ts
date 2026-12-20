import { describe, expect, it } from 'vitest'
import { prototype as initial } from '../../tests/wardrobes'
import { matchNotes, rankSwaps, suggestSwap } from './advice'
import { bestFit, match } from './matching'
import { categories, type Wardrobe } from './types'
import { currentPieces } from './wardrobe'

describe('Match notes', () => {
  it('explains the actual combination rather than giving a fixed definition', () => {
    const notes = matchNotes(currentPieces(initial), initial.preferences)
    expect(notes.style).toMatch(/casual/i)
    expect(notes.style).toMatch(/smart/i)
    expect(notes.color).toMatch(/neutral/i)
    expect(notes.color).toMatch(/earth/i)
    expect(notes.weather).toMatch(/mild/i)
    expect(notes.weather).toMatch(/warm/i)
  })

  it('counts how many garments directly meet each explicit choice', () => {
    const notes = matchNotes(currentPieces(initial), { style: 'casual', weather: 'cool' })
    expect(notes.style).toMatch(/3 of 4.*casual/i)
    expect(notes.weather).toMatch(/none.*cool/i)
  })
})

describe('One-piece suggestion', () => {
  it('makes an actionable improvement while respecting locks', () => {
    const state = { ...initial, preferences: { style: 'street', weather: 'all' } as const }
    const original = match(currentPieces(state), state.preferences)
    const suggested = suggestSwap(state)
    expect(suggested?.piece.id).toBe('c3')
    expect(suggested?.total).toBeGreaterThan(original?.total ?? 0)
    const alternative = suggestSwap({ ...state, locks: ['top'] })
    expect(alternative?.piece.category).toBe('bottom')
    expect(alternative?.total).toBeGreaterThan(original?.total ?? 0)
    expect(suggestSwap({ ...state, locks: [...categories] })).toBeNull()
  })

  it('does not propose adding a hat or a swap that does not improve the displayed score', () => {
    const matching = { ...initial, outfit: bestFit(initial.closet, initial) }
    expect(suggestSwap(matching)).toBeNull()
    const omit = { ...initial, outfit: { ...initial.outfit, hat: null } }
    expect(suggestSwap({ ...omit, locks: ['top', 'bottom', 'shoes'] })).toBeNull()
  })
})

describe('Manual swaps', () => {
  it('orders alternatives by the resulting outfit, excluding the item being worn', () => {
    const state = { ...initial, preferences: { style: 'street', weather: 'all' } as const }
    const options = rankSwaps(state, 'top')
    expect(options.map(({ piece }) => piece.id).sort()).toEqual(['c2', 'c3', 'c4'])
    expect(options[0].piece.id).toBe('c3')
    expect(options[0]).toEqual(suggestSwap(state))
    for (const [index, { piece, total }] of options.entries()) {
      const changed = currentPieces(state).map((item) => (item.category === 'top' ? piece : item))
      expect(total).toBe(match(changed, state.preferences)?.total)
      expect(total).toBeLessThanOrEqual(options[index - 1]?.total ?? 100)
    }
  })

  it('can compare a deliberately locked row without changing that lock or making up a score', () => {
    const locked: Wardrobe = { ...initial, locks: ['top'] }
    expect(rankSwaps(locked, 'top')).toHaveLength(3)
    expect(locked.locks).toEqual(['top'])
    const single = {
      ...initial,
      outfit: { outerwear: null, hat: null, top: 'c1', bottom: null, dress: null, shoes: null },
    }
    expect(rankSwaps(single, 'top').every((option) => option.total === null)).toBe(true)
    expect(rankSwaps(single, 'hat')).toEqual([])
  })
})
