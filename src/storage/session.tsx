import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { initial } from '../domain/collection'
import type { Wardrobe } from '../domain/types'
import { t } from '../i18n'
import type { MessageKey } from '../i18n/en'
import { openStorage, photoKeys, StaleWrite, type Storage, userPhotos } from './database'
import { InvalidSnapshot } from './schema'

export interface WardrobeChange {
  before: Wardrobe
  after: Wardrobe
  photos?: Map<string, Blob>
}

// The last reference can disappear during a photo edit, removal or day
// change. Retain those bytes in memory only while Undo is available.
async function remember(
  storage: Storage,
  before: Wardrobe,
  after: Wardrobe,
): Promise<WardrobeChange> {
  const retained = new Set(userPhotos(after))
  const photos = new Map<string, Blob>()
  for (const key of userPhotos(before)) {
    if (retained.has(key)) continue
    const file = await storage.photo(key)
    if (file) photos.set(key, file)
  }
  return { before, after, photos }
}

// The wearer can switch language while a notice or Undo is still visible.
export type Write = (
  next: Wardrobe,
  options?: {
    message?: () => string
    undo?: () => string
    photos?: Map<string, Blob>
    afterCommit?: boolean
  },
) => Promise<boolean>
export const DatabaseContext = createContext<Storage | null>(null)
export function useStorage() {
  const storage = useContext(DatabaseContext)
  if (!storage) throw new Error(t('storage.unavailable'))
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

export function useWardrobe(
  session: Session,
  notify: (message: () => string, notice?: { change: WardrobeChange }) => void,
) {
  const { storage, temporary } = session
  const [stored, setStored] = useState(session.snapshot)
  const [pending, setPending] = useState<Session['snapshot'] | null>(null)
  const snapshot = pending ?? stored
  const [error, setError] = useState<'' | Extract<MessageKey, `storage.${string}`>>('')
  const channel = useRef<BroadcastChannel | null>(null)

  const refresh = useCallback(async () => {
    try {
      const latest = await storage.read()
      setStored((old) => (old.revision < latest.revision ? latest : old))
    } catch {
      setError('storage.reconnect')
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
    // A mobile page may come back from suspension without a focus event.
    // Read only the current snapshot. Leave open forms and local drafts alone.
    const resume = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) void refresh()
    }
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('pageshow', restore)
    window.addEventListener('focus', refresh)
    return () => {
      channel.current?.close()
      channel.current = null
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('pageshow', restore)
      window.removeEventListener('focus', refresh)
    }
  }, [refresh, temporary])

  const [writes, countWrites] = useState(0)
  const queue = useRef(Promise.resolve())
  const generation = useRef(0)
  const write: Write = (next, options) => {
    // Reserve the next revision for each gesture, including bookmarks. A swipe
    // made while a bookmark is committing must inherit that saved look.
    // Wait for closet changes so photos exist before we try to display them.
    // An Undo is final from the wearer's perspective. Present its restored
    // values only after they can safely reload or close the app.
    const immediate =
      !options?.afterCommit && !options?.undo && next.closet === snapshot.wardrobe.closet
    if (immediate) setPending({ wardrobe: next, revision: snapshot.revision + 1 })
    countWrites((count) => count + 1)
    const group = generation.current
    const result = queue.current.then(async () => {
      if (group !== generation.current) return false
      try {
        const change = options?.undo ? await remember(storage, snapshot.wardrobe, next) : undefined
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
        if (options?.undo && change) notify(options.undo, { change })
        else if (options?.message) notify(options.message)
        return true
      } catch (e) {
        generation.current++
        setPending(null)
        await refresh()
        if (e instanceof StaleWrite) {
          setError('storage.conflict')
        } else if (e instanceof DOMException && e.name === 'QuotaExceededError') {
          setError('storage.full')
        } else {
          setError('storage.failed')
        }
        return false
      }
    })
    queue.current = result.then(() => countWrites((count) => count - 1))
    return result
  }
  return {
    wardrobe: snapshot.wardrobe,
    revision: snapshot.revision,
    refresh,
    committed: stored.wardrobe,
    writing: writes > 0,
    write,
    error: error && t(error),
    clearError: () => setError(''),
  }
}
