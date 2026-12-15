import { describe, expect, it } from 'vitest'
import { parseSnapshot } from '../storage/schema'
import { canSuggest } from './advice'
import { initial } from './collection'
import { bestFit, shuffle } from './matching'
import { canCompareBases, coverage, lessWornOption, planConflict, planOutfits } from './plan'
import type { Piece, Preferences, Wardrobe } from './types'
import { currentPieces, putPiece, saveLook, wearLook } from './wardrobe'

const blue: Piece = {
  id: 'blue',
  name: 'Indigo shirt',
  category: 'top',
  tone: 'cool',
  style: 'smart',
  weather: 'cool',
  photo: null,
  colors: ['#102849'],
  occasions: ['work'],
  seasons: ['winter'],
}
const mist: Piece = {
  ...blue,
  id: 'mist',
  name: 'Mist skirt',
  category: 'bottom',
  colors: ['#e7f0ff'],
}
const ink: Piece = { ...mist, id: 'ink', name: 'Indigo jeans', colors: ['#1e3456'] }
const sport: Piece = { ...ink, id: 'sport', name: 'Track pants', occasions: ['active'] }
const loose: Piece = {
  ...ink,
  id: 'linen',
  name: 'Linen pants',
  occasions: undefined,
  seasons: undefined,
}
const warm: Piece = { ...ink, id: 'heat', name: 'Chinos', weather: 'warm', seasons: ['summer'] }
const dress: Piece = { ...mist, id: 'silk', name: 'Silk dress', category: 'dress' }
const coat: Piece = { ...blue, id: 'coat', name: 'Chore coat', occasions: ['everyday'] }
const shoes: Piece = {
  ...blue,
  id: 'shoes',
  name: 'Trainers',
  category: 'shoes',
  occasions: undefined,
}
const hat: Piece = { ...blue, id: 'hat', name: 'Cap', category: 'hat' }
const work: Preferences = { style: 'all', weather: 'cool', occasion: 'work', season: 'winter' }
function wardrobe(items: Piece[], preferences = work): Wardrobe {
  return { ...items.reduce(putPiece, initial), preferences }
}
describe('Planning an outfit around a piece', () => {
  it('respects weather before tags and prefers a tagged match to an untagged piece or a conflict', () => {
    const state = wardrobe([blue, mist, loose, sport, warm])
    expect(bestFit(state.closet, state).bottom).toBe(mist.id)
    expect(shuffle(state.closet, state).bottom).toBe(mist.id)
    const partial = wardrobe([blue, { ...sport, seasons: ['autumn'] }, loose, warm], {
      ...work,
      season: 'summer',
    })
    expect(bestFit(partial.closet, partial).bottom).toBe(loose.id)
    expect(canSuggest(partial, loose, sport)).toBe(false)
    expect(canSuggest(state, mist, loose)).toBe(false)
    expect(canSuggest(state, mist, warm)).toBe(false)
  })
  it('offers distinct alternatives with the chosen item fixed, leaving the real look and locks unchanged', () => {
    const state = wardrobe([blue, coat, mist, ink, warm, sport, shoes])
    const looks = planOutfits(state, work, coat)
    expect(looks.length).toBe(2)
    expect(new Set(looks.map((l) => l.outfit.bottom))).toEqual(new Set([mist.id, ink.id]))
    for (const look of looks) {
      expect(look.outfit.top).toBe(coat.id)
      expect(look.locks).toEqual([])
      expect(look.preferences).toEqual(work)
    }
    expect(state.outfit.bottom).toBe(sport.id)
    expect(planOutfits(state, work)[0].outfit.top).toBe(blue.id)
  })
  it('keeps a locked piece even if its tags conflict, including when the requested base changes', () => {
    const state: Wardrobe = { ...wardrobe([dress, blue, mist, sport, shoes]), locks: ['bottom'] }
    expect(planConflict(state, dress)).toMatch(/bottom/)
    expect(planConflict(state, mist)).toMatch(/bottom/)
    expect(planOutfits(state, work, dress)).toEqual([])
    expect(planOutfits(state, work, mist)).toEqual([])
    expect(planOutfits(state, work, sport)[0].outfit.bottom).toBe(sport.id)
    expect(planOutfits(state, work)[0].locks).toEqual(['bottom'])
    expect(planOutfits(state, work)[0].outfit.bottom).toBe(sport.id)
  })
  it('handles a dress, omitted hats and an explicit hat without introducing hidden pieces', () => {
    const state = wardrobe([dress, blue, mist, ink, shoes, hat])
    state.outfit.hat = null
    const aroundDress = planOutfits(state, work, dress)[0]
    expect(currentPieces(aroundDress)).toEqual([dress, shoes])
    const aroundSkirt = planOutfits(aroundDress, work, mist)[0]
    expect(currentPieces(aroundSkirt)).toEqual([blue, mist, shoes])
    expect(planOutfits(aroundDress, work, hat)[0].outfit.hat).toBe(hat.id)
    expect(planOutfits(aroundDress, work, { ...hat, id: 'stale' })).toEqual([])
  })
  it('adjusts the look to a chosen palette and persists the occasion with a saved look', () => {
    const state = wardrobe([blue, mist, ink])
    const soft = planOutfits(state, { ...work, palette: 'quiet' }, blue)[0]
    const bold = planOutfits(state, { ...work, palette: 'contrast' }, blue)[0]
    expect(soft.outfit.bottom).toBe(ink.id)
    expect(bold.outfit.bottom).toBe(mist.id)
    const saved = saveLook(bold)
    const { wardrobe: restored } = parseSnapshot({ revision: 1, wardrobe: saved })
    expect(restored.preferences).toEqual(bold.preferences)
    expect(wearLook(soft, restored.saved[0]).preferences).toEqual(bold.preferences)
    expect(() =>
      parseSnapshot({
        revision: 1,
        wardrobe: { ...saved, preferences: { ...work, season: 'bad' } },
      }),
    ).toThrow()
  })
  it('counts missing tags separately from an explicit mismatch', () => {
    expect(coverage([blue, shoes, sport], work)).toEqual([
      { tag: 'work', matches: 1, untagged: 1, other: 1 },
      { tag: 'winter', matches: 3, untagged: 0, other: 0 },
    ])
    expect(coverage([blue], initial.preferences)).toEqual([])
  })
})

describe('Less-worn pieces among the planner choices', () => {
  const state = wardrobe([blue, mist, ink, warm, sport, shoes])
  const looks = planOutfits(state, work, blue)
  const history = new Map([[ink.id, { count: 3, last: '2026-12-14' }]])
  it('only recommends an alternate with fewer recorded wears and leaves Best Fit alone', () => {
    expect(lessWornOption(looks, new Map())).toBeUndefined()
    const pick = lessWornOption(looks, history)
    expect(pick?.piece).toEqual(mist)
    expect(pick?.index).toEqual(1)
    expect(pick?.previous).toEqual(ink)
    expect(pick?.wear).toBeUndefined()
    expect(looks[0].outfit.bottom).toEqual(ink.id)
    expect(
      lessWornOption(looks, new Map([...history, [mist.id, { count: 3, last: '2026-11-12' }]])),
    ).toBeUndefined()
  })
  it('keeps locks, chosen pieces, occasion and temperature restrictions', () => {
    expect(
      lessWornOption(planOutfits({ ...state, locks: ['bottom'] }, work), history),
    ).toBeUndefined()
    expect(lessWornOption(planOutfits(state, work, ink), history)).toBeUndefined()
    expect(
      lessWornOption(planOutfits(wardrobe([blue, ink, warm, sport]), work), history),
    ).toBeUndefined()
    expect(lessWornOption([], history)).toBeUndefined()
  })
  it('uses count first, then last wear, leaving equally worn clothes in match order', () => {
    const sand = { ...mist, id: 'sand', name: 'Sand skirt', colors: ['#cebe93'] }
    const options = planOutfits(wardrobe([blue, ink, mist, sand]), work)
    const stats = new Map(history)
    stats.set(mist.id, { count: 1, last: '2026-12-01' })
    stats.set(sand.id, { count: 1, last: '2026-11-30' })
    expect(lessWornOption(options, stats)?.piece).toEqual(sand)
    stats.set(sand.id, { count: 2, last: '2026-11-30' })
    expect(lessWornOption(options, stats)?.piece).toEqual(mist)
  })
})

describe('Previewing dress and separates in one plan', () => {
  it('preserves an accessory, preferences and real pins without writing to the active look', () => {
    const winter = { ...dress, id: 'wool', name: 'Wool dress' }
    const state: Wardrobe = {
      ...wardrobe([winter, { ...dress, weather: 'warm' }, blue, mist, ink, shoes, hat]),
      locks: ['shoes'],
    }
    const before = structuredClone(state)
    expect(canCompareBases(state, hat)).toBe(true)
    const preview = planOutfits(state, work, hat, true)[0]
    expect(currentPieces(preview)).toEqual([hat, winter, shoes])
    expect(preview.locks).toEqual(['shoes'])
    expect(preview.preferences).toEqual(work)
    const back = planOutfits(preview, work, hat, false)[0]
    expect(back.outfit).toEqual(before.outfit)
    expect(state).toEqual(before)
  })
  it('never loses a fixed base, even when a lock arrives from another window', () => {
    const state = wardrobe([dress, blue, mist, ink, shoes])
    const locked: Wardrobe = { ...state, locks: ['bottom'] }
    expect(canCompareBases(locked)).toBe(false)
    expect(planOutfits(locked, work, undefined, true)[0].outfit.bottom).toBe(state.outfit.bottom)
    for (const anchor of [mist, dress, blue]) {
      expect(canCompareBases(state, anchor)).toBe(false)
      expect(planOutfits(state, work, anchor, anchor !== dress)[0].outfit[anchor.category]).toBe(
        anchor.id,
      )
    }
    expect(canCompareBases(wardrobe([blue, shoes, dress]))).toBe(false)
    expect(canCompareBases(wardrobe([mist, blue, shoes]))).toBe(false)
  })
})
