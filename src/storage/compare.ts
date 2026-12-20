import type { Wardrobe } from '../domain/types'
import { LocalizedError } from '../i18n'
import type { readBackup } from './backup'
import { type Storage, userPhotos } from './database'

type Status = 'same' | 'different' | 'omitted'
type Section =
  | 'closet'
  | 'laundry'
  | 'archived'
  | 'saved'
  | 'calendar'
  | 'trips'
  | 'settings'
  | 'profile'
  | 'photos'

interface Row {
  key: Section
  status: Status
  local?: number
  file?: number
}

// Keep only the summary. A comparison must not hold on to the entire ZIP,
// any wardrobe values, object URLs or the user's skin swatch after a check.
export interface Comparison {
  rows: Row[]
  status: Status
  revision: number
}

// Both records have passed schema validation. Optional undefined keys may
// disappear on export and object keys can have different insertion orders.
function equal(left: unknown, right: unknown): boolean {
  if (left === right) return true
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false
  if (Array.isArray(left) || Array.isArray(right))
    return (
      Array.isArray(left) &&
      Array.isArray(right) &&
      left.length === right.length &&
      left.every((value, i) => equal(value, right[i]))
    )
  const a = left as Record<string, unknown>
  const b = right as Record<string, unknown>
  return (
    Object.keys(a).every((k) => equal(a[k], b[k])) &&
    Object.keys(b).every((k) => b[k] === undefined || Object.hasOwn(a, k))
  )
}

const match = (a: unknown, b: unknown): Status => (equal(a, b) ? 'same' : 'different')

function settings({ preferences, outfit, locks }: Wardrobe) {
  return { preferences, outfit, locks: [...locks].sort() }
}

function records(local: Wardrobe, file: Wardrobe) {
  const rows: Row[] = []
  for (const key of ['closet', 'laundry', 'archived', 'saved', 'calendar', 'trips'] as const) {
    // Calendar order is by civil date. Replacing an entry in place can
    // move it to the end of the stored array without changing any day.
    const series = (wardrobe: Wardrobe) =>
      key === 'calendar'
        ? [...(wardrobe.calendar ?? [])].sort((a, b) => a.date.localeCompare(b.date))
        : (wardrobe[key] ?? [])
    const a = series(local)
    const b = series(file)
    if (a.length || b.length || key === 'closet')
      rows.push({ key, local: a.length, file: b.length, status: match(a, b) })
  }
  rows.push({ key: 'settings', status: match(settings(local), settings(file)) })
  if (local.profile || file.profile) {
    rows.push({
      key: 'profile',
      status: file.profile ? match(local.profile, file.profile) : 'omitted',
    })
  }
  return rows
}

async function samePhoto(local: Blob | undefined, file: Blob) {
  if (!local || local.size !== file.size || local.type !== file.type) return false
  // Compare the contents, not just IDs or file sizes. Bound the two read
  // buffers even when comparing a large multipart set on a phone.
  const chunk = 256 * 1024
  for (let offset = 0; offset < file.size; offset += chunk) {
    const [a, b] = await Promise.all(
      [local, file].map(
        async (image) => new Uint8Array(await image.slice(offset, offset + chunk).arrayBuffer()),
      ),
    )
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  }
  return true
}

export async function compareBackup(
  backup: Awaited<ReturnType<typeof readBackup>>,
  storage: Pick<Storage, 'read' | 'photo'>,
  revision: number,
  progress?: (number: number, total: number) => void,
): Promise<Comparison> {
  if (backup.selection) throw new LocalizedError('compare.selection')
  const current = async () => {
    const snapshot = await storage.read()
    if (snapshot.revision !== revision) throw new LocalizedError('compare.stale')
    return snapshot.wardrobe
  }
  const local = await current()
  const rows = records(local, backup.wardrobe)
  const keys = userPhotos(local)
  const total = backup.photos.size
  let same = keys.length === total
  for (const [index, key] of keys.entries()) {
    if (!same) break
    const file = backup.photos.get(key)
    progress?.(index + 1, total)
    same = !!file && (await samePhoto(await storage.photo(key), file))
  }
  rows.push({ key: 'photos', local: keys.length, file: total, status: same ? 'same' : 'different' })
  // A second tab may have replaced photos under the same keys while the
  // comparison was running, including when messaging is unavailable.
  await current()
  const status = rows.some((row) => row.status === 'different')
    ? 'different'
    : rows.some((row) => row.status === 'omitted')
      ? 'omitted'
      : 'same'
  return { rows, status, revision }
}
