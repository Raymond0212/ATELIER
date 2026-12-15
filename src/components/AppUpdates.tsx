import { Check, RefreshCw } from 'lucide-react'
import { useEffect, useState, useSyncExternalStore } from 'react'

function listen(changed: () => void) {
  navigator.serviceWorker?.addEventListener('controllerchange', changed)
  return () => navigator.serviceWorker?.removeEventListener('controllerchange', changed)
}
const available = () => !!navigator.serviceWorker?.controller

export function OfflineBadge() {
  const ready = useSyncExternalStore(listen, available)
  return (
    ready && (
      <span className="offline-ready">
        <Check size={15} />
        Available offline
      </span>
    )
  )
}

const updates = {
  idle: '',
  checking: 'Checking for updates…',
  current: 'Your app is up to date.',
  installing: 'Preparing a new version…',
  waiting:
    'A new version is ready. Finish your edits, close all ATELIER tabs and windows, then reopen the app.',
  offline: 'Reconnect to check for updates. You can keep using your closet offline.',
  error: 'Couldn’t check for updates. Try again when your connection is stable.',
}

// Leave an installed update waiting. Forcing activation or a refresh here
// could interrupt an unfinished photo queue in another window.
export function AppUpdates() {
  const ready = useSyncExternalStore(listen, available)
  const [status, setStatus] = useState<keyof typeof updates>('idle')
  const [registration, register] = useState<ServiceWorkerRegistration>()
  useEffect(() => {
    if (!ready) return
    let active = true
    void navigator.serviceWorker
      .getRegistration()
      .then((value) => {
        if (active) register(value)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [ready])
  useEffect(() => {
    if (!registration) return
    let worker: ServiceWorker | null = null
    function progress() {
      if (worker?.state === 'installed') setStatus('waiting')
      if (worker?.state === 'redundant') setStatus('error')
      if (worker?.state === 'activated') setStatus('current')
    }
    function watch() {
      worker?.removeEventListener('statechange', progress)
      worker = registration?.installing ?? null
      if (worker) {
        setStatus('installing')
        worker.addEventListener('statechange', progress)
        progress()
      } else if (registration?.waiting) setStatus('waiting')
    }
    watch()
    registration.addEventListener('updatefound', watch)
    return () => {
      registration.removeEventListener('updatefound', watch)
      worker?.removeEventListener('statechange', progress)
    }
  }, [registration])
  if (!registration || !ready) return null
  async function check(app: ServiceWorkerRegistration) {
    if (app.waiting) return setStatus('waiting')
    if (!navigator.onLine) return setStatus('offline')
    setStatus('checking')
    try {
      await app.update()
      setStatus(app.waiting ? 'waiting' : app.installing ? 'installing' : 'current')
    } catch {
      setStatus(navigator.onLine ? 'error' : 'offline')
    }
  }
  return (
    <div className="app-updates">
      {status !== 'waiting' && (
        <button
          type="button"
          className="button plain wide"
          disabled={status === 'checking' || status === 'installing'}
          onClick={() => void check(registration)}
        >
          <RefreshCw size={15} /> Check for updates
        </button>
      )}
      <p role="status">{updates[status]}</p>
    </div>
  )
}
