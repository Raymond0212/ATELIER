import { describe, expect, it } from 'vitest'
import { owned } from '../../tests/wardrobes'
import * as board from './board'
import type { Category } from './types'
import { currentPieces } from './wardrobe'

const frames = [
  { category: 'hat', width: 480, height: 295 },
  { category: 'top', width: 510, height: 570 },
  { category: 'bottom', width: 280, height: 805 },
  { category: 'shoes', width: 765, height: 346 },
  { category: 'dress', width: 364, height: 1010 },
  { category: 'outerwear', width: 750, height: 770 },
] as const
function framesFor(...categories: Category[]) {
  return frames.filter((frame) => categories.includes(frame.category))
}
describe('Outfit board', () => {
  it('fits every real garment without cropping, overlap or stretching in both compositions', () => {
    for (const layout of ['spread', 'grid'] as const) {
      for (let i = 1; i < 2 ** frames.length; i++) {
        const parts = frames.filter((_, j) => i & (1 << j))
        if (
          parts.some((p) => p.category === 'dress') &&
          parts.some((p) => p.category === 'top' || p.category === 'bottom')
        )
          continue
        const result = board.compose(parts, layout)
        expect(result).toHaveLength(parts.length)
        for (const { category, photo, cell } of result) {
          const original = parts.find((p) => p.category === category)
          if (!original) throw new Error('Unexpected frame')
          expect(photo.w / photo.h).toBeCloseTo(original.width / original.height, 5)
          expect(photo.x).toBeGreaterThanOrEqual(cell.x - 0.001)
          expect(photo.y).toBeGreaterThanOrEqual(cell.y - 0.001)
          expect(photo.x + photo.w).toBeLessThanOrEqual(cell.x + cell.w + 0.001)
          expect(photo.y + photo.h).toBeLessThanOrEqual(cell.y + cell.h + 0.001)
          expect(cell.x).toBeGreaterThan(0)
          expect(cell.y).toBeGreaterThan(0)
          expect(cell.x + cell.w).toBeLessThan(1080)
          expect(cell.y + cell.h).toBeLessThan(1350)
          for (const other of result) {
            if (other.category === category) continue
            const box = other.cell
            expect(
              cell.x + cell.w <= box.x ||
                cell.y + cell.h <= box.y ||
                box.x + box.w <= cell.x ||
                box.y + box.h <= cell.y,
            ).toBe(true)
          }
        }
      }
    }
  })
  it('gives the full drop of a dress and long bottoms room even with shoes', () => {
    for (const garment of ['dress', 'bottom'] as const) {
      const parts =
        garment === 'dress'
          ? framesFor('dress', 'shoes', 'hat')
          : framesFor('top', 'bottom', 'shoes')
      const result = board.compose(parts, 'spread')
      expect(result.find((p) => p.category === garment)?.photo.h).toBeGreaterThan(820)
      expect(result.find((p) => p.category === 'shoes')?.photo.w).toBeGreaterThan(300)
    }
  })
  it('respects pins and weather, and keeps the original as an available selection', () => {
    const state = {
      ...owned,
      locks: ['bottom'] as Category[],
      preferences: { ...owned.preferences, weather: 'cool' as const },
    }
    const pieces = currentPieces(state)
    const bottom = pieces.find((p) => p.category === 'bottom')
    if (!bottom) throw new Error('Missing bottom')
    expect(board.boardChoices(state, bottom)).toEqual([bottom])
    const original = pieces.find((p) => p.category === 'top')
    if (!original) throw new Error('Missing top')
    expect(board.boardChoices(state, original).map((p) => p.name)).toEqual([
      'Olive Twill Overshirt',
      'Crisp White Oxford',
      'Navy Merino Crewneck',
    ])
  })
})
