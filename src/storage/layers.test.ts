import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { expect, it } from 'vitest'
import { owned } from '../../tests/wardrobes'
import { initial } from '../domain/collection'
import { selectWardrobe } from '../domain/selection'
import type { Piece, Wardrobe } from '../domain/types'
import { putPiece, removePiece, saveLook } from '../domain/wardrobe'
import { createBackup, readBackup } from './backup'
import { mergeBackup } from './merge'

const parka: Piece = { ...owned.closet[2], id: 'parka', category: 'outerwear' }
const layered = saveLook(putPiece(owned, parka), 'Out of town')
async function manifest(wardrobe: Wardrobe, selection = false) {
  const file = await createBackup(
    wardrobe,
    async () => undefined,
    selection ? 'selection' : 'wardrobe',
  )
  const json = strFromU8(unzipSync(new Uint8Array(await file.arrayBuffer()))['wardrobe.json'])
  return { file, data: JSON.parse(json) }
}

it('exports layer-free backups in the older format without a new outfit key', async () => {
  const { data, file } = await manifest(owned)
  expect(data.version).toBe(3)
  expect(data.wardrobe.outfit).not.toHaveProperty('outerwear')
  expect((await readBackup(file)).wardrobe).toEqual(owned)
})
it('uses v5 even for a retained layer or a selection and refuses mislabeled older files', async () => {
  const selected = selectWardrobe(layered, layered.saved[0].pieces, false)
  if (!selected) throw Error('Expected a selection')
  for (const state of [layered, removePiece(layered, 'parka'), selected]) {
    const { data, file } = await manifest(state, state === selected)
    expect(data.version).toBe(5)
    const backup = await readBackup(file)
    expect(backup.wardrobe).toEqual(state)
    expect(mergeBackup(initial, backup).wardrobe.saved[0].pieces).toHaveLength(5)
    const downgraded = new Blob([
      zipSync({ 'wardrobe.json': strToU8(JSON.stringify({ ...data, version: 4 })) }, { level: 0 }),
    ])
    await expect(readBackup(downgraded)).rejects.toThrow()
  }
})
