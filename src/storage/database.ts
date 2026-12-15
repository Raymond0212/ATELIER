import { type DBSchema, openDB } from 'idb'
import { initial, studioPhotos } from '../domain/collection'
import { retainedLooks } from '../domain/references'
import type { Wardrobe } from '../domain/types'
import { isDamaged, parseSnapshot } from './schema'

interface Snapshot {
  revision: number
  wardrobe: Wardrobe
}
interface Schema extends DBSchema {
  state: { key: 'current'; value: Snapshot }
  photos: { key: string; value: { bytes: ArrayBuffer; type: string } }
}
export class StaleWrite extends Error {}

const start: Snapshot = { revision: 0, wardrobe: initial }

export function photoKeys(wardrobe: Wardrobe) {
  const keys = new Set<string>()
  for (const piece of wardrobe.closet) if (piece.photo) keys.add(piece.photo)
  for (const piece of wardrobe.archived ?? []) if (piece.photo) keys.add(piece.photo)
  for (const look of retainedLooks(wardrobe)) {
    for (const piece of look.pieces) if (piece.photo) keys.add(piece.photo)
  }
  return keys
}

export function userPhotos(state: Wardrobe) {
  return [...photoKeys(state)].filter((key) => !studioPhotos.has(key))
}

export async function openStorage(name = 'atelier') {
  const db = await openDB<Schema>(name, 1, {
    upgrade(database) {
      database.createObjectStore('state')
      database.createObjectStore('photos')
    },
    blocking() {
      db.close()
    },
  })
  return {
    async read() {
      const raw = await db.get('state', 'current')
      return raw === undefined ? start : parseSnapshot(raw)
    },
    async write(base: number | 'recover', wardrobe: Wardrobe, photos?: Map<string, Blob>) {
      // Some WebKit data stores reject Blob writes. Read the bytes before
      // starting the transaction so decoding cannot leave it inactive.
      const next = photoKeys(wardrobe)
      const additions = new Map<string, Schema['photos']['value']>()
      for (const [key, blob] of photos ?? []) {
        if (next.has(key)) additions.set(key, { bytes: await blob.arrayBuffer(), type: blob.type })
      }
      // One transaction for all metadata and any photo additions or removals.
      // An older tab can't replace a newer revision and cause silent data loss.
      const tx = db.transaction(['state', 'photos'], 'readwrite')
      const state = tx.objectStore('state')
      const images = tx.objectStore('photos')
      const pending: Promise<unknown>[] = [tx.done]
      try {
        const raw = await state.get('current')
        const previous = raw === undefined ? start : raw
        // A recovery is allowed only while the record is still unreadable. In
        // particular, a second recovery tab cannot replace an already fixed DB.
        if (base === 'recover' ? !isDamaged(previous) : previous?.revision !== base) {
          await tx.done
          throw new StaleWrite()
        }
        const revision = base === 'recover' ? 1 : base + 1
        const previousPhotos = base === 'recover' ? null : photoKeys(previous.wardrobe)
        pending.push(state.put({ revision, wardrobe }, 'current'))
        if (!previousPhotos) pending.push(images.clear())
        else {
          for (const key of previousPhotos) {
            if (!next.has(key)) pending.push(images.delete(key))
          }
        }
        for (const [key, image] of additions) pending.push(images.put(image, key))
        await Promise.all(pending)
        return revision
      } catch (error) {
        // Constructing an IDB request can throw synchronously. In that case
        // earlier requests could still commit, including the deletion of a
        // photo we failed to replace. Explicitly abort and drain the queue.
        try {
          tx.abort()
        } catch {
          // A request error may already have aborted the transaction.
        }
        await Promise.allSettled(pending)
        throw error
      }
    },
    async photo(id: string) {
      const image = await db.get('photos', id)
      return image ? new Blob([image.bytes], { type: image.type }) : undefined
    },
    close: () => db.close(),
  }
}
export type Storage = Awaited<ReturnType<typeof openStorage>>

export async function recoverWardrobe(wardrobe: Wardrobe, photos: Map<string, Blob>) {
  const storage = await openStorage()
  try {
    await storage.write('recover', wardrobe, photos)
  } catch (error) {
    if (error instanceof StaleWrite)
      throw new Error('This wardrobe changed in another window. Reload to see the latest copy.')
    throw new Error('Could not restore the backup. The original data is unchanged.')
  } finally {
    storage.close()
  }
}
