import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { owned } from '../../tests/wardrobes'
import { changeDay } from '../domain/calendar'
import { organize } from '../domain/organize'
import { selectWardrobe } from '../domain/selection'
import type { Wardrobe } from '../domain/types'
import { putPiece, removePiece, saveLook } from '../domain/wardrobe'
import { createBackup, readBackup } from './backup'
import { mergeBackup } from './merge'
import { isDamaged, parseSnapshot } from './schema'

const price = { currency: 'CNY' as const, minor: 45678 }
const date = '2026-01-20'
const look = saveLook(owned, 'Market')
const state = putPiece(changeDay(look, date, date, { look: look.saved[0], status: 'worn' }), {
  ...owned.closet[2],
  price,
})
const top = state.closet[2]
const fileFor = async (state: Wardrobe, selection = false) => {
  const file = await createBackup(
    state,
    async () => undefined,
    selection ? 'selection' : 'wardrobe',
  )
  const json = strFromU8(unzipSync(new Uint8Array(await file.arrayBuffer()))['wardrobe.json'])
  return { file, data: JSON.parse(json), json }
}
const zip = (data: unknown) =>
  new Blob([zipSync({ 'wardrobe.json': strToU8(JSON.stringify(data)) }, { level: 0 })])

describe('Price retention and transfers', () => {
  it('keeps edits linked, including calendar-only and archived items, in snapshots and full backups', async () => {
    expect(top.price).toEqual(price)
    expect(state.saved[0].pieces.find((p) => p.id === top.id)?.price).toEqual(price)
    expect(state.calendar?.[0].look.pieces.find((p) => p.id === top.id)?.price).toEqual(price)
    const retained = removePiece({ ...state, saved: [] }, top.id)
    for (const wardrobe of [state, organize(state, [top], { kind: 'archive' }), retained]) {
      const { file, data } = await fileFor(wardrobe)
      expect(data.version).toBe(6)
      expect((await readBackup(file)).wardrobe).toEqual(wardrobe)
      await expect(readBackup(zip({ ...data, version: 5 }))).rejects.toThrow()
      await expect(readBackup(zip({ ...data, selection: true }))).rejects.toThrow()
      expect(parseSnapshot({ revision: 2, wardrobe }).wardrobe).toEqual(wardrobe)
    }
    const cleared = putPiece(state, { ...top, price: undefined })
    expect((await fileFor(cleared)).data.version).toBe(4)
    expect((await fileFor(cleared)).json).not.toContain('"price"')
  })

  it('omits price even from nested looks in selection files, without mutating the original', async () => {
    const wardrobe = { ...state, locks: ['top'] as const }
    const selected = selectWardrobe(state, state.saved[0].pieces, false)
    if (!selected) throw Error('Expected selection')
    const archive = organize(state, [top], { kind: 'archive' })
    const archived = selectWardrobe(archive, [top], true)
    expect(JSON.stringify(selected)).not.toContain('"price"')
    expect(JSON.stringify(archived)).not.toContain('"price"')
    for (const sample of [selected, { ...wardrobe, locks: [...wardrobe.locks] }]) {
      const { file, json, data } = await fileFor(sample, true)
      expect(json).not.toContain('"price"')
      expect(json).not.toContain('45678')
      expect(data.version).toBe(3)
      expect((await readBackup(file)).wardrobe.locks).toEqual([])
    }
    expect(top.price).toEqual(price)
    const priced = await fileFor({ ...state, calendar: undefined })
    await expect(readBackup(zip({ ...priced.data, selection: true }))).rejects.toThrow()
  })

  it('preserves local purchase data on an otherwise identical incoming look', async () => {
    const local = { ...state, saved: [], calendar: undefined }
    const transfer = await readBackup((await fileFor(state, true)).file)
    const result = mergeBackup(local, transfer)
    expect(result.conflicts).toBe(0)
    expect(result.added.looks).toBe(1)
    expect(result.wardrobe.saved[0].pieces.find((p) => p.id === top.id)?.price).toEqual(price)
    expect(isDamaged({ revision: 1, wardrobe: result.wardrobe })).toBe(false)
    const incoming = putPiece(state, { ...top, price: { currency: 'JPY', minor: 1200 } })
    const mixed = mergeBackup(local, await readBackup((await fileFor(incoming)).file))
    expect(mixed.daysAdded).toBe(1)
    expect(mixed.wardrobe.calendar?.[0].look.pieces.find((p) => p.id === top.id)?.price).toEqual(
      price,
    )
    expect(isDamaged({ revision: 1, wardrobe: mixed.wardrobe })).toBe(false)
  })

  it('guards invalid amounts, currencies and inconsistent linked copies', async () => {
    const { data } = await fileFor(state)
    data.wardrobe.closet[2].price.minor++
    await expect(readBackup(zip(data))).rejects.toThrow()
    for (const invalid of [
      null,
      { minor: -1, currency: 'USD' },
      { minor: 1.1, currency: 'EUR' },
      { minor: 1e15, currency: 'USD' },
      { minor: 2, currency: 'XXX' },
      { minor: '1', currency: 'USD' },
    ]) {
      const bad = {
        ...owned,
        closet: owned.closet.map((p, i) => (i ? p : { ...p, price: invalid })),
      }
      expect(isDamaged({ revision: 2, wardrobe: bad })).toBe(true)
    }
  })
})
