import { strFromU8, strToU8 } from 'fflate'
import * as v from 'valibot'
import { pieceRecords } from '../domain/references'
import { selectionContents } from '../domain/selection'
import type { Wardrobe } from '../domain/types'
import { LocalizedError } from '../i18n'
import { planArchive, readArchive } from './archive'
import { type Storage, userPhotos } from './database'
import { wardrobeSchema } from './schema'

const manifest = v.object({
  app: v.literal('ATELIER'),
  version: v.picklist([1, 2, 3, 4, 5, 6, 7, 8]),
  wardrobe: wardrobeSchema,
  selection: v.optional(v.literal(true)),
})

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

function payload(state: Wardrobe, scope: ExportMode) {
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
  return { json, keys: userPhotos(wardrobe) }
}

async function single(
  state: Wardrobe,
  photo: Storage['photo'],
  scope: ExportMode,
  verify?: () => Promise<void>,
) {
  const { json, keys } = payload(state, scope)
  const [plan] = await planArchive(
    json,
    keys,
    photo,
    scope === 'selection' ? 'selection' : 'single',
    verify,
  )
  return plan
}

export async function createBackup(
  state: Wardrobe,
  photo: Storage['photo'],
  scope: ExportMode = 'wardrobe',
) {
  return (await single(state, photo, scope)).create()
}

function verifyRevision(
  storage: Pick<Storage, 'read'>,
  revision: number,
  message: 'parts.changed' | 'export.stale',
) {
  return async () => {
    if ((await storage.read()).revision !== revision) throw new LocalizedError(message)
  }
}

export function prepareSelection(
  { wardrobe, revision }: Awaited<ReturnType<Storage['read']>>,
  storage: Pick<Storage, 'photo' | 'read'>,
) {
  return single(
    wardrobe,
    storage.photo,
    'selection',
    verifyRevision(storage, revision, 'export.stale'),
  )
}

export async function prepareDownloads(
  { wardrobe, revision }: Awaited<ReturnType<Storage['read']>>,
  storage: Pick<Storage, 'photo' | 'read'>,
  includeProfile: boolean,
  split: boolean,
) {
  const { json, keys } = payload(wardrobe, includeProfile ? 'with-profile' : 'wardrobe')
  const verify = verifyRevision(storage, revision, 'parts.changed')
  return planArchive(json, keys, storage.photo, split ? 'split' : 'auto', verify)
}

interface Backup {
  wardrobe: Wardrobe
  photos: Map<string, Blob>
  selection?: true
}

export async function readBackup(input: Blob | readonly Blob[]): Promise<Backup> {
  const invalid = new LocalizedError('backup.incomplete')
  try {
    const { json, photos, multipart } = await readArchive(input)
    const { wardrobe, selection, version } = v.parse(manifest, JSON.parse(strFromU8(json)), {
      abortEarly: true,
    })
    const required = requiredVersion(wardrobe)
    if (version < required) throw invalid
    if (
      selection &&
      (multipart ||
        required >= 6 ||
        wardrobe.calendar?.length ||
        wardrobe.profile ||
        wardrobe.locks.length)
    )
      throw invalid
    const keys = userPhotos(wardrobe)
    if (photos.size !== keys.length || keys.some((key) => !photos.has(key))) throw invalid
    return { wardrobe, photos, selection }
  } catch (error) {
    if (error instanceof LocalizedError) throw error
    throw invalid
  }
}
