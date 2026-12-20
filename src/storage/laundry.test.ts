import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { expect, it } from 'vitest'
import { owned } from '../../tests/wardrobes'
import { initial } from '../domain/collection'
import { organize } from '../domain/organize'
import { putPiece, saveLook } from '../domain/wardrobe'
import { createBackup, readBackup } from './backup'
import { userPhotos } from './database'
import { mergeBackup } from './merge'
import { isDamaged, parseSnapshot } from './schema'

const tee = {
  ...owned.closet[2],
  photo: 'cotton',
  price: { currency: 'CAD' as const, minor: 3198 },
}
const outfit = saveLook(putPiece(owned, tee), 'Shopping')
const dirty = organize(outfit, [tee], { kind: 'wash' })
const washOnly = { ...initial, laundry: [tee] }
const image = new Blob([new Uint8Array([255, 216, 255, 4])], { type: 'image/jpeg' })
const zip = (data: unknown) =>
  new Blob([zipSync({ 'wardrobe.json': strToU8(JSON.stringify(data)) }, { level: 0 })])
it('retains a photo used only by laundry and includes it in a full v7 backup', async () => {
  expect(userPhotos(washOnly)).toEqual(['cotton'])
  expect(parseSnapshot({ revision: 1, wardrobe: washOnly }).wardrobe).toEqual(washOnly)
  const file = await createBackup(washOnly, async () => image)
  const data = JSON.parse(
    strFromU8(unzipSync(new Uint8Array(await file.arrayBuffer()))['wardrobe.json']),
  )
  expect(data.version).toBe(7)
  const backup = await readBackup(file)
  expect(backup.photos.get('cotton')?.size).toBe(4)
  expect(backup.wardrobe).toEqual(washOnly)
  const part = await readBackup(await createBackup(dirty, async () => image, 'selection'))
  expect(part.wardrobe.laundry).toBeUndefined()
  expect(part.wardrobe.saved).toHaveLength(0)
  expect(part.photos.size).toBe(0)
})
it('rejects duplicate and contradictory locations, incorrect backup versions and forged selections', async () => {
  for (const wardrobe of [
    { ...washOnly, closet: [tee] },
    { ...washOnly, archived: [tee] },
    { ...washOnly, laundry: [tee, tee] },
    { ...washOnly, outfit: { ...initial.outfit, top: tee.id } },
    { ...dirty, laundry: [{ ...tee, name: 'Conflicting name' }] },
  ])
    expect(isDamaged({ revision: 1, wardrobe })).toBe(true)
  const wardrobe = { ...initial, laundry: [owned.closet[0]] }
  for (const props of [{ version: 6 }, { version: 7, selection: true }]) {
    await expect(readBackup(zip({ app: 'ATELIER', ...props, wardrobe }))).rejects.toThrow()
  }
})
it('adds unfamiliar laundry once without resurrecting known dirty pieces or resetting local status', async () => {
  const backup = await readBackup(await createBackup(dirty, async () => image))
  const added = mergeBackup(initial, backup)
  expect(added.laundryAdded).toBe(1)
  expect(added.wardrobe.laundry).toEqual([tee])
  expect(added.wardrobe.closet).not.toContainEqual(tee)
  expect(added.photos.has('cotton')).toBe(true)
  expect(mergeBackup(added.wardrobe, backup).laundryAdded).toBe(0)
  expect(mergeBackup(outfit, backup).laundryAdded).toBe(0)
  const available = await readBackup(await createBackup(outfit, async () => image))
  const mixed = mergeBackup(washOnly, available)
  expect(mixed.wardrobe.closet).not.toContainEqual(tee)
  expect(mixed.wardrobe.laundry).toEqual([tee])
  expect(mixed.added.looks).toBe(1)
  expect(isDamaged({ revision: 2, wardrobe: mixed.wardrobe })).toBe(false)
})
