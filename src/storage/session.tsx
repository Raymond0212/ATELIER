import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { initial } from '../domain/collection'
import type { Wardrobe } from '../domain/types'
import { openStorage, photoKeys, StaleWrite, type Storage } from './database'
import { InvalidSnapshot } from './schema'

export type Write = (
  next: Wardrobe,
  options?: { message?: string; photos?: Map<string, Blob>; afterCommit?: boolean },
) => Promise<boolean>
export const DatabaseContext = createContext<Storage | null>(null)
export function useStorage() {
  const storage = useContext(DatabaseContext)
  if (!storage) throw new Error('Storage unavailable')
  return storage
}

function temporaryStorage(): Storage {
  let current = { wardrobe: initial, revision: 0 }
  const images = new Map<string, Blob>()
  return {
    async read() {
      return current
    },
    async write(revision, wardrobe, photos) {
      if (revision !== current.revision) throw new StaleWrite()
      current = { wardrobe, revision: revision + 1 }
      for (const [key, blob] of photos ?? []) images.set(key, blob)
      const keys = photoKeys(wardrobe)
      for (const key of images.keys()) if (!keys.has(key)) images.delete(key)
      return current.revision
    },
    async photo(key) {
      return images.get(key)
    },
    close() {
      images.clear()
    },
  }
}

export async function temporarySession(damaged = false) {
  const storage = temporaryStorage()
  return { storage, temporary: true, damaged, snapshot: await storage.read() }
}

export async function startSession() {
  let storage: Storage | undefined
  try {
    storage = await openStorage()
    return { storage, temporary: false, damaged: false, snapshot: await storage.read() }
  } catch (error) {
    storage?.close()
    return temporarySession(error instanceof InvalidSnapshot)
  }
}

export type Session = Awaited<ReturnType<typeof startSession>>

export function useWardrobe(session: Session, notify: (message: string) => void) {
  const { storage, temporary } = session
  const [stored, setStored] = useState(session.snapshot)
  const [pending, setPending] = useState<Session['snapshot'] | null>(null)
  const snapshot = pending ?? stored
  const [error, setError] = useState('')
  const channel = useRef<BroadcastChannel | null>(null)

  const refresh = useCallback(async () => {
    try {
      const latest = await storage.read()
      setStored((old) => (old.revision < latest.revision ? latest : old))
    } catch {
      setError('Could not read this wardrobe. Reload to reconnect to device storage.')
    }
  }, [storage])

  useEffect(() => {
    if (temporary) return
    try {
      channel.current = new BroadcastChannel('atelier:wardrobe')
      channel.current.onmessage = refresh
    } catch {
      // Restricted contexts can permit IndexedDB and deny tab messaging.
      channel.current = null
    }
    window.addEventListener('focus', refresh)
    return () => {
      channel.current?.close()
      channel.current = null
      window.removeEventListener('focus', refresh)
    }
  }, [refresh, temporary])

  const queue = useRef(Promise.resolve())
  const generation = useRef(0)
  const write: Write = (next, options) => {
    // Reserve the next revision for each gesture, including bookmarks. A swipe
    // made while a bookmark is committing must inherit that saved look.
    // Wait for closet changes so photos exist before we try to display them.
    // An Undo is final from the wearer's perspective. Present its restored
    // values only after they can safely reload or close the app.
    const immediate = !options?.afterCommit && next.closet === snapshot.wardrobe.closet
    if (immediate) setPending({ wardrobe: next, revision: snapshot.revision + 1 })
    const group = generation.current
    const result = queue.current.then(async () => {
      if (group !== generation.current) return false
      try {
        const revision = await storage.write(snapshot.revision, next, options?.photos)
        setStored((old) => (old.revision < revision ? { wardrobe: next, revision } : old))
        setPending((last) => (last && last.revision > revision ? last : null))
        setError('')
        try {
          channel.current?.postMessage(revision)
        } catch {
          // The transaction is already durable. Other tabs refresh on focus.
          channel.current?.close()
          channel.current = null
        }
        if (options?.message) notify(options.message)
        return true
      } catch (e) {
        generation.current++
        setPending(null)
        await refresh()
        if (e instanceof StaleWrite) {
          setError('Your closet changed in another window. Check the latest look and try again.')
        } else if (e instanceof DOMException && e.name === 'QuotaExceededError') {
          setError('Device storage is full. Free some space and try again.')
        } else {
          setError('Changes could not be saved. Check your device storage and try again.')
        }
        return false
      }
    })
    queue.current = result.then(() => {})
    return result
  }
  return {
    wardrobe: snapshot.wardrobe,
    committed: stored.wardrobe,
    write,
    error,
    clearError: () => setError(''),
  }
}
