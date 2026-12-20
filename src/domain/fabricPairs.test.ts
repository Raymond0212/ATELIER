import { describe, expect, it } from 'vitest'
import { initial } from './collection'
import { fabricPairs, sampleSlots } from './fabricPairs'
import type { Piece, Wardrobe } from './types'
import { wheel } from './wheel'

const ink = wheel[8].hex
const shirt: Piece = {
  id: 'tee',
  name: 'White shirt',
  category: 'top',
  weather: 'mild',
  style: 'smart',
  tone: 'neutral',
  photo: null,
  colors: ['#fcfcfc'],
}
const jeans: Piece = { ...shirt, id: 'denim', category: 'bottom', name: 'Jeans', colors: [ink] }
const skirt: Piece = { ...jeans, id: 'orange', name: 'Skirt', colors: [wheel[2].hex] }
const silk: Piece = { ...shirt, id: 'silk', name: 'Slip', category: 'dress', colors: ['#bebdbd'] }
const hat: Piece = {
  ...shirt,
  id: 'hat',
  name: 'Baseball cap',
  category: 'hat',
  colors: ['#664433'],
}
const archive: Wardrobe = {
  ...initial,
  closet: [shirt, skirt, jeans, hat, silk],
  outfit: { ...initial.outfit, top: 'tee', bottom: 'denim' },
}

describe('Trying a swatch before adding a garment', () => {
  it('shows a real color companion for each palette and never creates or wears a sample', () => {
    const before = structuredClone(archive)
    const quiet = fabricPairs(archive, ink, 'top', 'quiet')
    const strong = fabricPairs(archive, ink, 'top', 'contrast')
    expect(quiet.map((item) => item.piece)).toEqual([jeans, skirt])
    expect(quiet[0].kind).toBe('tonal')
    expect(quiet[0].detail).toContain('Jeans')
    expect(quiet[0].detail).toContain('shade')
    expect(strong[0].piece).toBe(skirt)
    expect(strong[0].kind).toBe('complementary')
    expect(archive).toEqual(before)
  })
  it('accounts for prints and omits missing colors, archived pieces and opposite weather', () => {
    const print = { ...skirt, colors: ['#111111', ink], name: 'Plaid' }
    const closet = [
      print,
      { ...jeans, weather: 'cool' as const },
      { ...shirt, id: 'boot', category: 'shoes' as const, colors: undefined },
    ]
    const wardrobe: Wardrobe = {
      ...archive,
      closet,
      preferences: { ...initial.preferences, weather: 'warm' },
      archived: [hat],
    }
    const matches = fabricPairs(wardrobe, ink, 'top', 'quiet')
    expect(matches).toHaveLength(1)
    expect(matches[0].piece).toEqual(print)
    expect(matches[0].kind).toBe('echo')
    expect(matches[0].detail).toContain('accent')
  })
  it('keeps a locked bottom, never tries a dress over it and never replaces a locked top', () => {
    const pinned: Wardrobe = { ...archive, locks: ['bottom'] }
    expect(fabricPairs(pinned, ink, 'top', 'contrast').map((x) => x.piece.id)).toEqual([jeans.id])
    expect(sampleSlots(pinned)).not.toContain('dress')
    expect(fabricPairs(pinned, ink, 'dress', 'quiet')).toEqual([])
    expect(sampleSlots({ ...archive, locks: ['top'] })).toEqual(['outerwear', 'hat'])
    expect(fabricPairs({ ...archive, locks: ['top'] }, ink, 'top', 'quiet')).toEqual([])
    expect(fabricPairs({ ...archive, locks: ['hat', 'top'] }, ink, 'hat', 'quiet')).toEqual([])
  })
  it('chooses compatible real pieces for a dress or hat, not a second base', () => {
    const worn = { ...archive, outfit: { ...initial.outfit, hat: 'hat', dress: 'silk' } }
    expect(fabricPairs(worn, ink, 'dress', 'quiet').map((x) => x.piece)).toEqual([hat])
    expect(fabricPairs(worn, ink, 'hat', 'quiet').map((x) => x.piece)).toEqual([silk])
    expect(fabricPairs(initial, ink, 'hat', 'quiet')).toEqual([])
  })
})
