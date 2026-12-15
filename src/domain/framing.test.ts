import { describe, expect, it } from 'vitest'
import { adjustCrop, dimensions, fullFrame, rotateFrame } from './framing'

describe('Photo framing', () => {
  it('rotates a selected region without losing the original coordinates', () => {
    const frame = { turns: 0, crop: { x: 0.1, y: 0.3, w: 0.5, h: 0.4 } }
    const turned = rotateFrame(frame)
    expect(turned.turns).toBe(1)
    expect(turned.crop.x).toBeCloseTo(0.3)
    expect(turned.crop.y).toBeCloseTo(0.1)
    expect(dimensions({ width: 1200, height: 800 }, frame)).toMatchObject({
      width: 600,
      height: 320,
      left: 120,
      top: 240,
    })
    expect(dimensions({ width: 1200, height: 800 }, turned)).toMatchObject({
      width: 320,
      height: 600,
      left: 240,
      top: 120,
    })
    const back = rotateFrame(rotateFrame(rotateFrame(turned)))
    expect(dimensions({ width: 1200, height: 800 }, back)).toEqual(
      dimensions({ width: 1200, height: 800 }, frame),
    )
  })
  it('keeps drags within the photo and never collapses a crop', () => {
    const crop = adjustCrop(fullFrame.crop, 'nw', 0.12, 0.12)
    const smaller = adjustCrop(crop, 'se', -0.24, -0.24)
    const moved = adjustCrop(smaller, 'move', -1, 1)
    expect(moved.x).toBeCloseTo(0)
    expect(moved.y + moved.h).toBeCloseTo(1)
    for (const handle of ['nw', 'ne', 'se', 'sw', 'move'] as const) {
      for (const x of [-2, -0.4, 0, 0.4, 2])
        for (const y of [-2, -0.4, 0, 0.4, 2]) {
          const next = adjustCrop(smaller, handle, x, y)
          expect(next.x).toBeGreaterThanOrEqual(0)
          expect(next.y).toBeGreaterThanOrEqual(0)
          expect(next.w).toBeGreaterThan(0.08)
          expect(next.h).toBeGreaterThan(0.08)
          expect(next.w + next.x).toBeLessThanOrEqual(1.000001)
          expect(next.h + next.y).toBeLessThanOrEqual(1.000001)
        }
    }
    expect(dimensions({ width: 1, height: 1 }, { turns: 1, crop: smaller })).toMatchObject({
      width: 1,
      height: 1,
    })
  })
})
