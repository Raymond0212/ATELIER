import { describe, expect, it } from 'vitest'
import { canSuggest, suggestSwap, swapReason } from './advice'
import { initial } from './collection'
import { bestFit, match } from './matching'
import {
  closestFabric,
  contrastWithSkin,
  faceScore,
  frameNote,
  nearFace,
  referenceColors,
} from './personal'
import type { ColorProfile, Piece, Wardrobe } from './types'
import { saveLook, wearLook } from './wardrobe'
import { shadeOf } from './wheel'

const soft: ColorProfile = { swatch: '#d8ab90', effect: 'soft', warmth: 'any' }
const bold: ColorProfile = { ...soft, effect: 'bold' }
const top: Piece = {
  id: 'bone',
  name: 'Bone',
  category: 'top',
  colors: ['#e1c2af'],
  tone: 'earth',
  photo: null,
  style: 'casual',
  weather: 'mild',
}
const other: Piece = { ...top, id: 'navy', name: 'Ink knit', colors: ['#172837'] }
const bottom: Piece = { ...top, id: 'gray', category: 'bottom', colors: ['#818181'] }
const shoes: Piece = { ...bottom, id: 'shoes', category: 'shoes' }
const state: Wardrobe = {
  ...initial,
  profile: bold,
  outfit: { ...initial.outfit, top: 'bone', bottom: 'gray', shoes: 'shoes' },
  closet: [top, other, bottom, shoes],
}

describe('Optional personal color preferences', () => {
  it('offers a close main fabric for a sample shade, and skips unrelated colors, accents and bottoms', () => {
    const printed = { ...top, colors: ['#efe3c3', '#111f35'] }
    expect(closestFabric([printed, other, { ...bottom, colors: ['#111f35'] }], '#111f35')).toBe(
      other,
    )
    expect(closestFabric([printed, other], '#21ed18')).toBeUndefined()
    expect(closestFabric([printed], '#111f35')).toBeUndefined()
  })
  it('uses perceptual difference from a user-approved swatch and the effect they choose', () => {
    expect(faceScore(top, soft)).toBeGreaterThan(faceScore(other, soft) ?? 0)
    expect(faceScore(other, bold)).toBeGreaterThan(faceScore(top, bold) ?? 0)
    expect(faceScore(top, { ...bold, swatch: '#372423' })).toBeGreaterThan(
      faceScore(other, { ...bold, swatch: '#372423' }) ?? 0,
    )
    expect(frameNote(other, bold)).toMatch(/darker/)
    expect(frameNote(top, { ...bold, swatch: '#221109' })).toMatch(/lighter/)
    expect(nearFace(other)).toBe(true)
    expect(nearFace({ ...other, category: 'hat' })).toBe(true)
    expect(nearFace({ ...other, colors: undefined })).toBe(false)
    expect(faceScore(shoes, soft)).toBeNull()
    expect(faceScore(bottom, soft)).toBeNull()
  })
  it('reports observed contrast across garments consistently regardless of the requested effect', () => {
    for (const profile of [soft, bold]) {
      expect(contrastWithSkin('#172837', profile)).toBe('bold')
      expect(contrastWithSkin('#e1c2af', profile)).toBe('soft')
      expect(frameNote(top, profile)).toContain(
        `a ${contrastWithSkin('#e1c2af', profile)} contrast`,
      )
    }
  })
  it('does not infer a temperature preference from the reference, but honors an explicit choice', () => {
    const warm = { ...soft, warmth: 'warm' } as const,
      cool = { ...soft, warmth: 'cool' } as const
    expect(faceScore(top, warm)).toBeGreaterThan(faceScore(top, cool) ?? 0)
    expect(faceScore(other, cool)).toBeGreaterThan(faceScore(other, warm) ?? 0)
    expect(faceScore({ ...top, colors: ['#777777'] }, warm)).toBe(
      faceScore({ ...top, colors: ['#777777'] }, cool),
    )
    const neutral: Piece = { ...top, colors: ['#777777'] }
    expect(frameNote(neutral, warm)).toMatch(/gray/)
  })
  it('uses the same preference in Best Fit, score, and the actual swap, respecting locks and climate', () => {
    expect(bestFit(state.closet, state).top).toBe('navy')
    expect(bestFit(state.closet, { ...state, profile: soft }).top).toBe('bone')
    const next = suggestSwap(state)
    expect(next?.piece.id).toBe('navy')
    expect(swapReason(state, other)).toMatch(/swatch/)
    expect(next?.total).toBe(match([other, bottom, shoes], state.preferences, bold)?.total)
    const locked: Wardrobe = { ...state, locks: ['top'] }
    expect(bestFit(locked.closet, locked).top).toBe('bone')
    expect(suggestSwap(locked)).toBeNull()
    const cold: Wardrobe = {
      ...state,
      preferences: { ...state.preferences, weather: 'cool' },
      closet: [top, { ...other, weather: 'warm' }, bottom, shoes],
    }
    expect(canSuggest(cold, top, cold.closet[1])).toBe(false)
    expect(bestFit(cold.closet, cold).top).toBe('bone')
    expect(suggestSwap(cold)).toBeNull()
  })
  it('allows personalized first-piece choices, with no change for bottoms, shoes or missing swatches', () => {
    expect(bestFit([top, other], state).top).toBe('navy')
    expect(match([bottom, shoes], state.preferences, bold)).toEqual(
      match([bottom, shoes], state.preferences),
    )
    const plain = { ...top, colors: undefined }
    expect(match([plain, bottom], state.preferences, bold)).toEqual(
      match([plain, bottom], state.preferences),
    )
  })
  it('never copies a skin color to look snapshots or recovers it from a saved look', () => {
    const saved = saveLook(state)
    expect(JSON.stringify(saved.saved)).not.toContain(bold.swatch)
    expect(wearLook({ ...state, profile: undefined }, saved.saved[0]).profile).toBeUndefined()
    expect(wearLook({ ...state, profile: soft }, saved.saved[0]).profile).toBe(soft)
  })
  it('spreads equally suitable bold examples across the wheel instead of always picking reds first', () => {
    for (const swatch of ['#291c10', '#180c0c', '#ffe8d8']) {
      const choices = referenceColors({ ...bold, swatch })
      const hues = choices.map(shadeOf).map((s) => s.angle)
      expect(
        hues.some((angle) => angle !== null && angle >= 212 && angle <= 315),
        JSON.stringify(choices),
      ).toBe(true)
      expect(hues.some((angle) => angle !== null && (angle <= 93 || angle > 346))).toBe(true)
      expect(referenceColors({ ...bold, swatch })).toEqual(choices)
    }
  })
  it('gives a varied set of examples for each intent, across the full range of lightness', () => {
    for (const swatch of ['#221609', '#6d4033', '#c0806c', '#ffe6d5']) {
      const subtle = referenceColors({ ...soft, swatch }),
        strong = referenceColors({ ...bold, swatch })
      expect(new Set(subtle)).toHaveLength(6)
      expect(new Set(strong)).toHaveLength(6)
      expect(strong).not.toEqual(subtle)
      const avg = (colors: string[], effect: ColorProfile['effect']) =>
        colors.reduce(
          (total, hex) =>
            total + (faceScore({ ...top, colors: [hex] }, { ...soft, swatch, effect }) ?? 0),
          0,
        ) / colors.length
      expect(avg(strong, 'bold')).toBeGreaterThan(avg(subtle, 'bold'))
      expect(avg(subtle, 'soft')).toBeGreaterThan(avg(strong, 'soft'))
    }
  })
})
