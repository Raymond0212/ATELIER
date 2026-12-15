import { describe, expect, it } from 'vitest'
import { initial } from './collection'
import { findingSamples } from './harmony'
import { applyPairing, guidePairings, sampleId, styleColors } from './pairings'
import type { Piece, Wardrobe } from './types'
import { wheel } from './wheel'

function garment(id: string, category: Piece['category'], ...stops: number[]): Piece {
  return {
    id,
    name: id,
    category,
    photo: null,
    style: 'casual',
    tone: 'cool',
    weather: 'mild',
    colors: stops.map((i) => wheel[i].hex),
  }
}
const blue = garment('denim', 'top', 8)
const dark = { ...garment('dark', 'bottom', 8), colors: ['#193354'] }
const orange = garment('orange', 'bottom', 2)
const boots = garment('red boots', 'shoes', 0)
const yellow = garment('yellow', 'bottom', 4)
const teal = garment('teal', 'bottom', 7)
const hat = garment('hat', 'hat', 2)
const base: Wardrobe = {
  ...initial,
  closet: [blue, dark, orange, boots, yellow, teal, hat],
  outfit: { ...initial.outfit, top: blue.id, bottom: dark.id, shoes: boots.id },
  locks: ['top'],
}
const colors = styleColors(base)
const origin = colors.find((s) => s.piece === blue)
if (!origin) throw new Error('Missing denim')
const anchor = sampleId(origin)
describe('Applying a color principle with clothes the wearer actually owns', () => {
  it('can isolate a pairing, change just one item and keep locks and preferences', () => {
    const ideas = guidePairings(base, 'complementary', anchor)
    expect(ideas).toHaveLength(1)
    expect(ideas[0].changes.map((p) => p.id)).toEqual([orange.id])
    const next = applyPairing(base, ideas[0])
    expect(next.outfit).toEqual({ ...base.outfit, bottom: orange.id })
    expect(next.locks).toEqual(['top'])
    expect(next.closet).toEqual(base.closet)
    expect(next.preferences).toEqual(base.preferences)
    expect(guidePairings(next, 'complementary')[0].changes).toEqual([])
    expect(guidePairings(base, 'analogous', anchor)[0].changes).toEqual([teal])
  })
  it('finds the missing third color and supports any corner as the starting piece', () => {
    for (const p of [blue, yellow, boots]) {
      const sample = colors.find((s) => s.piece === p)
      if (!sample) throw new Error('Missing reference')
      const idea = guidePairings(base, 'triadic', sampleId(sample))[0]
      expect(idea.changes).toEqual([yellow])
      expect(
        findingSamples(idea.finding)
          .map((s) => s.piece.id)
          .sort(),
      ).toEqual(['denim', 'red boots', 'yellow'])
    }
    const gold = garment('honey', 'shoes', 3),
      redOrange = garment('rust', 'bottom', 1)
    const state = { ...base, closet: [...base.closet, gold, redOrange] }
    for (const sample of styleColors(state).filter((s) =>
      [blue, gold, redOrange].includes(s.piece),
    )) {
      const idea = guidePairings(state, 'split', sampleId(sample))[0]
      expect(idea.changes.map((p) => p.id).sort()).toEqual(['honey', 'rust'])
      expect(applyPairing(state, idea).outfit).toEqual({
        ...state.outfit,
        bottom: 'rust',
        shoes: 'honey',
      })
    }
  })
  it('does not select an archived, hidden, locked-out or weather-incompatible piece', () => {
    const sunny = { ...orange, weather: 'warm' as const }
    const rainy = {
      ...base,
      closet: base.closet.map((p) => (p === orange ? sunny : p)),
      preferences: { ...base.preferences, weather: 'cool' as const },
    }
    for (const state of [
      rainy,
      { ...base, closet: base.closet.filter((p) => p !== orange), archived: [orange] },
      { ...base, locks: ['bottom' as const, 'top' as const] },
    ]) {
      expect(guidePairings(state, 'complementary', anchor)).toEqual([])
      expect(
        styleColors(state).some((s) => s.piece.id === orange.id || s.piece.id === hat.id),
      ).toBe(false)
    }
  })
  it('deduplicates choices and rejects a stale proposal after a lock or garment change', () => {
    const idea = guidePairings(base, 'complementary', anchor)[0]
    const locked = { ...base, locks: ['bottom'] as Wardrobe['locks'] }
    const changed = {
      ...base,
      closet: base.closet.map((p) => (p === orange ? { ...p, colors: ['#333333'] } : p)),
    }
    expect(applyPairing(locked, idea)).toBe(locked)
    expect(applyPairing(changed, idea)).toBe(changed)
    expect(guidePairings(base, 'tonal').filter((idea) => !idea.changes.length)).toHaveLength(1)
    expect(guidePairings(base, 'analogous', 'removed')).toEqual([])
    expect(guidePairings(initial, 'triadic')).toEqual([])
  })
  it('can start from an accent and never matches two alternatives for the same body slot', () => {
    const stripe = garment('stripe', 'top', 8, 2)
    const state = {
      ...base,
      outfit: { ...base.outfit, top: stripe.id },
      closet: [stripe, orange, boots, dark],
    }
    const accent = styleColors(state).find((s) => s.accent)
    if (!accent) throw new Error('Missing accent')
    const result = guidePairings(state, 'echo', sampleId(accent))
    expect(result[0].changes).toEqual([orange])
    expect(result[0].finding.first.accent).toBe(true)
    expect(guidePairings({ ...state, closet: [stripe, blue] }, 'complementary')).toHaveLength(0)
  })
})
