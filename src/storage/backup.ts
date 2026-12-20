import { strFromU8, strToU8, unzipSync, type Zippable, zipSync } from 'fflate'
import * as v from 'valibot'
import { pieceRecords } from '../domain/references'
import { selectionContents } from '../domain/selection'
import type { Wardrobe } from '../domain/types'
import { LocalizedError } from '../i18n'
import { type Storage, userPhotos } from './database'
import { wardrobeSchema } from './schema'

const MiB = 1024 * 1024
const maxArchive = 128 * MiB
const maxEntry = 10 * MiB
const index = 'wardrobe.json'
const manifest = v.object({
  app: v.literal('ATELIER'),
  version: v.picklist([1, 2, 3, 4, 5, 6, 7, 8]),
  wardrobe: wardrobeSchema,
  selection: v.optional(v.literal(true)),
})
const extensions: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

type ExportMode = 'wardrobe' | 'with-profile' | 'selection'

function requiredVersion(state: Wardrobe) {
  if (state.trips?.length) return 8
  if (state.laundry?.length) return 7
  let required = state.calendar?.length || state.profile?.intensity ? 4 : 1
  for (const piece of pieceRecords(state)) {
    if (piece.price) return 6
    if (piece.category === 'outerwear') required = 5
  }
  return required
}

export async function createBackup(
  state: Wardrobe,
  photo: Storage['photo'],
  scope: ExportMode = 'wardrobe',
) {
  const selection = scope === 'selection' ? true : undefined
  const wardrobe = selection
    ? selectionContents(state)
    : {
        ...state,
        profile: scope === 'with-profile' ? state.profile : undefined,
      }
  // Earlier readers validate outfit keys strictly, even when a slot is empty.
  const version = Math.max(3, requiredVersion(wardrobe))
  const outfit = version < 5 ? { ...wardrobe.outfit, outerwear: undefined } : wardrobe.outfit
  const json = strToU8(
    JSON.stringify(
      { app: 'ATELIER', version, selection, wardrobe: { ...wardrobe, outfit } },
      null,
      version >= 4 ? undefined : 2,
    ),
  )
  const files: Zippable = { [index]: json }
  let size = json.length
  const tooLarge = selection ? 'backup.selectionLarge' : 'backup.tooLarge'
  if (size > maxEntry) throw new LocalizedError(tooLarge)
  for (const key of userPhotos(wardrobe)) {
    const blob = await photo(key)
    if (!blob || !extensions[blob.type]) throw new LocalizedError('backup.unreadablePhoto')
    size += blob.size
    if (size > maxArchive || blob.size > maxEntry) throw new LocalizedError(tooLarge)
    files[`photos/${key}.${extensions[blob.type]}`] = new Uint8Array(await blob.arrayBuffer())
  }
  // Photos are already compressed. Storing entries as-is keeps the archive
  // portable and lets the importer bound its memory use before extraction.
  const bytes = zipSync(files, { level: 0 })
  if (bytes.length > maxArchive) throw new LocalizedError(tooLarge)
  return new Blob([bytes], { type: 'application/zip' })
}

export async function downloadBackup(
  wardrobe: Wardrobe,
  read: Storage['photo'],
  scope: ExportMode,
) {
  const file = await createBackup(wardrobe, read, scope)
  const link = document.createElement('a')
  const prefix = scope === 'selection' ? 'atelier-pieces' : 'atelier'
  link.download = `${prefix}-${new Date().toISOString().slice(0, 10)}.zip`
  link.href = URL.createObjectURL(file)
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

function detectType(bytes: Uint8Array) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)
    return 'image/png'
  if (strFromU8(bytes.subarray(0, 4)) === 'RIFF' && strFromU8(bytes.subarray(8, 12)) === 'WEBP')
    return 'image/webp'
  return null
}

interface Backup {
  wardrobe: Wardrobe
  photos: Map<string, Blob>
  selection?: true
}

export async function readBackup(input: Blob): Promise<Backup> {
  if (input.size > maxArchive) throw new LocalizedError('backup.limit')
  const invalid = new LocalizedError('backup.incomplete')
  try {
    const names = new Set<string>()
    let total = 0
    const files = unzipSync(new Uint8Array(await input.arrayBuffer()), {
      filter({ name, compression, size, originalSize }) {
        total += size
        if (
          compression !== 0 ||
          size !== originalSize ||
          size > maxEntry ||
          total > input.size ||
          names.has(name)
        )
          throw invalid
        if (name !== index && !/^photos\/[a-zA-Z0-9_-]{1,80}\.(webp|jpg|png)$/.test(name))
          throw invalid
        names.add(name)
        return true
      },
    })
    const { wardrobe, selection, version } = v.parse(
      manifest,
      JSON.parse(strFromU8(files[index])),
      {
        abortEarly: true,
      },
    )
    const required = requiredVersion(wardrobe)
    if (version < required) throw invalid
    if (
      selection &&
      (required >= 6 || wardrobe.calendar?.length || wardrobe.profile || wardrobe.locks.length)
    )
      throw invalid
    const keys = userPhotos(wardrobe)
    if (keys.length !== names.size - 1) throw invalid
    const photos = new Map<string, Blob>()
    for (const key of keys) {
      const filename = Object.values(extensions)
        .map((ext) => `photos/${key}.${ext}`)
        .find((f) => names.has(f))
      if (!filename) throw invalid
      const image = files[filename]
      const type = detectType(image)
      if (!type || !filename.endsWith(`.${extensions[type]}`)) throw invalid
      photos.set(key, new Blob([new Uint8Array(image)], { type }))
    }
    return { wardrobe, photos, selection }
  } catch {
    throw invalid
  }
}
