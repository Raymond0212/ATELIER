import { describe, expect, it } from 'vitest'
import {
  fitToMask,
  fullView,
  outlinePoint,
  projectPoint,
  reposition,
  selectedArea,
} from './maskView'

const middle = { x: 0.5, y: 0.5 }
describe('Cutout detail tools', () => {
  it('lets a fingertip reach the outermost pixel, with a narrower snap when magnified', () => {
    expect(outlinePoint(3, 597, 400, 600, 1)).toEqual({ x: 0, y: 600 })
    expect(outlinePoint(3, 597, 400, 600, 5)).toEqual({ x: 3, y: 597 })
    expect(outlinePoint(399, 1, 400, 600, 5)).toEqual({ x: 400, y: 0 })
    expect(outlinePoint(205, 149, 400, 600, 1)).toEqual({ x: 205, y: 149 })
  })
  it('keeps the fabric between two fingers under their midpoint as the scale changes', () => {
    const point = { x: 0.4, y: 0.7 }
    const next = { x: 0.38, y: 0.63 }
    const view = reposition(fullView, point, next, 2.5)
    expect(projectPoint(view, next).x).toBeCloseTo(point.x)
    expect(projectPoint(view, next).y).toBeCloseTo(point.y)
    expect(reposition(view, next, point, 1)).toEqual(fullView)
  })
  it('keeps the visible rectangle within the photo at every zoom', () => {
    for (const zoom of [0.5, 1, 2, 4, 6, 40])
      for (const x of [-2, 0.3, 3])
        for (const y of [-1, 0.12, 4]) {
          const v = reposition(fullView, middle, { x, y }, zoom)
          expect(v.zoom).toBeGreaterThanOrEqual(1)
          expect(v.zoom).toBeLessThanOrEqual(5)
          const tl = projectPoint(v, { x: 0, y: 0 })
          const br = projectPoint(v, { x: 1, y: 1 })
          expect(tl.x).toBeGreaterThanOrEqual(0)
          expect(tl.y).toBeGreaterThanOrEqual(0)
          expect(br.x).toBeLessThanOrEqual(1.000001)
          expect(br.y).toBeLessThanOrEqual(1.000001)
        }
  })
  it('fits a full-length dress and includes every visible strap and hem', () => {
    const alpha = new Uint8ClampedArray(100 * 80)
    for (let y = 8; y < 78; y++) for (let x = 31; x < 70; x++) alpha[100 * y + x] = 255
    alpha[100 * 2 + 24] = 1
    const frame = fitToMask(alpha, 100, 80)
    expect(frame.x).toBeLessThan(0.24)
    expect(frame.w).toBeLessThan(0.6)
    expect(frame.x + frame.w).toBeGreaterThan(0.7)
    expect(frame.y).toBe(0)
    expect(frame.y + frame.h).toBe(1)
    const rgba = new Uint8ClampedArray(alpha.length * 4)
    alpha.forEach((v, i) => {
      rgba[i * 4 + 3] = v
      rgba[i * 4] = 255
    })
    expect(fitToMask(rgba, 100, 80, 4)).toEqual(frame)
    const mapped = selectedArea({ x: 0.1, y: 0.4, w: 0.6, h: 0.5 }, frame)
    expect(mapped.x).toBeCloseTo(0.1 + frame.x * 0.6)
    expect(mapped.w).toBeCloseTo(frame.w * 0.6)
    expect(mapped.y).toBe(0.4)
    expect(mapped.h).toBe(0.5)
  })
  it('never enlarges a crop or cuts through visible edge pixels', () => {
    const full = { x: 0, y: 0, w: 1, h: 1 }
    for (const value of [0, 255]) {
      expect(fitToMask(new Uint8ClampedArray(60 * 40).fill(value), 60, 40)).toEqual(full)
    }
    const single = new Uint8ClampedArray(10000)
    single[9999] = 255
    const frame = fitToMask(single, 100, 100)
    expect(frame.w).toBeGreaterThanOrEqual(0.1)
    expect(frame.h).toBeGreaterThanOrEqual(0.1)
    expect(frame.x + frame.w).toBe(1)
    expect(frame.y + frame.h).toBe(1)
  })
})
