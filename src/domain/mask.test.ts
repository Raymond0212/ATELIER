import { describe, expect, it } from 'vitest'
import { MaskHistory, modelInput, toMask } from './mask'

describe('On-device foreground estimate', () => {
  it('normalizes real source channels into three independent planes', () => {
    const data = new Uint8ClampedArray([220, 0, 110, 255, 120, 70, 110, 255])
    const tensor = modelInput(data)
    expect(tensor.length).toBe(6)
    expect(tensor[0]).toBeCloseTo((1 - 0.485) / 0.229)
    expect(tensor[1]).toBeCloseTo((120 / 220 - 0.485) / 0.229)
    expect(tensor[2]).toBeCloseTo((0 - 0.456) / 0.224)
    expect(tensor[5]).toBeCloseTo((0.5 - 0.406) / 0.225)
    expect(modelInput(new Uint8ClampedArray(4)).every(Number.isFinite)).toBe(true)
  })
  it('declines uniform, non-finite, or almost empty predictions rather than returning a blank garment', () => {
    for (const raw of [
      new Float32Array(256),
      new Float32Array(256).fill(0.25),
      new Float32Array(256).fill(1),
      new Float32Array([0, NaN, 1, 0]),
      new Float32Array(256).fill(0.96, 4),
    ]) {
      expect(() => toMask(raw)).toThrow()
    }
  })
  it('keeps interior fabric fully opaque even when the model is less certain about a pattern', () => {
    const raw = Float32Array.from([
      0.01, 0.04, 0.08, 0.18, 0.28, 0.36, 0.41, 0.49, 0.56, 0.64, 0.75, 0.8, 0.84, 0.96, 0.99, 1,
    ])
    const { alpha } = toMask(raw)
    expect([...alpha.slice(0, 3)]).toEqual([0, 0, 0])
    expect([...alpha.slice(9)]).toEqual([255, 255, 255, 255, 255, 255, 255])
    expect(alpha[6]).toBeGreaterThan(0)
    expect(alpha[6]).toBeLessThan(255)
    expect([...alpha].every((v, i) => !i || v >= alpha[i - 1])).toBe(true)
  })
})

describe('Mask corrections', () => {
  it('interpolates a stroke without changing distant pixels and undoes one gesture at a time', () => {
    const mask = new MaskHistory(32, 32)
    mask.begin('erase', 2, 2, 1.5)
    mask.extend(29, 2)
    mask.finish()
    for (let x = 2; x < 29; x++) expect(mask.alpha[2 * 32 + x]).toBe(0)
    expect(mask.alpha[9 * 32 + 11]).toBe(255)
    mask.begin('restore', 11, 2, 2)
    mask.finish()
    expect(mask.alpha[2 * 32 + 11]).toBe(255)
    mask.undo()
    expect(mask.alpha[2 * 32 + 11]).toBe(0)
    mask.undo()
    expect(mask.alpha.every((v) => v === 255)).toBe(true)
    expect(mask.canUndo).toBe(false)
  })
  it('clips brush edges, keeps source alpha independent, cancels and bounds history', () => {
    const input = new Uint8ClampedArray(64 * 40).fill(255)
    const mask = new MaskHistory(64, 40, input)
    mask.begin('erase', 0, 0, 6)
    expect(mask.alpha[0]).toBe(0)
    expect(mask.alpha[63]).toBe(255)
    expect(input[0]).toBe(255)
    mask.cancel()
    expect(mask.alpha[0]).toBe(255)
    for (let i = 0; i < 50; i++) {
      mask.begin(i % 2 ? 'restore' : 'erase', 10, 12, 6)
      mask.finish()
    }
    let n = 0
    while (mask.canUndo && n < 60) {
      mask.undo()
      n++
    }
    expect(n).toBeGreaterThanOrEqual(5)
    expect(n).toBeLessThanOrEqual(30)
  })
})

it('clears stray islands like detached hanger hooks but retains distinct shoes and their edges', () => {
  const scores = new Float32Array(320 * 320)
  function block(x: number, y: number, w: number, h: number, value: number) {
    for (let row = y; row < y + h; row++) scores.fill(value, row * 320 + x, row * 320 + x + w)
  }
  block(25, 35, 120, 220, 0.95)
  block(169, 30, 99, 214, 0.87)
  block(150, 3, 9, 9, 0.96)
  block(155, 12, 1, 4, 0.45)
  block(145, 88, 1, 3, 0.55)
  const { alpha } = toMask(scores)
  expect(alpha[39 * 320 + 31]).toBe(255)
  expect(alpha[130 * 320 + 187]).toBe(255)
  expect(alpha[89 * 320 + 145]).toBeGreaterThan(0)
  expect(alpha[7 * 320 + 156]).toBe(0)
  expect(alpha[13 * 320 + 155]).toBe(0)
})

it('flags a fragmented result for review while keeping the unaltered photo available', () => {
  const stripes = new Float32Array(320 * 320)
  for (let i = 0; i < stripes.length; i++) if (Math.floor(i / 320) % 40 < 20) stripes[i] = 1
  expect(toMask(stripes).uncertain).toBe(true)
  const body = new Float32Array(320 * 320)
  body.fill(0.96, 320 * 40, 320 * 280)
  expect(toMask(body).uncertain).toBe(false)
})

describe('Connected color corrections', () => {
  function background(width: number, height: number) {
    const data = new Uint8ClampedArray(width * height * 4)
    for (let i = 0; i < width * height; i++) {
      const v = 210 + (i % width)
      data.set([v, v, v, 255], 4 * i)
    }
    return data
  }

  it('follows a connected area of fabric, stays on its side of a contrasting seam and undoes the whole tap', () => {
    const image = background(24, 16)
    for (let y = 0; y < 16; y++) image.set([12, 27, 52, 255], 4 * (24 * y + 12))
    const source = image.slice()
    const mask = new MaskHistory(24, 16)
    expect(mask.byColor('erase', 2, 2, 12, image)).toBe('changed')
    expect(mask.alpha[0]).toBe(0)
    expect(mask.alpha[24 * 15 + 11]).toBe(0)
    expect(mask.alpha[24 * 8 + 12]).toBe(255)
    expect(mask.alpha[24 * 8 + 13]).toBe(255)
    expect(mask.byColor('erase', 2, 2, 12, image)).toBe('unchanged')
    mask.byColor('restore', 3, 2, 12, image)
    expect(mask.alpha.every((a) => a === 255)).toBe(true)
    mask.undo()
    expect(mask.alpha[24 * 15 + 11]).toBe(0)
    mask.undo()
    expect(mask.alpha.every((a) => a === 255)).toBe(true)
    expect(mask.canUndo).toBe(false)
    expect(image).toEqual(source)
  })
  it('respects transparency and shrinks the selection at a narrower color range', () => {
    const image = background(32, 8)
    for (let y = 0; y < 8; y++) image[(32 * y + 27) * 4 + 3] = 0
    const narrow = new MaskHistory(32, 8)
    narrow.byColor('erase', 0, 0, 3, image)
    const wide = new MaskHistory(32, 8)
    wide.byColor('erase', 0, 0, 20, image)
    expect(narrow.alpha[22]).toBe(255)
    expect(wide.alpha[22]).toBe(0)
    expect(wide.alpha[27]).toBe(255)
    expect(wide.alpha[28]).toBe(255)
    expect(wide.byColor('erase', 27, 3, 20, image)).toBe('unchanged')
    expect(wide.byColor('erase', -1, 3, 20, image)).toBe('unchanged')
  })
  it('leaves pale backgrounds out of a restoration when the match spills onto all four edges', () => {
    const image = background(32, 32)
    const initial = new Uint8ClampedArray(32 * 32)
    for (let y = 5; y < 27; y++) initial.fill(255, y * 32 + 10, y * 32 + 22)
    const mask = new MaskHistory(32, 32, initial)
    expect(mask.byColor('restore', 8, 15, 20, image)).toBe('background')
    expect(mask.alpha).toEqual(initial)
    expect(mask.canUndo).toBe(false)
    expect(mask.byColor('restore', 8, 15, 2, image)).toBe('changed')
    expect(mask.alpha[15 * 32 + 8]).toBe(255)
    expect(mask.alpha[0]).toBe(0)
  })
  it('declines an accidental whole-photo removal without consuming an undo step', () => {
    const mask = new MaskHistory(16, 16)
    expect(mask.byColor('erase', 7, 6, 15, background(16, 16))).toBe('too much')
    expect(mask.alpha.every((a) => a === 255)).toBe(true)
    expect(mask.canUndo).toBe(false)
  })
})

describe('Outline correction', () => {
  it('changes coverage only, keeps antialiasing and restores the previous mask in one undo', () => {
    const initial = new Uint8ClampedArray([255, 172, 0, 240, 202, 49])
    const mask = new MaskHistory(3, 2, initial)
    const area = new Uint8ClampedArray([0, 255, 255, 128, 0, 0])
    expect(mask.correctArea('erase', area)).toBe(true)
    expect([...mask.alpha]).toEqual([255, 0, 0, 120, 202, 49])
    mask.undo()
    expect(mask.alpha).toEqual(initial)
    expect(mask.correctArea('restore', area)).toBe(true)
    expect([...mask.alpha]).toEqual([255, 255, 255, 248, 202, 49])
    mask.undo()
    expect(mask.alpha).toEqual(initial)
    expect(mask.canUndo).toBe(false)
  })
  it('can keep only the outlined area without bringing back a previously removed background', () => {
    const mask = new MaskHistory(3, 2, new Uint8ClampedArray([255, 128, 0, 0, 236, 100]))
    const area = new Uint8ClampedArray([0, 255, 255, 255, 0, 0])
    expect(mask.correctArea('keep', area)).toBe(true)
    expect([...mask.alpha]).toEqual([0, 128, 0, 0, 0, 0])
    mask.undo()
    expect([...mask.alpha]).toEqual([255, 128, 0, 0, 236, 100])
    expect(mask.correctArea('keep', new Uint8ClampedArray(6))).toBe(false)
    expect(mask.correctArea('erase', new Uint8ClampedArray(0))).toBe(false)
    expect(mask.correctArea('erase', new Uint8ClampedArray(6))).toBe(false)
    expect(mask.canUndo).toBe(false)
  })
})
