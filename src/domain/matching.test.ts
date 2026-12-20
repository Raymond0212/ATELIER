import { describe, expect, it } from 'vitest'
import { prototype as starter } from '../../tests/wardrobes'
import { bestFit, match, shuffle } from './matching'
import { separateRows } from './outfit'
import { climates, type Piece, type Preferences, type Selection, styles } from './types'
import { currentPieces } from './wardrobe'

const base: Piece = {
  id: 'a',
  name: 'Cream polo',
  category: 'top',
  style: 'smart',
  weather: 'mild',
  tone: 'neutral',
  photo: null,
}
const bottom: Piece = { ...base, id: 'b', name: 'Chinos', category: 'bottom', tone: 'earth' }
const street: Piece = {
  ...base,
  id: 'c',
  name: 'Heavy tee',
  style: 'street',
  weather: 'warm',
  tone: 'warm',
}
const denim: Piece = {
  ...bottom,
  id: 'd',
  name: 'Jeans',
  style: 'street',
  weather: 'warm',
  tone: 'neutral',
}
const hat: Piece = {
  ...base,
  id: 'e',
  name: 'Knit hat',
  category: 'hat',
  weather: 'cool',
  tone: 'cool',
}
const shoes: Piece = { ...base, id: 'f', name: 'Oxfords', category: 'shoes', tone: 'neutral' }
const any: Preferences = { style: 'all', weather: 'all' }
const target: Preferences = { style: 'smart', weather: 'mild' }
const closet = [street, denim, hat, shoes, base, bottom]
const initial: Selection = {
  outfit: { outerwear: null, hat: 'e', top: 'c', bottom: 'd', dress: null, shoes: 'f' },
  locks: [],
  preferences: target,
}

describe('Match quality', () => {
  it('does not invent compatibility for an empty or one-piece outfit', () => {
    expect(match([], any)).toBeNull()
    expect(match([base], any)).toBeNull()
  })
  it('reports the three components and prioritizes the requested style and climate', () => {
    const pair = [base, bottom]
    expect(match(pair, target)).toMatchObject({ style: 100, color: 100, weather: 100, total: 100 })
    const contrast = match(pair, { style: 'street', weather: 'cool' })
    expect(contrast?.style).toBeLessThan(50)
    expect(contrast?.weather).toBeLessThan(100)
    expect(contrast?.color).toBe(100)
    expect(contrast?.total).toBeLessThan(80)
  })
  it('checks compatibility between garments even with no preferences', () => {
    const harmonious = match([base, bottom], any)
    const clash = match([street, hat], any)
    expect(harmonious?.style).toBeGreaterThan(clash?.style ?? 100)
    expect(harmonious?.color).toBeGreaterThan(clash?.color ?? 100)
    expect(harmonious?.weather).toBeGreaterThan(clash?.weather ?? 100)
  })
})
describe('Best Fit', () => {
  it('gives explicit style and weather choices a visible effect on the starter closet', () => {
    for (const weather of ['all', ...climates] as const) {
      const streetLook = bestFit(starter.closet, {
        ...starter,
        preferences: { style: 'street', weather },
      })
      expect(streetLook.top, `Street in ${weather} weather`).toBe(weather === 'cool' ? 'c1' : 'c3')
    }
    expect(
      bestFit(starter.closet, {
        ...starter,
        preferences: { style: 'street', weather: 'all' },
      }).bottom,
    ).toBe('p2')
    expect(
      bestFit(starter.closet, {
        ...starter,
        preferences: { style: 'smart', weather: 'cool' },
      }).top,
    ).toBe('c4')
  })
  it('can choose a single garment by preference without claiming an outfit score', () => {
    expect(bestFit([street, base], initial).top).toBe('a')
  })
  it('agrees with an exhaustive comparison for every starter preference and lock', () => {
    for (const style of ['all', ...styles] as const) {
      for (const weather of ['all', ...climates] as const) {
        const preferences = { style, weather }
        const looks = separateRows.reduce<Piece[][]>(
          (combos, slot) =>
            combos.flatMap((combo) =>
              starter.closet.filter((p) => p.category === slot).map((p) => [...combo, p]),
            ),
          [[]],
        )
        for (const locked of [null, ...separateRows]) {
          // Every starter category has a mild option, so unpinned rows
          // must never use the opposite temperature in this fixture.
          const opposite = weather === 'cool' ? 'warm' : weather === 'warm' ? 'cool' : null
          const eligible = looks.filter((pieces) =>
            pieces.every((piece) =>
              piece.category === locked
                ? piece.id === starter.outfit[locked]
                : piece.weather !== opposite,
            ),
          )
          const best = Math.max(...eligible.map((pieces) => match(pieces, preferences)?.total ?? 0))
          const outfit = bestFit(starter.closet, {
            ...starter,
            preferences,
            locks: locked ? [locked] : [],
          })
          const actual = match(currentPieces({ ...starter, outfit }), preferences)
          expect(actual?.total).toBe(best)
          if (locked) expect(outfit[locked]).toBe(starter.outfit[locked])
        }
      }
    }
  })
  it('selects matching pieces across all categories and respects locked rows', () => {
    expect(bestFit(closet, initial)).toEqual({
      outerwear: null,
      hat: 'e',
      top: 'a',
      bottom: 'b',
      dress: null,
      shoes: 'f',
    })
    expect(bestFit(closet, { ...initial, locks: ['top'] })).toEqual({
      outerwear: null,
      hat: 'e',
      top: 'c',
      bottom: 'b',
      dress: null,
      shoes: 'f',
    })
    expect(initial.outfit.top).toBe('c')
  })
  it('matches the remaining rows even without hats or shoes', () => {
    const underfilled = [street, denim, base, bottom]
    expect(bestFit(underfilled, initial)).toEqual({
      outerwear: null,
      hat: null,
      top: 'a',
      bottom: 'b',
      dress: null,
      shoes: null,
    })
    expect(bestFit([], initial)).toEqual({
      outerwear: null,
      hat: null,
      top: null,
      bottom: null,
      dress: null,
      shoes: null,
    })
  })
  it('prefers the current item over an identical alternative', () => {
    const other = { ...base, id: 'another', name: 'White polo' }
    const selected = { ...initial, outfit: { ...initial.outfit, top: 'a' } }
    expect(bestFit([other, ...closet], selected).top).toBe('a')
  })
  it('finds the best piece even at the end of a large collection', () => {
    const tees = Array.from({ length: 2500 }, (_, i) => ({ ...street, id: `tee-${i}` }))
    expect(bestFit([...tees, ...closet], initial).top).toBe('a')
  })
})
describe('Shuffle', () => {
  it('keeps an omitted hat off during shuffle and matching', () => {
    const withoutHat = { ...initial, outfit: { ...initial.outfit, hat: null } }
    expect(shuffle(closet, withoutHat, () => 0).hat).toBeNull()
    expect(bestFit(closet, withoutHat).hat).toBeNull()
  })
  it('changes something whenever possible without moving pinned rows', () => {
    const pinned: Selection = { ...initial, locks: ['bottom', 'shoes', 'hat'] }
    expect(shuffle(closet, pinned, () => 0)).toEqual({
      outerwear: null,
      hat: 'e',
      top: 'a',
      bottom: 'd',
      dress: null,
      shoes: 'f',
    })
    expect(shuffle(closet, { ...pinned, locks: [...pinned.locks, 'top'] })).toEqual(initial.outfit)
  })
})

describe('Personal wardrobes', () => {
  it('skips an opposite-weather garment when a mild or suitable piece is available, unless locked', () => {
    const unsuitable = { ...base, weather: 'cool' as const, colors: ['#245081'] }
    const light = { ...street, weather: 'warm' as const, colors: ['#fffde5'] }
    const blue = { ...bottom, weather: 'warm' as const, colors: ['#245081'] }
    const pieces = [unsuitable, light, blue]
    const state: Selection = {
      ...initial,
      preferences: { style: 'smart', weather: 'warm' },
      outfit: { ...initial.outfit, top: light.id, bottom: blue.id, shoes: null, hat: null },
    }
    expect(bestFit(pieces, state).top).toBe(light.id)
    expect(shuffle(pieces, state, () => 0).top).toBe(light.id)
    expect(
      bestFit(pieces, { ...state, locks: ['top'], outfit: { ...state.outfit, top: unsuitable.id } })
        .top,
    ).toBe(unsuitable.id)
  })

  it('keeps the best current combination available among many distinct swatches', () => {
    const pieces = Array.from({ length: 220 }, (_, i) => ({
      ...base,
      id: `garment-${i}`,
      category: separateRows[i % separateRows.length],
      style: styles[i % 3],
      weather: climates[i % 3],
      colors: [`#${((i * 153463 + 71134) % 0x1000000).toString(16).padStart(6, '0')}`],
    }))
    const selection: Selection = {
      ...initial,
      outfit: {
        outerwear: null,
        hat: 'garment-0',
        top: 'garment-1',
        bottom: 'garment-2',
        dress: null,
        shoes: 'garment-3',
      },
      preferences: { ...any, palette: 'contrast' },
    }
    const score = (outfit: Selection['outfit']) =>
      match(
        pieces.filter((p) => outfit[p.category] === p.id),
        selection.preferences,
      )?.total ?? 0
    const next = bestFit(pieces, selection)
    expect(score(next)).toBeGreaterThanOrEqual(score(selection.outfit))
    expect(next).toEqual(bestFit(pieces, selection))
    for (const piece of pieces)
      expect(score({ ...next, [piece.category]: piece.id })).toBeLessThanOrEqual(score(next))
  })
})
