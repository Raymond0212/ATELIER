import { describe, expect, it } from 'vitest'
import { owned } from '../../tests/wardrobes'
import { changeDay, wearStats } from './calendar'
import { organize } from './organize'
import { laundryInLook } from './references'
import type { Piece, Wardrobe } from './types'
import { currentPieces, putPiece, restoreBookmark, saveLook, wearLook } from './wardrobe'

const jacket: Piece = {
  ...owned.closet[4],
  id: 'coat',
  category: 'outerwear',
  price: { currency: 'CNY', minor: 8000 },
}
const saved = saveLook(putPiece(owned, jacket), 'Working day')
const today = '2026-12-18'
const look = saved.saved[0]
const wardrobe: Wardrobe = {
  ...changeDay(saved, today, today, { status: 'worn', look }),
  locks: ['outerwear', 'top', 'bottom'],
}
const shirt = owned.closet[2]
const wash = { kind: 'wash' as const }
const clean = { kind: 'clean' as const }
const dirty = organize(wardrobe, [shirt, jacket], wash)

describe('Laundry', () => {
  it('sets aside selected pieces, releases affected locks and retains saved and calendar history', () => {
    expect(dirty.laundry).toEqual([jacket, shirt])
    expect(dirty.archived).toBeUndefined()
    expect(dirty.closet).not.toContain(shirt)
    expect(dirty.outfit.top).not.toBe(shirt.id)
    expect(dirty.outfit.outerwear).toBeNull()
    expect(dirty.locks).toEqual(['bottom'])
    expect(dirty.saved).toBe(wardrobe.saved)
    expect(dirty.calendar).toBe(wardrobe.calendar)
    expect(wearStats(dirty, today).get(shirt.id)?.count).toBe(1)
    expect(currentPieces(dirty).map((p) => p.id)).not.toContain(shirt.id)
    expect(laundryInLook(dirty, look)).toEqual([jacket, shirt])
    expect(restoreBookmark({ ...dirty, saved: [] }, look)?.saved[0]).toBe(look)
  })
  it('never silently wears a dirty garment and does not override a chosen alternative when cleaning', () => {
    expect(wearLook(dirty, look)).toBe(dirty)
    const partial = organize(dirty, [shirt], clean)
    expect(partial.laundry).toEqual([jacket])
    expect(partial.outfit).toEqual(dirty.outfit)
    expect(wearLook(partial, look)).toBe(partial)
    const restored = organize(partial, [jacket], clean)
    expect(restored.laundry?.length ?? 0).toBe(0)
    expect(restored.closet[0].price).toEqual(jacket.price)
    expect(restored.outfit.top).toBe(dirty.outfit.top)
    expect(wearLook(restored, look).outfit).toEqual(wardrobe.outfit)
  })
  it('handles a whole closet, independent archive and stale selections', () => {
    const empty = organize(wardrobe, wardrobe.closet, wash)
    expect(empty.closet).toHaveLength(0)
    expect(empty.locks).toEqual([])
    expect(currentPieces(empty)).toEqual([])
    expect(organize(empty, wardrobe.closet, clean).closet).toEqual(wardrobe.closet)
    expect(organize(dirty, [jacket], wash)).toBe(dirty)
    expect(organize(dirty, [jacket], { kind: 'restore' })).toBe(dirty)
    expect(organize(dirty, [{ ...jacket, price: undefined }], clean)).toBe(dirty)
    expect(organize(dirty, [shirt, shirt], clean)).toBe(dirty)
    const archived = organize(dirty, [owned.closet[0]], { kind: 'archive' })
    expect(archived.laundry).toBe(dirty.laundry)
    expect(organize(archived, [owned.closet[0]], clean)).toBe(archived)
  })
})
