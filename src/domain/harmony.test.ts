import { describe, expect, it } from 'vitest'
import { explainPalette, pairColorScore } from './palette'
import type { Piece } from './types'
import { wheel } from './wheel'

const item = (category: Piece['category'], name: string, ...colors: string[]): Piece => ({
  id: name,
  name,
  category,
  style: 'casual',
  weather: 'mild',
  tone: 'neutral',
  photo: null,
  colors,
})
const tee = item('top', 'Ink tee', wheel[8].hex)
const trousers = item('bottom', 'Scarlet trousers', wheel[0].hex)
const cap = item('hat', 'Sun cap', wheel[4].hex)
const boots = item('shoes', 'Tangerine boots', wheel[2].hex)
const tan = item('hat', 'Honey cap', wheel[3].hex)
const clay = item('bottom', 'Clay shorts', wheel[1].hex)
const ash = item('bottom', 'Ash trousers', '#585655')
const quiet = { palette: 'quiet', style: 'all', weather: 'all' } as const
const bold = { ...quiet, palette: 'contrast' } as const

describe('Outfit color stories', () => {
  it('uses artist-wheel opposites for red and green, blue and orange, and yellow and violet', () => {
    for (let i = 0; i < 6; i++) {
      const a = item('top', 'Main', wheel[i].hex)
      const b = item('bottom', 'Bottom', wheel[i + 6].hex)
      expect(explainPalette([a, b], bold)?.kind).toBe('complementary')
    }
    expect(
      explainPalette([trousers, item('shoes', 'Teal', '#009999')], bold, 'complementary'),
    ).toBeNull()
  })
  it('can describe the same tonal outfit through independent hue and value relationships', () => {
    const ink = item('top', 'Ink knit', '#19335a')
    const ice = item('bottom', 'Mist bottom', '#cee1fd')
    expect(explainPalette([ink, ice], quiet, 'contrast')?.detail).toMatch(/light–dark/i)
    expect(explainPalette([ink, ice], bold, 'tonal')?.detail).toContain('Ink knit')
    expect(explainPalette([ink, ice], quiet, 'complementary')).toBeNull()
  })
  it('recognizes three actual hues in any order and names the garments in the explanation', () => {
    for (const pieces of [
      [tee, trousers, cap],
      [cap, trousers, tee],
      [trousers, tee, cap],
    ]) {
      const story = explainPalette(pieces, bold)
      expect(story?.kind).toBe('triadic')
      for (const p of pieces) expect(story?.detail).toContain(p.name)
      expect(explainPalette(pieces, bold, 'split')).toBeNull()
    }
  })
  it('separates a split-complementary triad from a direct opposite, even across red', () => {
    const result = explainPalette([tan, tee, clay], bold)
    expect(result?.kind).toBe('split')
    expect(result?.first.piece).toBe(tee)
    expect(result?.detail).toContain('Honey cap')
    expect(
      explainPalette(
        [trousers, item('shoes', 'Olive', wheel[5].hex), item('top', 'Sea', wheel[7].hex)],
        quiet,
        'split',
      )?.first.piece,
    ).toBe(trousers)
    expect(explainPalette([tee, boots, clay], bold, 'split')).toBeNull()
  })
  it('never fills the third corner with a neutral, same-category item or repeated hue', () => {
    for (const pieces of [
      [tee, trousers, ash],
      [tee, cap, ash],
      [tee, cap, { ...trousers, category: 'hat' as const }],
      [tee, cap, { ...trousers, colors: tee.colors }],
      [tee, cap, item('bottom', 'Steel', '#534f54')],
    ]) {
      expect(explainPalette(pieces, bold, 'triadic')).toBeNull()
      expect(explainPalette(pieces, bold, 'split')).toBeNull()
    }
  })
  it('distinguishes repeated accent details from a coincidentally similar main color', () => {
    const check = item('top', 'Checked shirt', '#f8f6f2', '#cc3733')
    const found = explainPalette([check, trousers], quiet)
    expect(found?.kind).toBe('echo')
    expect(found?.detail).toMatch(/accent/i)
    expect(found?.detail).toContain('Checked shirt')
    expect(explainPalette([check, tee], quiet, 'echo')).toBeNull()
    expect(
      explainPalette([item('top', 'Red tee', wheel[0].hex), trousers], quiet, 'echo'),
    ).toBeNull()
  })
  it('explains the matching depth instead of calling two different dark colors identical', () => {
    const shirt = item('top', 'Red top', '#87383e', '#1b0f11')
    const jeans = item('bottom', 'Navy bottom', '#131f2f')
    const found = explainPalette([shirt, jeans], quiet)
    expect(found?.kind).toBe('echo')
    expect(found?.detail).toContain('similar in lightness')
    expect(found?.detail).not.toContain('repeated color')
    expect(found?.detail).not.toMatch(/navy in “Navy bottom”/i)
  })
  it('follows an exact main or accent selection even when another relationship has a higher rank', () => {
    const check = item('top', 'Windowpane shirt', wheel[8].hex, wheel[0].hex)
    const pieces = [check, trousers, cap]
    const story = (accent: boolean) =>
      explainPalette(pieces, quiet, undefined, { id: check.id, accent })
    expect(story(true)?.kind).toBe('echo')
    expect(story(true)?.detail).toContain('red accent')
    expect(story(false)?.kind).toBe('triadic')
    expect(story(false)?.detail).toContain('blue in “Windowpane shirt”')
    expect(explainPalette(pieces, quiet, undefined, { id: cap.id, accent: true })).toBeNull()
  })
  it('allows one chromatic detail to complete a three-piece palette, never two incidental dots', () => {
    const detail = { ...trousers, colors: ['#101010', wheel[0].hex] }
    expect(explainPalette([detail, cap, tee], bold, 'triadic')?.detail).toContain('accent')
    expect(
      explainPalette([detail, { ...cap, colors: ['#ffffff', wheel[4].hex] }, tee], bold, 'triadic'),
    ).toBeNull()
  })
  it('gives muted blues a quieter rating and vivid opposites a stronger contrast rating', () => {
    const soft = item('top', 'Soft blue', '#627894')
    const softPants = item('bottom', 'Blue trousers', '#798aa0')
    const vivid = item('top', 'Cobalt', '#1642ed')
    const vividPants = item('bottom', 'Blue bottom', '#3557ed')
    expect(pairColorScore(soft, softPants, 'quiet')).toBeGreaterThan(
      pairColorScore(vivid, vividPants, 'quiet') ?? 100,
    )
    expect(pairColorScore(tee, boots, 'contrast')).toBeGreaterThan(
      pairColorScore(tee, ash, 'contrast') ?? 100,
    )
    expect(pairColorScore(tee, boots, 'quiet')).toBeLessThan(pairColorScore(tee, ash, 'quiet') ?? 0)
  })
})
