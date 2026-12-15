import { describe, expect, it } from 'vitest'
import { closestReference, combinePatches, readPatch, skinGrid } from './skinSample'

function pixels(...colors: number[][]) {
  return Uint8ClampedArray.from(colors.flatMap(([r, g, b, a = 255]) => [r, g, b, a]))
}
const light = [236, 191, 163]
const deep = [57, 38, 35]
const flash = [255, 255, 255]
const shade = [2, 2, 2]
const clear = [90, 48, 40, 0]
describe('Color sampling under the person’s pointer', () => {
  it('matches an optional nearest shade to the reference grid without quantizing the user color', () => {
    for (const family of skinGrid) {
      for (const [index, hex] of family.colors.entries()) {
        expect(closestReference(hex.toUpperCase())).toMatchObject({
          hex,
          label: `${family.title} ${index + 1}`,
        })
      }
    }
    expect(closestReference('#d7ae96')).toMatchObject({ hex: '#d8ab90', label: 'Neutral 2' })
    for (const hex of ['#0019fa', '#77e020', '#ffffff', '#000000', 'bad'])
      expect(closestReference(hex)).toBeNull()
  })
  it('reads a median of a patch instead of one shiny pixel, at either end of the lightness range', () => {
    const spot = (color: number[]) =>
      pixels(...Array<number[]>(18).fill(color), flash, shade, flash, clear)
    expect(readPatch(spot(light))).toEqual({ hex: '#ecbfa3', quality: 'clear' })
    expect(readPatch(spot(deep))).toEqual({ hex: '#392623', quality: 'clear' })
    expect(readPatch(spot([24, 16, 13]))?.quality).toBe('clear')
  })
  it('warns for shadows, highlights and blown channels without blocking dark colors', () => {
    expect(readPatch(pixels(light, deep, light, deep))?.quality).toBe('uneven')
    expect(readPatch(pixels(flash, flash, [255, 249, 253]))?.quality).toBe('clipped')
    expect(readPatch(pixels(shade, shade, shade))?.quality).toBe('clipped')
    expect(readPatch(pixels(clear, clear, light))).toBeNull()
    expect(readPatch(new Uint8ClampedArray())).toBeNull()
  })
  it('checks nearby variation without changing the chosen color or rejecting a dark reference', () => {
    const dark = [24, 8, 7]
    const even = pixels(...Array<number[]>(30).fill(dark))
    const lit = pixels(...Array<number[]>(10).fill(dark), ...Array<number[]>(4).fill([127, 72, 55]))
    const result = readPatch(even, lit)
    expect(result).toEqual({ hex: '#180807', quality: 'surroundings' })
    expect(readPatch(even, even)?.quality).toBe('clear')
    if (!result) throw Error('No sample')
    expect(combinePatches([result, { hex: '#1b0b0b', quality: 'clear' }])).toMatchObject({
      quality: 'clear',
    })
  })
  it('keeps the two similar taps representative if a third was in shadow', () => {
    const a = readPatch(pixels(light)),
      b = readPatch(pixels([238, 193, 165])),
      c = readPatch(pixels(deep))
    if (!a || !b || !c) throw new Error('Missing samples')
    expect(combinePatches([a])).toEqual(a)
    expect(combinePatches([a, b])).toEqual({ hex: '#edc0a4', quality: 'clear' })
    expect(combinePatches([a, b, c])).toEqual({ hex: '#ecbfa3', quality: 'uneven' })
    expect(combinePatches([a, { ...b, quality: 'clipped' }]).quality).toBe('clipped')
  })
})
