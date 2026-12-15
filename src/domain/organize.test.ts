import { parse } from 'valibot'
import { describe, expect, it } from 'vitest'
import { owned } from '../../tests/wardrobes'
import { wardrobeSchema } from '../storage/schema'
import { organize } from './organize'
import type { Piece, Wardrobe } from './types'
import { currentPieces, putPiece, restoreBookmark, saveLook, wearLook } from './wardrobe'

const [hat, , top, other] = owned.closet
const work: Piece = {
  ...top,
  name: 'Work shirt',
  seasons: ['autumn'],
  occasions: ['work'],
  colors: ['#3d4940', '#b09268'],
}
const collection: Wardrobe = {
  ...saveLook(putPiece(owned, work), 'Lunch break'),
  locks: ['top', 'hat'],
}

describe('Organizing the personal closet', () => {
  it('adds and removes only selected tags and keeps saved references current', () => {
    const result = organize(collection, [work, hat], {
      kind: 'tags',
      mode: 'add',
      seasons: ['winter', 'spring', 'autumn'],
      occasions: ['work', 'evening'],
    })
    const updated = {
      ...work,
      seasons: ['spring', 'autumn', 'winter'],
      occasions: ['work', 'evening'],
    }
    expect(result.closet).toContainEqual(updated)
    expect(result.saved[0].pieces).toContainEqual(updated)
    expect(result.closet.find((p) => p.id === hat.id)?.occasions).toEqual(['work', 'evening'])
    expect(result.closet).toContainEqual(other)
    expect(result.locks).toEqual(['top', 'hat'])
    expect(result.outfit).toEqual(collection.outfit)
    const changed = result.closet.filter((p) => p.id === work.id || p.id === hat.id)
    const after = organize(result, changed, {
      kind: 'tags',
      mode: 'remove',
      seasons: ['winter', 'summer'],
      occasions: ['work', 'evening'],
    })
    expect(after.closet.find((p) => p.id === work.id)?.seasons).toEqual(['spring', 'autumn'])
    expect(after.closet.find((p) => p.id === work.id)?.occasions).toBeUndefined()
    expect(after.saved[0].pieces.find((p) => p.id === work.id)?.occasions).toBeUndefined()
    expect(after.closet.map((p) => p.id)).toEqual(collection.closet.map((p) => p.id))
    expect(parse(wardrobeSchema, after)).toEqual(after)
    expect(collection.closet).toContainEqual(work)
  })
  it('archiving several pieces of one kind cannot leave an archived piece selected', () => {
    const result = organize(collection, [work, other], { kind: 'archive' })
    expect(result.archived).toEqual([work, other])
    expect(result.closet).not.toContainEqual(work)
    expect(result.closet).not.toContainEqual(other)
    expect(result.saved).toEqual(collection.saved)
    expect(result.outfit.top).toBe(result.closet.find((p) => p.category === 'top')?.id)
    expect(result.locks).toEqual(['hat'])
    expect(parse(wardrobeSchema, result)).toEqual(result)
    const partial = organize(result, [work], { kind: 'restore' })
    expect(partial.archived).toEqual([other])
    expect(partial.closet).toContainEqual(work)
    expect(partial.outfit).toEqual(result.outfit)
    expect(partial.saved).toEqual(collection.saved)
  })
  it('can restore a look containing archived pieces without duplicating a photo or item', () => {
    const state = organize(collection, [work, other], { kind: 'archive' })
    const [look] = state.saved
    const undone = restoreBookmark({ ...state, saved: [] }, look)
    expect(undone?.saved).toEqual([look])
    const worn = wearLook(state, look)
    expect(worn.archived).toEqual([other])
    expect(currentPieces(worn)).toEqual(look.pieces)
    expect(worn.closet.filter((p) => p.id === work.id)).toEqual([work])
    expect(parse(wardrobeSchema, worn)).toEqual(worn)
  })
  it('handles a completely archived closet and repopulates only empty outfit slots on restore', () => {
    const result = organize(collection, collection.closet, { kind: 'archive' })
    expect(result.closet).toEqual([])
    expect(currentPieces(result)).toEqual([])
    expect(result.locks).toEqual([])
    const restored = organize(result, [work, other], { kind: 'restore' })
    expect(restored.closet).toEqual([work, other])
    expect(currentPieces(restored)).toEqual([work])
    expect(parse(wardrobeSchema, restored)).toEqual(restored)
  })
  it('leaves deliberate omissions alone when returning an extra hat', () => {
    const state = { ...collection, locks: [], outfit: { ...collection.outfit, hat: null } }
    const restored = organize(organize(state, [hat], { kind: 'archive' }), [hat], {
      kind: 'restore',
    })
    expect(restored.outfit.hat).toBe(null)
  })
  it('makes no partial changes if a target went stale, was already moved, or no tag changed', () => {
    const before = organize(collection, [hat], { kind: 'archive' })
    expect(organize(before, [work, hat], { kind: 'archive' })).toBe(before)
    expect(organize(before, [other, hat], { kind: 'restore' })).toBe(before)
    expect(organize(before, [work], { kind: 'tags', mode: 'add', occasions: ['work'] })).toBe(
      before,
    )
    expect(organize(before, [other, top], { kind: 'tags', mode: 'add', seasons: ['winter'] })).toBe(
      before,
    )
    expect(organize(before, [], { kind: 'archive' })).toBe(before)
    expect(organize(before, [work, work], { kind: 'archive' })).toBe(before)
  })
})
