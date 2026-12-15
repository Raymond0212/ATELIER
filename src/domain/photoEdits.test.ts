import { describe, expect, it } from 'vitest'
import { owned } from '../../tests/wardrobes'
import { applyPhotoEdits } from './photoEdits'
import { saveLook } from './wardrobe'

const base = saveLook(owned)
const state = {
  ...base,
  calendar: [{ date: '2026-12-15', status: 'worn' as const, look: base.saved[0] }],
}
const [hat, top] = base.saved[0].pieces

describe('existing photo edits', () => {
  it('updates every reference and preserves the old shade choice when only pixels change', () => {
    const next = applyPhotoEdits(state, [
      { piece: top, key: 'new-photo' },
      { piece: hat, colors: ['#202034'] },
    ])
    expect(next.outfit).toBe(state.outfit)
    expect(next.saved[0].pieces[1]).toEqual({ ...top, photo: 'new-photo' })
    expect(next.calendar?.[0].look.pieces[0].colors).toEqual(['#202034'])
    expect(next.calendar?.[0].look.pieces[0].photo).toEqual(hat.photo)
    expect(next.closet.find((p) => p.id === top.id)).toBe(next.saved[0].pieces[1])
    expect(next.calendar?.[0].look.pieces[1]).toBe(next.saved[0].pieces[1])
    expect(state.saved[0].pieces[1].photo).toEqual(top.photo)
  })

  it('rejects a whole stale batch, duplicate edits and no-ops', () => {
    const edit = { piece: top, key: 'new-id' }
    expect(applyPhotoEdits(state, [edit, { piece: { ...hat, name: 'stale' }, key: 'two' }])).toBe(
      state,
    )
    expect(applyPhotoEdits(state, [edit, edit])).toBe(state)
    expect(applyPhotoEdits(state, [{ piece: hat, colors: [] }])).toBe(state)
    expect(applyPhotoEdits(state, [])).toBe(state)
  })
})
