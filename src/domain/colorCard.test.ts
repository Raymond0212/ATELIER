import { describe, expect, it } from 'vitest'
import { initial } from './collection'
import { cardFabrics } from './colorCard'
import type { ColorProfile, Piece, Wardrobe } from './types'

const top: Piece = {
  id: 'tee',
  name: 'Cotton tee',
  category: 'top',
  colors: ['#eccab5', '#172837'],
  photo: null,
  style: 'casual',
  weather: 'warm',
  tone: 'warm',
}
const alternative: Piece = { ...top, id: 'navy', colors: ['#152236'], weather: 'cool' }
const hat: Piece = { ...top, id: 'cap', category: 'hat', colors: ['#414a47'] }
const dress: Piece = { ...top, id: 'dress', category: 'dress', colors: ['#52406e'] }
const bottom: Piece = { ...top, category: 'bottom', id: 'jeans', colors: ['#3e5956'] }
const state: Wardrobe = {
  ...initial,
  closet: [bottom, top, hat, alternative, dress],
  outfit: { ...initial.outfit, top: 'tee', bottom: 'jeans' },
}
const settings: ColorProfile = { swatch: '#d8ab90', effect: 'bold', warmth: 'any' }

describe('Portable color card', () => {
  it('sorts main fabric only, excludes bottoms and respects the neckline preference', () => {
    const strong = cardFabrics(state, settings)
    const soft = cardFabrics(state, { ...settings, effect: 'soft' })
    expect(strong[0]).toEqual(alternative)
    expect(soft[0]).toEqual(top)
    expect(strong).not.toContain(bottom)
    expect(strong).toContain(dress)
    expect(strong).toContain(hat)
  })

  it('keeps locks, dress exclusivity and climate in the suggestions', () => {
    expect(cardFabrics({ ...state, locks: ['top'] }, settings)).toEqual([top, hat])
    const mild = { ...state, preferences: { ...state.preferences, weather: 'warm' as const } }
    expect(cardFabrics(mild, settings)).not.toContain(alternative)
    expect(cardFabrics({ ...state, locks: ['bottom'] }, settings)).not.toContain(dress)
    expect(
      cardFabrics(
        { ...state, outfit: { ...initial.outfit, dress: dress.id }, locks: ['dress'] },
        settings,
      ),
    ).toEqual([dress, hat])
  })

  it('shows up to six distinct colors and never pulls an example into the wardrobe', () => {
    const colors = [
      '#152236',
      '#152237',
      '#F8F8F8',
      '#9a3844',
      '#ECCAB5',
      '#02A79B',
      '#365222',
      '#ef9a36',
      '#343B83',
      '#713966',
    ]
    const closet = colors.map((color, index) => ({ ...top, id: `top${index}`, colors: [color] }))
    const available = cardFabrics({ ...initial, closet }, settings)
    expect(available).toHaveLength(6)
    expect(
      available.some(
        (p) => p.colors?.[0] === '#152237' && available.some((q) => q.colors?.[0] === '#152236'),
      ),
    ).toBe(false)
    expect(cardFabrics(initial, settings)).toEqual([])
    expect(closet.map((p) => p.colors[0])).toEqual(colors)
  })
})
