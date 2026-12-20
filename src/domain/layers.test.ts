import { describe, expect, it } from 'vitest'
import { owned } from '../../tests/wardrobes'
import { parseSnapshot } from '../storage/schema'
import { currentLook, wearStats } from './calendar'
import { fabricPairs } from './fabricPairs'
import { bestFit, shuffle } from './matching'
import { organize } from './organize'
import { nearFace } from './personal'
import { planOutfits } from './plan'
import type { Piece, Wardrobe } from './types'
import {
  changeBase,
  currentPieces,
  putPiece,
  saveLook,
  shift,
  wearLook,
  wearPiece,
} from './wardrobe'

const coat: Piece = {
  ...owned.closet[0],
  id: 'pea',
  name: 'Peacoat',
  category: 'outerwear',
  photo: null,
  weather: 'cool',
  colors: ['#182235'],
}
const blazer: Piece = { ...coat, id: 'linen', name: 'Linen blazer', weather: 'warm' }
const dress: Piece = { ...coat, category: 'dress', id: 'maxi', name: 'Maxi' }
const state = putPiece(putPiece(owned, blazer), coat)

describe('Outerwear over a base', () => {
  it('wears a layer once and keeps it when switching between a dress and separates', () => {
    expect(currentPieces(state).map((p) => p.id)).toEqual([
      'owned-h1',
      'pea',
      'owned-c1',
      'owned-p1',
      'owned-s1',
    ])
    const evening = putPiece(state, dress)
    expect(currentPieces(evening).map((p) => p.id)).toEqual(['owned-h1', 'pea', 'maxi', 'owned-s1'])
    expect(changeBase(evening, false).outfit.outerwear).toBe('pea')
    expect(shift(state, 'outerwear', 1).outfit.outerwear).toBe('linen')
    expect(nearFace(coat)).toBe(true)
    expect(fabricPairs(state, '#222222', 'top', 'quiet').map((p) => p.piece)).toContain(coat)
  })

  it('honors an omitted or pinned layer in suggestions and brings it back on request', () => {
    const summer: Wardrobe = { ...state, preferences: { style: 'all', weather: 'warm' } }
    expect(bestFit(summer.closet, summer).outerwear).toBe('linen')
    const locked: Wardrobe = { ...summer, locks: ['outerwear'] }
    expect(bestFit(locked.closet, locked).outerwear).toBe('pea')
    expect(shift(locked, 'outerwear', 1)).toBe(locked)
    const light = wearPiece(summer, 'outerwear', null)
    expect(currentPieces(light)).not.toContain(coat)
    expect(bestFit(light.closet, light).outerwear).toBeNull()
    expect(shuffle(light.closet, light).outerwear).toBeNull()
    expect(planOutfits(light, light.preferences).every((look) => !look.outfit.outerwear)).toBe(true)
    expect(planOutfits(light, light.preferences, coat)[0].outfit.outerwear).toBe('pea')
    expect(shift(light, 'outerwear', 1).outfit.outerwear).toBe('pea')
  })

  it('preserves five-piece bookmarks, linked edits, locks and wear counts through storage', () => {
    const saved = saveLook(
      { ...state, locks: ['hat', 'outerwear', 'top', 'bottom', 'shoes'] },
      'Rain',
    )
    const look = currentLook(saved)
    if (!look) throw Error('Missing look')
    const date = '2026-12-20'
    const snapshot = parseSnapshot({
      revision: 3,
      wardrobe: { ...saved, calendar: [{ date, look, status: 'worn' }] },
    }).wardrobe
    expect(snapshot.saved[0].pieces).toHaveLength(5)
    expect(snapshot.locks).toHaveLength(5)
    const renamed = putPiece(snapshot, { ...coat, name: 'Navy coat' })
    expect(renamed.calendar?.[0].look.pieces.map((p) => p.name)).toContain('Navy coat')
    const moved = organize(renamed, [renamed.closet[0]], { kind: 'archive' })
    expect(moved.outfit.outerwear).toBe('linen')
    expect(moved.locks).not.toContain('outerwear')
    expect(wearStats(moved, date).get('pea')).toEqual({ count: 1, last: date })
    expect(wearLook(moved, moved.saved[0]).outfit).toEqual(state.outfit)
  })
  it('leaves old wardrobes unlayered and rejects an invalid layer or repeated layer in a look', () => {
    const legacy = {
      ...owned,
      outfit: {
        hat: 'owned-h1',
        top: 'owned-c1',
        bottom: 'owned-p1',
        dress: null,
        shoes: 'owned-s1',
      },
    }
    expect(parseSnapshot({ revision: 1, wardrobe: legacy }).wardrobe.outfit.outerwear).toBeNull()
    const read = (wardrobe: unknown) => parseSnapshot({ revision: 2, wardrobe })
    expect(() => read({ ...state, outfit: { ...state.outfit, outerwear: 'owned-c1' } })).toThrow()
    const look = saveLook(state).saved[0]
    expect(() => read({ ...state, saved: [{ ...look, pieces: [coat, blazer] }] })).toThrow()
  })
})
