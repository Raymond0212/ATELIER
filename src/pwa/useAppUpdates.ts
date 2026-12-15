import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { install, useUpdateGuard } from './activation'

type Phase =
  | 'idle'
  | 'checking'
  | 'current'
  | 'installing'
  | 'waiting'
  | 'reload'
  | 'offline'
  | 'error'
  | 'broken'
const hour = 60 * 60 * 1000

// A Wi-Fi connection can have no route to the host. Bound the initial probe
// so a stalled update never prevents someone reopening a cached wardrobe.
// Chromium can still finish a late request and fire updatefound as usual.
async function probe(registration: ServiceWorkerRegistration) {
  let timer: number | undefined
  try {
    return await Promise.race([
      registration.update().then(() => true),
      new Promise<false>((resolve) => {
        timer = window.setTimeout(() => resolve(false), 8000)
      }),
    ])
  } catch {
    return false
  } finally {
    window.clearTimeout(timer)
  }
}

export function useAppUpdates(temporary: boolean, busy: boolean) {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>()
  const [phase, setPhase] = useState<Phase>('idle')
  const [applying, setApplying] = useState(false)
  const [later, defer] = useState(false)
  const [notice, inform] = useState('')
  const lastCheck = useRef(Date.now())
  const action = useRef(false)
  const blocked = useRef(busy)
  useLayoutEffect(() => {
    blocked.current = busy
  }, [busy])
  useUpdateGuard(busy)
  const available = phase === 'waiting' || phase === 'reload'

  useEffect(() => {
    const sw = navigator.serviceWorker
    if (!sw || temporary) return
    let live = true
    let first = sw.controller
    const connected = () => {
      if (!sw.controller) return
      if (first && sw.controller !== first) {
        setPhase('reload')
        inform('')
        defer(false)
      }
      first = sw.controller
      void sw.ready.then((reg) => {
        if (live) setRegistration(reg)
      })
    }
    sw.addEventListener('controllerchange', connected)
    connected()
    return () => {
      live = false
      sw.removeEventListener('controllerchange', connected)
    }
  }, [temporary])

  useEffect(() => {
    if (!registration) return
    let worker: ServiceWorker | null = null
    const progress = () => {
      if (worker?.state === 'installed') {
        defer(false)
        inform('')
        setPhase('waiting')
      } else if (worker?.state === 'redundant') setPhase('broken')
      else if (worker?.state === 'installing') setPhase('installing')
    }
    const watch = () => {
      worker?.removeEventListener('statechange', progress)
      worker = registration.installing ?? registration.waiting
      worker?.addEventListener('statechange', progress)
      progress()
    }
    registration.addEventListener('updatefound', watch)
    watch()
    return () => {
      registration.removeEventListener('updatefound', watch)
      worker?.removeEventListener('statechange', progress)
    }
  }, [registration])

  const check = useCallback(async () => {
    if (
      !registration ||
      action.current ||
      phase === 'installing' ||
      phase === 'checking' ||
      available
    )
      return
    if (registration.waiting) return setPhase('waiting')
    if (!navigator.onLine) return setPhase('offline')
    setPhase('checking')
    inform('')
    lastCheck.current = Date.now()
    const reached = await probe(registration)
    // A late answer must not replace a newer install result or reload notice.
    setPhase((value) => {
      if (value !== 'checking') return value
      if (registration.waiting) return 'waiting'
      if (registration.installing) return 'installing'
      if (!navigator.onLine) return 'offline'
      return reached ? 'current' : 'error'
    })
  }, [registration, phase, available])

  useEffect(() => {
    if (!registration) return
    const checkIfVisible = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) void check()
    }
    const resume = () => {
      if (Date.now() - lastCheck.current > 5 * 60 * 1000) checkIfVisible()
    }
    const timer = window.setInterval(checkIfVisible, hour)
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('pageshow', resume)
    window.addEventListener('online', checkIfVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('pageshow', resume)
      window.removeEventListener('online', checkIfVisible)
    }
  }, [registration, check])

  async function refresh() {
    if (!registration || action.current || blocked.current) return
    action.current = true
    setApplying(true)
    inform('')
    try {
      // A manual reload checks for fresh app files first. An already downloaded
      // release is self-contained and can be activated in airplane mode.
      if (!available && phase !== 'error' && !registration.waiting && navigator.onLine) {
        const reached = await probe(registration)
        if (!reached && !navigator.serviceWorker.controller)
          throw new Error('No active offline version')
      }
      const ok = await install(registration, () => !blocked.current, available)
      if (!ok) inform('Finish edits here or in another ATELIER window, then try again.')
    } catch {
      inform('Couldn’t refresh the app. Your wardrobe is still here. Please try again.')
    } finally {
      action.current = false
      setApplying(false)
    }
  }
  return {
    enabled: !!registration,
    phase,
    notice,
    available,
    later,
    applying,
    busy,
    check,
    refresh,
    dismiss: () => defer(true),
  }
}
export type AppVersion = ReturnType<typeof useAppUpdates>
