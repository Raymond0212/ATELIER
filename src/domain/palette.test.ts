import { describe, expect, it } from 'vitest'
import { matchNotes, suggestSwap } from './advice'
import { initial } from './collection'
import { bestFit, match } from './matching'
import { explainPalette, hueDistance, pairColorScore } from './palette'
import type { Piece, Preferences, Wardrobe } from './types'
import { currentPieces } from './wardrobe'

const navy: Piece = {
  id: 'navy',
  name: 'Ink knit',
  category: 'top',
  style: 'casual',
  weather: 'mild',
  tone: 'cool',
  photo: null,
  colors: ['#19335a'],
}
const denim: Piece = {
  ...navy,
  id: 'denim',
  name: 'Indigo denim',
  category: 'bottom',
  colors: ['#254979'],
}
const ice: Piece = { ...denim, id: 'ice', name: 'Ice chinos', colors: ['#cee1fd'] }
const pumpkin: Piece = {
  ...denim,
  id: 'pumpkin',
  name: 'Clay cords',
  tone: 'warm',
  colors: ['#d1772e'],
}
const teal: Piece = { ...denim, id: 'surf', name: 'Surf bottom', colors: ['#08797a'] }
const white: Piece = {
  ...denim,
  id: 'snow',
  name: 'Pale twill',
  colors: ['#ffffff'],
  tone: 'neutral',
}
const ash: Piece = { ...navy, id: 'ash', name: 'Ash tee', colors: ['#282828'], tone: 'neutral' }
const quiet: Preferences = { style: 'all', weather: 'all', palette: 'quiet' }
const bold: Preferences = { ...quiet, palette: 'contrast' }
const state: Wardrobe = {
  ...initial,
  closet: [navy, ice, denim],
  outfit: { ...initial.outfit, top: navy.id, bottom: ice.id },
  locks: ['top'],
  preferences: quiet,
}
describe('Color relationships', () => {
  it('explains the garment that was changed, even when a different pair scores higher', () => {
    const shoes: Piece = { ...white, id: 'sneakers', name: 'Snow sneakers', category: 'shoes' }
    const three = [navy, denim, shoes]
    expect(explainPalette(three, quiet)?.detail).not.toContain(shoes.name)
    expect(explainPalette(three, quiet, undefined, shoes)?.detail).toContain(shoes.name)
    expect(explainPalette([navy, denim], quiet, undefined, shoes)).toBeNull()
  })
  it('wraps hues and distinguishes neutral lightness from color-wheel relationships', () => {
    expect(hueDistance(359, 2)).toBe(3)
    expect(explainPalette([navy, denim], quiet)?.kind).toBe('tonal')
    expect(explainPalette([navy, teal], quiet)?.kind).toBe('analogous')
    expect(explainPalette([navy, pumpkin], bold)?.kind).toBe('complementary')
    expect(explainPalette([ash, white], quiet)?.kind).toBe('contrast')
    expect(explainPalette([navy, ice], bold)?.kind).toBe('contrast')
    expect(explainPalette([navy, ice], quiet)?.kind).toBe('tonal')
    expect(explainPalette([navy, { ...ice, colors: undefined }], quiet)).toBeNull()
    expect(explainPalette([{ ...navy, colors: ['#19335a', '#d1772e'] }], bold)).toBeNull()
  })
  it('weights main colors, notices a contrasting accent, and never attributes an invented swatch', () => {
    const stripe = { ...ash, colors: ['#282828', '#d1772e'] }
    expect(pairColorScore(stripe, denim, 'contrast')).toBeGreaterThan(
      pairColorScore(ash, denim, 'contrast') ?? 100,
    )
    expect(pairColorScore(stripe, denim, 'contrast')).toBe(
      pairColorScore(denim, stripe, 'contrast'),
    )
    const notes = matchNotes([stripe, denim], bold)
    expect(notes.color).toContain('Ash tee')
    expect(notes.color).toContain('Indigo denim')
    expect(notes.color).toMatch(/accent/i)
    expect(notes.color).toMatch(/opposite|complement/i)
  })
  it('changes the order of items with the same coarse tags and keeps the current garment locked', () => {
    expect(bestFit(state.closet, state).bottom).toBe('denim')
    expect(suggestSwap(state)?.piece.id).toBe('denim')
    const reversed = { ...state, preferences: bold, outfit: { ...state.outfit, bottom: 'denim' } }
    expect(suggestSwap(reversed)?.piece.id).toBe('ice')
    expect(bestFit(reversed.closet, reversed)).toEqual(state.outfit)
    expect(suggestSwap({ ...state, locks: ['top', 'bottom'] })).toBeNull()
    expect(bestFit(state.closet, { ...state, locks: ['bottom'] })).toEqual(state.outfit)
  })
  it('does not suggest a worse weather match for the sake of a color improvement', () => {
    const hot: Wardrobe = {
      ...state,
      closet: [navy, ice, { ...denim, weather: 'cool' }],
      preferences: { ...quiet, weather: 'warm' },
    }
    expect(suggestSwap(hot)).toBeNull()
    expect(bestFit(hot.closet, hot).bottom).toBe('ice')
  })
  it('uses all four selected pieces in its notes and keeps scores bounded and symmetric', () => {
    const pieces = [
      navy,
      ice,
      { ...pumpkin, category: 'hat' as const },
      { ...teal, category: 'shoes' as const },
    ]
    for (const preference of [quiet, bold]) {
      for (const first of pieces)
        for (const second of pieces) {
          const score = pairColorScore(first, second, preference.palette)
          expect(score).toBeGreaterThanOrEqual(0)
          expect(score).toBeLessThanOrEqual(100)
          expect(score).toBe(pairColorScore(second, first, preference.palette))
        }
      expect(match(pieces, preference)?.total).toBe(match([...pieces].reverse(), preference)?.total)
      const note = matchNotes(currentPieces(state), preference)
      expect(note.color).toContain(navy.name)
      expect(note.color).toContain(ice.name)
    }
  })
})
