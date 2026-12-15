import { describe, expect, it } from 'vitest'
import { wearStats } from './calendar'
import { initial } from './collection'
import { closetResults, defaultFilter } from './search'
import type { ColorProfile, Piece, Wardrobe } from './types'

const tee: Piece = {
  id: '1',
  name: 'Oat knit',
  category: 'top',
  colors: ['#e1c2af'],
  photo: null,
  style: 'smart',
  weather: 'mild',
  tone: 'earth',
}
const dress: Piece = { ...tee, id: '2', name: 'Navy dress', colors: ['#14233a'], category: 'dress' }
const cap: Piece = { ...tee, id: '3', name: 'Red cap', colors: ['#b44842'], category: 'hat' }
const pants: Piece = {
  ...tee,
  id: '4',
  name: 'Blue jeans',
  colors: ['#14233a'],
  category: 'bottom',
}
const unmeasured: Piece = { ...tee, id: '5', name: 'Unknown', colors: undefined }
const closet = [unmeasured, tee, pants, cap, dress]
const profile: ColorProfile = { swatch: '#d8ab90', effect: 'bold', warmth: 'any' }
const look = {
  id: 'look',
  name: 'Monday',
  created: 53,
  preferences: initial.preferences,
  pieces: [tee, pants],
}
const state: Wardrobe = {
  ...initial,
  closet,
  calendar: [
    { date: '2026-05-01', status: 'worn', look },
    { date: '2026-05-02', status: 'worn', look: { ...look, pieces: [tee, cap] } },
    { date: '2026-05-03', status: 'planned', look: { ...look, pieces: [dress] } },
  ],
}
const wears = wearStats(state, '2026-05-04')
describe('Finding real pieces by color preferences and actual wears', () => {
  it('changes direction with the chosen effect and keeps non-face and unknown pieces in original order', () => {
    const filter = { ...defaultFilter, sort: 'personal' } as const
    expect(closetResults(closet, filter, { profile })).toEqual([dress, cap, tee, unmeasured, pants])
    expect(closetResults(closet, filter, { profile: { ...profile, effect: 'soft' } })[0]).toBe(tee)
    expect(closetResults(closet, filter)).toEqual(closet)
  })
  it('counts confirmed wear and breaks ties by date, with unworn pieces stable', () => {
    expect(closetResults(closet, { ...defaultFilter, sort: 'least' }, { wears })).toEqual([
      unmeasured,
      dress,
      pants,
      cap,
      tee,
    ])
    expect(closetResults(closet, { ...defaultFilter, sort: 'most' }, { wears })).toEqual([
      tee,
      cap,
      pants,
      unmeasured,
      dress,
    ])
    expect(
      closetResults(closet, { ...defaultFilter, sort: 'most', category: 'dress' }, { wears }),
    ).toEqual([dress])
    expect(
      closetResults(closet, { ...defaultFilter, sort: 'least', color: 'blue' }, { wears }),
    ).toEqual([dress, pants])
    expect(closet).toEqual([unmeasured, tee, pants, cap, dress])
  })
})
