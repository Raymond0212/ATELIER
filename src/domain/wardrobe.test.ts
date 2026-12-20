import { describe, expect, it } from 'vitest'
import { owned as initial } from '../../tests/wardrobes'
import type { Piece, Wardrobe } from './types'
import {
  currentPieces,
  putPiece,
  removePiece,
  restoreBookmark,
  savedLook,
  saveLook,
  shift,
  wearLook,
} from './wardrobe'

const custom: Piece = {
  id: 'custom',
  name: 'Wool coat',
  category: 'top',
  tone: 'neutral',
  weather: 'cool',
  style: 'smart',
  photo: 'photo1',
}
const locked: Wardrobe = { ...initial, locks: ['top', 'bottom'] }

describe('Changing the look', () => {
  it('swipes wrap at both ends and do not replace locked garments', () => {
    const prior = shift(initial, 'top', -1)
    expect(prior.outfit.top).toBe('owned-c4')
    expect(shift(prior, 'top', 1).outfit.top).toBe('owned-c1')
    expect(shift(locked, 'bottom', 1).outfit.bottom).toBe('owned-p1')
  })
  it('shows a newly added piece in its row unless locked', () => {
    expect(putPiece(initial, custom).outfit.top).toBe('custom')
    const changed = putPiece(locked, custom)
    expect(changed.outfit).toEqual(locked.outfit)
    expect(changed.closet[0].id).toBe('custom')
  })
  it('deletes by stable id, clearing only the relevant lock and refilling the empty row', () => {
    const next = removePiece(locked, 'owned-c1')
    expect(next.locks).toEqual(['bottom'])
    expect(next.outfit).toEqual({
      outerwear: null,
      hat: 'owned-h1',
      top: 'owned-c2',
      bottom: 'owned-p1',
      dress: null,
      shoes: 'owned-s1',
    })
    expect(removePiece(next, 'owned-h2').outfit).toEqual(next.outfit)
    expect(removePiece(removePiece(next, 'owned-h2'), 'owned-h1').outfit.hat).toBeNull()
  })
  it('editing an unrelated piece keeps the current outfit', () => {
    const updated = putPiece(locked, { ...initial.closet[1], name: 'Updated' })
    expect(updated.outfit).toEqual(initial.outfit)
    expect(updated.closet[1].name).toBe('Updated')
    expect(initial.closet[1].name).not.toBe('Updated')
  })
})
describe('Archiving looks', () => {
  it('can save a combination only once and allows blank categories', () => {
    const withoutHat = { ...initial, outfit: { ...initial.outfit, hat: null } }
    const state = saveLook(withoutHat)
    expect(state.saved[0].pieces.map((p) => p.id)).toEqual(['owned-c1', 'owned-p1', 'owned-s1'])
    expect(saveLook(state).saved).toHaveLength(1)
    expect(savedLook(state)).toEqual(state.saved[0])
    expect(savedLook(shift(state, 'bottom', 1))).toBeUndefined()
  })
  it('never saves an empty set', () => {
    const empty: Wardrobe = {
      ...initial,
      closet: [],
      outfit: { outerwear: null, hat: null, top: null, bottom: null, dress: null, shoes: null },
    }
    expect(saveLook(empty).saved).toHaveLength(0)
  })
  it('retains a deleted item in Saved until the look is removed, and can restore it', () => {
    const state = saveLook(putPiece(initial, custom))
    const changed = removePiece(state, 'custom')
    expect(changed.saved[0].pieces[1]).toEqual(custom)
    expect(currentPieces(changed)).not.toContainEqual(custom)
    const restored = wearLook({ ...changed, locks: ['top'] }, changed.saved[0])
    expect(currentPieces(restored)).toContainEqual(custom)
    expect(restored.closet).toHaveLength(11)
    expect(restored.locks).toEqual([])
  })
})

describe('Undo an unsaved look', () => {
  it('restores the exact bookmark while preserving later changes and avoiding duplicates', () => {
    const stored = saveLook(initial, 'Gallery opening')
    const removed = stored.saved[0]
    const next = shift(initial, 'top', 1)
    const restored = restoreBookmark(next, removed)
    expect(restored?.saved).toEqual(stored.saved)
    expect(restored?.outfit).toEqual(next.outfit)
    expect(restoreBookmark(stored, removed)).toBeNull()
    expect(restoreBookmark(saveLook(initial, 'Other name'), removed)).toBeNull()
  })
  it('cannot bring back references that were deleted or edited after removal', () => {
    const personal = putPiece(initial, custom)
    const removed = saveLook(personal, 'Rainy day').saved[0]
    expect(restoreBookmark(removePiece(personal, custom.id), removed)).toBeNull()
    expect(restoreBookmark(putPiece(personal, { ...custom, photo: null }), removed)).toBeNull()
  })
})
