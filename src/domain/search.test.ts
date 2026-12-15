import { describe, expect, it } from 'vitest'
import { prototype as initial } from '../../tests/wardrobes'
import { closetResults, defaultFilter, lookSearch, pieceSearch, reveal } from './search'
import type { Piece } from './types'

describe('Closet search', () => {
  const linen = { ...initial.closet[0], name: 'Écru – Lin côtelé', category: 'top' as const }
  it('matches out-of-order words, accented names and plural category names', () => {
    expect(pieceSearch('  TOPS   coteLE  ecru ')(linen)).toBe(true)
    expect(pieceSearch('Écru')(linen)).toBe(true)
    expect(pieceSearch('ecru shoes')(linen)).toBe(false)
  })
  it('combines garment name and style, weather and tone without requiring separators', () => {
    const matching = initial.closet.filter(pieceSearch('mild–earth casual olive'))
    expect(matching.map((piece) => piece.id)).toEqual(['c1'])
    expect(initial.closet.filter(pieceSearch('    '))).toEqual(initial.closet)
    expect(pieceSearch('シャツ')({ ...linen, name: '白いシャツ' })).toBe(true)
  })
})

describe('personal filters', () => {
  const ink: Piece = {
    ...initial.closet[0],
    id: 'ink',
    name: 'Indigo checks',
    category: 'top',
    colors: ['#1b2f54', '#bd2d32'],
    seasons: ['spring', 'summer'],
    occasions: ['travel'],
  }
  const red: Piece = {
    ...ink,
    id: 'red',
    name: 'Ávalon',
    colors: ['#ce292c'],
    seasons: ['spring'],
    occasions: ['formal'],
  }
  const plain: Piece = { ...initial.closet[1], name: 'Classic tan', category: 'hat' }
  const closet = [ink, plain, red]
  it('finds a main or accent by name, color family, or hex, alongside tags', () => {
    for (const query of ['navy', 'blue', 'red', 'indigo #BD2D32', 'summer travel'])
      expect(pieceSearch(query)(ink)).toBe(true)
    expect(closetResults(closet, { ...defaultFilter, color: 'red' })).toEqual([ink, red])
    expect(
      closetResults(closet, {
        ...defaultFilter,
        color: 'red',
        season: 'summer',
        occasion: 'travel',
      }),
    ).toEqual([ink])
    expect(
      closetResults(closet, { ...defaultFilter, category: 'hat', occasion: 'travel' }),
    ).toEqual([])
    expect(closetResults(closet, { ...defaultFilter, query: 'Avalon', season: 'summer' })).toEqual(
      [],
    )
  })
  it('filters by a close shade in a print or main fabric regardless of family or case', () => {
    const close = { ...red, colors: ['#bf2d36'] }
    const light = { ...ink, colors: ['#e4ecff'] }
    const filter = { ...defaultFilter, near: '#BD2D32' }
    expect(closetResults([plain, ink, light, close], filter)).toEqual([ink, close])
    expect(closetResults([plain, ink, light, close], { ...filter, occasion: 'formal' })).toEqual([
      close,
    ])
    expect(reveal(filter, close)).toEqual(filter)
    expect(reveal(filter, light).near).toBeUndefined()
    const charcoal = { ...red, colors: ['#242424'] }
    const mutedBlue = { ...ink, colors: ['#1e2536'] }
    expect(closetResults([charcoal, mutedBlue], { ...filter, near: '#242424' })).toHaveLength(2)
  })
  it('finds deep pink prints under pink while a wine-colored base stays under red', () => {
    const dress: Piece = {
      ...ink,
      name: 'Garden dress',
      category: 'dress',
      colors: ['#660a3d', '#b12375'],
    }
    for (const query of ['pink', 'magenta', 'burgundy', 'red', '#b12375']) {
      expect(pieceSearch(query)(dress), query).toBe(true)
    }
    expect(closetResults([ink, dress, red], { ...defaultFilter, color: 'pink' })).toEqual([dress])
    expect(pieceSearch('magenta')({ ...dress, colors: ['#ff00ff'] })).toBe(true)
    expect(pieceSearch('pink')({ ...dress, colors: ['#dc143c'] })).toBe(false)
  })

  it('matches words across a saved name, plan, accent, and different pieces', () => {
    const look = {
      id: '1',
      name: 'Café terrace',
      pieces: [plain, ink],
      created: 100,
      preferences: { style: 'all', weather: 'all', occasion: 'work', season: 'winter' },
    } as const
    const entry = { ...look, pieces: [...look.pieces] }
    for (const term of [
      'cafe   winter red tan',
      'Winter Work',
      'work · winter',
      'travel indigo',
      '',
    ]) {
      expect(lookSearch(term)(entry), term).toBe(true)
    }
    expect(lookSearch('indigo evening')(entry)).toBe(false)
    expect(
      lookSearch('winter')({ ...entry, preferences: { style: 'smart', weather: 'all' } }),
    ).toBe(false)
  })
  it('sorts main colors together and untagged pieces last, without changing swipe order', () => {
    expect(closetResults(closet, { ...defaultFilter, sort: 'name' })).toEqual([red, plain, ink])
    expect(closetResults(closet, { ...defaultFilter, sort: 'color' })).toEqual([red, ink, plain])
    expect(closetResults(closet, { ...defaultFilter, sort: 'oldest' })).toEqual([red, plain, ink])
    expect(closet).toEqual([ink, plain, red])
  })
  it('after saving, preserves filters where possible and removes just those hiding the result', () => {
    const before = {
      ...defaultFilter,
      query: 'red',
      color: 'blue',
      season: 'spring',
      occasion: 'travel',
      sort: 'name',
    } as const
    expect(reveal(before, red)).toEqual({
      ...defaultFilter,
      query: 'red',
      season: 'spring',
      sort: 'name',
    })
    expect(reveal(before, ink)).toEqual(before)
  })
})
