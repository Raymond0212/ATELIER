import { describe, expect, it } from 'vitest'
import { parseSnapshot } from '../storage/schema'
import { initial } from './collection'
import { bestFit, match, shuffle } from './matching'
import { organize } from './organize'
import { faceScore } from './personal'
import type { Piece, Wardrobe } from './types'
import { currentPieces, putPiece, removePiece, saveLook, shift, wearLook } from './wardrobe'

function garment(category: Piece['category'], id: string): Piece {
  return {
    category,
    id: id.replaceAll(' ', '-'),
    name: id,
    photo: null,
    style: 'smart',
    tone: 'cool',
    colors: ['#253666'],
    weather: 'mild',
  }
}
const top = garment('top', 'Silk cami')
const bottom = garment('bottom', 'Pleated skirt')
const dress = garment('dress', 'Tea dress')
const shoes = garment('shoes', 'Pumps')
const hat = garment('hat', 'Cap')
const separates = [top, bottom, hat, shoes].reduce(putPiece, initial)
const dressed = putPiece(separates, dress)
function read(wardrobe: unknown) {
  return parseSnapshot({ revision: 3, wardrobe }).wardrobe
}
describe('One dress covers the top and bottom', () => {
  it('replaces both separates and still wears each accessory exactly once', () => {
    expect(currentPieces(dressed)).toEqual([hat, dress, shoes])
    expect(dressed.outfit).toEqual({
      outerwear: null,
      hat: hat.id,
      top: null,
      bottom: null,
      dress: dress.id,
      shoes: shoes.id,
    })
    expect(read(dressed)).toEqual(dressed)
    expect(match(currentPieces(dressed), dressed.preferences)).toEqual(
      match([hat, dress, shoes], dressed.preferences),
    )
    expect(faceScore(dress, { swatch: '#ae7b60', effect: 'soft', warmth: 'any' })).toEqual(
      faceScore(top, { swatch: '#ae7b60', effect: 'soft', warmth: 'any' }),
    )
  })
  it('never silently breaks a conflicting lock while adding another garment', () => {
    for (const category of ['top', 'bottom'] as const) {
      const pinned = { ...separates, locks: [category] }
      const next = putPiece(pinned, dress)
      expect(next.closet[0]).toEqual(dress)
      expect(next.outfit).toEqual(pinned.outfit)
      expect(bestFit(next.closet, next)).toEqual(pinned.outfit)
    }
    const pinned: Wardrobe = { ...dressed, locks: ['dress'] }
    expect(putPiece(pinned, garment('top', 'Tee')).outfit).toEqual(dressed.outfit)
    expect(shift(pinned, 'bottom', 1)).toBe(pinned)
    expect(shuffle(pinned.closet, pinned)).toEqual(dressed.outfit)
  })
  it('returns to separates together when a top or bottom is chosen', () => {
    const skirt = garment('bottom', 'Long skirt')
    const tee = garment('top', 'Tee')
    expect(currentPieces(putPiece(dressed, skirt))).toEqual([hat, top, skirt, shoes])
    expect(currentPieces(putPiece(dressed, tee))).toEqual([hat, tee, bottom, shoes])
  })
  it('scores only the chosen silhouette and respects weather and a pinned accessory', () => {
    const warm: Piece = { ...dress, id: 'Summer dress', weather: 'warm' }
    const cool: Wardrobe = {
      ...putPiece(dressed, warm),
      preferences: { ...initial.preferences, weather: 'cool' },
      locks: ['shoes'],
    }
    expect(bestFit(cool.closet, cool)).toEqual(dressed.outfit)
    expect(shuffle(cool.closet, cool)).toEqual(dressed.outfit)
    const other = putPiece(cool, garment('top', 'Shirt'))
    expect(shuffle(other.closet, other).dress).toBeNull()
    expect(bestFit(other.closet, other).dress).toBeNull()
  })
  it('allows a solo dress bookmark without inventing a pair score', () => {
    const single = putPiece(initial, dress)
    const saved = saveLook(single, 'Cocktail')
    expect(saved.saved[0]?.pieces).toEqual([dress])
    expect(read(saved)).toEqual(saved)
    expect(saveLook(saved)).toBe(saved)
    expect(match([dress], single.preferences)).toBeNull()
    expect(saveLook(putPiece(initial, top)).saved).toHaveLength(0)
    expect(() => read({ ...saved, saved: [{ ...saved.saved[0], pieces: [top] }] })).toThrow()
  })
  it('restores a dress with a saved look and only fills available rows on unarchive', () => {
    const saved = saveLook(dressed)
    const moved = organize({ ...saved, locks: ['shoes', 'dress'] }, [dress], { kind: 'archive' })
    expect(currentPieces(moved)).toEqual(currentPieces(separates))
    expect(moved.locks).toEqual(['shoes'])
    expect(organize(moved, [dress], { kind: 'restore' }).outfit).toEqual(moved.outfit)
    expect(wearLook(moved, moved.saved[0]).outfit).toEqual(dressed.outfit)
    expect(removePiece(saved, dress.id).outfit).toEqual(separates.outfit)
    const onlyDress = organize(saved, [top, bottom], { kind: 'archive' })
    expect(organize(onlyDress, [top, bottom], { kind: 'restore' }).outfit).toEqual(dressed.outfit)
  })
  it('rejects incompatible live and saved combinations', () => {
    expect(() => read({ ...dressed, outfit: { ...dressed.outfit, top: top.id } })).toThrow()
    const saved = saveLook(dressed)
    expect(() =>
      read({ ...saved, saved: [{ ...saved.saved[0], pieces: [dress, bottom] }] }),
    ).toThrow()
  })
  it('recognizes the legacy slot everywhere without renaming a user’s garment', () => {
    const legacy = { ...bottom, name: 'Work pants', category: 'pants', photo: 'photo_3' }
    const old = {
      ...separates,
      closet: [top, legacy],
      locks: ['pants'],
      outfit: { hat: null, top: top.id, pants: legacy.id, shoes: null },
      saved: [
        {
          id: 'a',
          name: 'Custom',
          created: 1,
          preferences: initial.preferences,
          pieces: [top, legacy],
        },
      ],
      archived: [{ ...legacy, id: 'old' }],
    }
    const next = read(old)
    expect(next.closet[1]).toEqual({ ...legacy, category: 'bottom' })
    expect(next.outfit).toEqual({ ...initial.outfit, top: top.id, bottom: legacy.id })
    expect(next.locks).toEqual(['bottom'])
    expect(next.saved[0].pieces[1]).toEqual(next.closet[1])
    expect(next.archived?.[0].category).toBe('bottom')
    expect(read(next)).toEqual(next)
  })
})
