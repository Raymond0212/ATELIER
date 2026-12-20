import { describe, expect, it } from 'vitest'
import { prototype } from '../../tests/wardrobes'
import { parseSnapshot } from '../storage/schema'
import { initial } from './collection'
import { currentPieces, putPiece, saveLook, wearLook } from './wardrobe'

describe('Personal closets', () => {
  it('starts empty with no implied recommendations or locks', () => {
    expect(initial.closet).toEqual([])
    expect(initial.saved).toEqual([])
    expect(initial.locks).toEqual([])
    expect(Object.values(initial.outfit)).toEqual([null, null, null, null, null, null])
  })
  it('removes untouched starter items but keeps personal edits, selected pieces and every saved look', () => {
    const own = { ...prototype.closet[4], name: 'My shirt', id: 'mine', photo: 'my-photo' }
    const edited = { ...prototype.closet[0], name: 'Reworked cap' }
    const wardrobe = saveLook(putPiece(putPiece(saveLook(prototype, 'First look'), own), edited))
    const input = { revision: 19, wardrobe: { ...wardrobe, locks: ['top', 'bottom'] } }
    const { wardrobe: clean } = parseSnapshot(input)
    expect(clean.closet).toEqual([own, { ...edited, id: wardrobe.outfit.hat }])
    expect(clean.locks).toEqual(['top'])
    expect(currentPieces(clean)).toHaveLength(2)
    expect(clean.saved).toEqual(wardrobe.saved)
    expect(clean.saved[1].name).toBe('First look')
    for (const look of clean.saved) expect(wearLook(clean, look)).toEqual(clean)
    expect(parseSnapshot({ revision: 20, wardrobe: clean }).wardrobe).toEqual(clean)
    expect(input.wardrobe.closet).toHaveLength(11)
  })
  it('replaces a selected sample with another owned item while respecting an omitted hat', () => {
    const own = { ...prototype.closet[3], id: 'mine', photo: null }
    const state = {
      ...prototype,
      closet: [...prototype.closet, own],
      outfit: { ...prototype.outfit, hat: null },
    }
    const { wardrobe } = parseSnapshot({ wardrobe: state, revision: 1 })
    expect(wardrobe.outfit).toEqual({ ...initial.outfit, top: 'mine' })
  })
})
