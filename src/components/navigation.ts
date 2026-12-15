import { useEffect, useEffectEvent, useLayoutEffect, useState } from 'react'

export type Page = 'lookbook' | 'closet' | 'saved' | 'calendar'

function currentPage(): Page {
  if (location.hash === '#closet') return 'closet'
  if (location.hash === '#saved') return 'saved'
  if (location.hash === '#calendar') return 'calendar'
  return 'lookbook'
}

function keepSheetEntry() {
  if (history.state?.atelierSheet) return true
  try {
    history.pushState({ atelierSheet: true }, '')
    return true
  } catch {
    return false
  }
}

// history.back() traverses asynchronously. A fast tap can open another
// sheet or select a new section before the previous sheet's popstate.
let releasing: { url?: URL } | undefined
function releaseSheetEntry() {
  if (releasing || !history.state?.atelierSheet || document.querySelector('dialog[open]')) return
  releasing = {}
  function complete() {
    const next = releasing?.url
    releasing = undefined
    if (next && next.href !== location.href) history.pushState(null, '', next)
    if (document.querySelector('dialog[open]')) keepSheetEntry()
  }
  window.addEventListener('popstate', complete, { capture: true, once: true })
  try {
    history.back()
  } catch {
    releasing = undefined
    window.removeEventListener('popstate', complete, true)
  }
}

// The URL only identifies a section. Personal details and form drafts stay
// out of the address bar and browser history, including on a static subpath.
export function usePage() {
  const [page, setPage] = useState(currentPage)
  useEffect(() => {
    // A reload while a sheet was open restores the section, not a stale draft.
    const restoreSection = window.setTimeout(releaseSheetEntry, 0)
    function restore() {
      setPage(currentPage())
    }
    window.addEventListener('hashchange', restore)
    return () => {
      window.clearTimeout(restoreSection)
      window.removeEventListener('hashchange', restore)
    }
  }, [])

  function visit(to: Page) {
    if (page === to) return
    const url = new URL(location.href)
    url.hash = to === 'lookbook' ? '' : to
    try {
      if (releasing) releasing.url = url
      else if (history.state?.atelierSheet) history.replaceState(null, '', url)
      else history.pushState(null, '', url)
    } catch {
      // Sandboxed webviews may restrict history. In-app navigation still works.
    }
    setPage(to)
  }
  return { page, visit }
}

// One transient entry covers the active sheet, including transitions such
// as piece detail → edit → discard. Back and Escape use the same close path.
export function useSheetHistory(close: () => void) {
  const dismiss = useEffectEvent(close)
  useLayoutEffect(() => {
    if (!keepSheetEntry()) return
    function onBack() {
      if (!history.state?.atelierSheet) dismiss()
    }
    window.addEventListener('popstate', onBack)
    return () => {
      window.removeEventListener('popstate', onBack)
      // A replacement sheet mounts in this commit and reuses the entry.
      queueMicrotask(releaseSheetEntry)
    }
  }, [])
}
