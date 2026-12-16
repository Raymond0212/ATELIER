import { useLayoutEffect } from 'react'
import { t } from '../i18n'

// A shared lock keeps an update from replacing the active cache while a
// window has drafts or writes in flight. No photos or personal state cross tabs.
const name = `atelier:version:${new URL('.', document.baseURI).pathname}`

export function useUpdateGuard(busy: boolean) {
  useLayoutEffect(() => {
    if (!busy || !navigator.locks) return
    let release: () => void
    const done = new Promise<void>((resolve) => {
      release = resolve
    })
    void navigator.locks.request(name, { mode: 'shared' }, () => done).catch(() => {})
    return () => release()
  }, [busy])
}

// Keep the page eligible for fast back/forward navigation when no work
// would be lost. Browsers may skip beforeunload on OS-level app termination.
export function useUnloadWarning(unsaved: boolean) {
  useLayoutEffect(() => {
    if (!unsaved) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsaved])
}

function awaitWorker(worker: ServiceWorker, activate: boolean) {
  return new Promise<void>((resolve, reject) => {
    const controller = navigator.serviceWorker
    function stop(ok: boolean) {
      window.clearTimeout(timer)
      controller.removeEventListener('controllerchange', progress)
      worker.removeEventListener('statechange', progress)
      if (ok) resolve()
      else reject(new Error('Version could not be installed'))
    }
    function progress() {
      if (worker.state === 'redundant') return stop(false)
      if (activate ? controller.controller === worker : worker.state !== 'installing') stop(true)
    }
    const timer = window.setTimeout(() => stop(false), activate ? 12000 : 45000)
    controller.addEventListener('controllerchange', progress)
    worker.addEventListener('statechange', progress)
    try {
      if (activate) worker.postMessage({ type: 'SKIP_WAITING' })
      progress()
    } catch {
      stop(false)
    }
  })
}

// A short, tab-local acknowledgment survives the navigation. Storage may
// be restricted independently of IndexedDB, so this is strictly optional.
export function reloadNotice() {
  try {
    const value = sessionStorage.getItem(name)
    sessionStorage.removeItem(name)
    const entry = performance.getEntriesByType('navigation')[0] as
      | PerformanceNavigationTiming
      | undefined
    if (entry?.type === 'reload' && value === 'version') return () => t('updates.updated')
    if (entry?.type === 'reload' && value === 'data') return () => t('updates.reopened')
  } catch {}
}

// Only the tab that explicitly requested the change may navigate. Other
// windows can review the new version when they have finished their work.
export async function install(
  registration: ServiceWorkerRegistration,
  safe: () => boolean,
  activeUpdate: boolean,
) {
  if (registration.installing) await awaitWorker(registration.installing, false)
  const apply = async () => {
    if (!safe()) return false
    const worker = registration.waiting
    if (worker) await awaitWorker(worker, true)
    if (safe()) {
      try {
        sessionStorage.setItem(name, worker || activeUpdate ? 'version' : 'data')
      } catch {}
      window.location.reload()
    }
    return true
  }
  // Reloading an already active version does not change the other windows.
  if (!navigator.locks || !registration.waiting) return apply()
  return navigator.locks.request(name, { ifAvailable: true }, (lock) => (lock ? apply() : false))
}
