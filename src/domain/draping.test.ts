import { describe, expect, it } from 'vitest'
import { colorInfo, validColor } from './color'
import { drapes, fabricStory, skinLabel } from './draping'
import { contrastExample, contrastWithSkin, faceScore, referenceColors, warmthOf } from './personal'
import { skinGrid } from './skinSample'
import type { ColorProfile, Piece } from './types'
import { angularDistance, shadeOf } from './wheel'

const profile: ColorProfile = { swatch: '#d8ab90', effect: 'balanced', warmth: 'any' }
const cloth: Piece = {
  id: 'test',
  name: 'Tee',
  category: 'top',
  photo: null,
  style: 'casual',
  tone: 'warm',
  weather: 'mild',
}
const references = skinGrid.flatMap((row) => row.colors)

describe('Choosing colors by comparing drapes', () => {
  it('names the closest visible paint and depth, keeping unusual custom swatches unclassified', () => {
    expect(skinLabel('#d7ae96')).toEqual('Light · Neutral')
    expect(skinLabel('#694424')).toEqual('Deep · Golden')
    expect(skinLabel('#0045bc')).toBe('Custom swatch')
    expect(skinLabel('#ffffff')).toBe('Custom swatch')
    for (const row of skinGrid)
      for (const hex of row.colors) expect(skinLabel(hex)).toContain(row.title)
  })
  it('offers an example that genuinely provides the requested near-face contrast', () => {
    const effects = { soft: 'soft', balanced: 'moderate', bold: 'bold' } as const
    for (const swatch of references) {
      for (const effect of ['soft', 'balanced', 'bold'] as const) {
        const settings = { ...profile, effect, swatch }
        const options = referenceColors(settings)
        const best = contrastExample(settings, options)
        expect(best, `${swatch} ${effect}`).toBeDefined()
        if (best) {
          expect(options).toContain(best)
          expect(contrastWithSkin(best, settings)).toBe(effects[effect])
        }
      }
    }
    expect(contrastExample({ ...profile, effect: 'bold' }, ['#e2bc9e'])).toBeUndefined()
  })
  it('holds lightness and intensity steady for the warm and cool test', () => {
    for (const swatch of references) {
      const { warm, cool } = drapes({ ...profile, swatch })
      expect(warmthOf(shadeOf(warm))).toBe('warm')
      expect(warmthOf(shadeOf(cool))).toBe('cool')
      const a = colorInfo(warm),
        b = colorInfo(cool)
      expect(Math.abs(a.l - b.l)).toBeLessThan(0.007)
      expect(Math.abs(a.c - b.c)).toBeLessThan(0.008)
      expect(a.c).toBeGreaterThan(0.06)
    }
  })
  it('shows three steps of contrast that match the measured effect across the grid', () => {
    for (const swatch of [...references, '#080707', '#ffebde', '#bb8b76']) {
      const ref = { ...profile, swatch }
      const { soft, balanced, bold } = drapes(ref)
      expect(
        [soft, balanced, bold].map((hex) => contrastWithSkin(hex, ref)),
        swatch,
      ).toEqual(['soft', 'moderate', 'bold'])
      expect(colorInfo(bold).l > colorInfo(swatch).l).toBe(colorInfo(swatch).l < 0.5)
    }
  })
  it('holds hue and lightness steady while changing the intensity of the drape', () => {
    for (const swatch of references)
      for (const warmth of ['warm', 'cool', 'any'] as const) {
        const { muted, clear } = drapes({ ...profile, swatch, warmth })
        const a = colorInfo(muted),
          b = colorInfo(clear)
        expect(angularDistance(a.h, b.h)).toBeLessThan(5)
        expect(Math.abs(a.l - b.l)).toBeLessThan(0.007)
        expect(b.c - a.c).toBeGreaterThan(0.06)
      }
  })
  it('can learn an intensity preference with no change to old profiles, and only for near-face pieces', () => {
    const ref: ColorProfile = { ...profile, effect: 'bold', swatch: '#271a13', warmth: 'warm' }
    const { muted, clear } = drapes(ref)
    const test = (piece: string, intensity: ColorProfile['intensity']) =>
      faceScore({ ...cloth, colors: [piece] }, { ...ref, intensity }) ?? 0
    expect(test(clear, 'clear')).toBeGreaterThan(test(muted, 'clear'))
    expect(test(muted, 'muted')).toBeGreaterThan(test(clear, 'muted'))
    expect(test(muted, undefined)).toBe(faceScore({ ...cloth, colors: [muted] }, ref))
    expect(
      faceScore({ ...cloth, category: 'shoes', colors: [clear] }, { ...ref, intensity: 'clear' }),
    ).toBeNull()
  })
  it('describes actual relationships to the skin sample independently of preference', () => {
    const warm = fabricStory('#c36239', profile)
    const cool = fabricStory('#356fa8', profile)
    const neutral = fabricStory('#474747', profile)
    expect(warm.relation).toMatch(/echo|neighbor/i)
    expect(cool.relation).toMatch(/opposite|cool/i)
    expect(neutral.relation).toMatch(/neutral/i)
    expect(fabricStory('#474747', { ...profile, warmth: 'cool' }).reason).toBe(neutral.reason)
    expect(fabricStory('#474747', { ...profile, swatch: '#351c17' }).direction).toBe('lighter')
    expect(neutral.direction).toBe('darker')
    expect(fabricStory('#356fa8', { ...profile, swatch: '#e6e6e6' }).reason).not.toMatch(
      /opposite|golden|peach/i,
    )
  })
  it('generates displayable colors even when the custom reference is at an extreme of sRGB', () => {
    for (const swatch of ['#000000', '#ffffff', '#00ff00', '#ff00ff', '#0000ff', '#808080']) {
      const tones = drapes({ ...profile, swatch })
      expect(Object.values(tones).every(validColor)).toBe(true)
    }
  })
})
