import { describe, expect, it } from 'vitest'
import { parseSnapshot } from '../storage/schema'
import { canSuggest } from './advice'
import { initial } from './collection'
import { bestFit, shuffle } from './matching'
import { coverage, planConflict, planOutfits } from './plan'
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
