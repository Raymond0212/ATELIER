import { useSyncExternalStore } from 'react'
import {
  isLanguage,
  type Language,
  manifestFile,
  preferenceKey,
  resolveLanguage,
  setLanguage,
  t,
} from './index'

export type Preference = Language | 'system'

function loadPreference(): Preference {
  try {
    const stored = localStorage.getItem(preferenceKey)
    if (isLanguage(stored)) return stored
  } catch {
    // Restricted webviews can still select a language for the current tab.
  }
  return 'system'
}

function applyLanguage(preference: Preference, saved = true) {
  const language = resolveLanguage(preference, navigator.languages ?? [navigator.language])
  setLanguage(language)
  document.documentElement.lang = language
  document.title = t('boot.title')
  const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
  if (manifest) manifest.href = new URL(manifestFile(language), document.baseURI).href
  document.querySelector('meta[name="description"]')?.setAttribute('content', t('boot.description'))
  return { preference, language, saved }
}

let current = applyLanguage(loadPreference())
const subscribers = new Set<() => void>()

function update(preference: Preference, saved: boolean) {
  current = applyLanguage(preference, saved)
  for (const subscriber of subscribers) subscriber()
}

export function chooseLanguage(next: Preference) {
  let saved = true
  try {
    if (next === 'system') localStorage.removeItem(preferenceKey)
    else localStorage.setItem(preferenceKey, next)
  } catch {
    saved = false
  }
  update(next, saved)
}

function onBrowserChange() {
  if (current.preference === 'system') update('system', current.saved)
}

function onStorage(event: StorageEvent) {
  if (event.key === preferenceKey) update(loadPreference(), true)
}

function subscribe(updateView: () => void) {
  if (!subscribers.size) {
    window.addEventListener('languagechange', onBrowserChange)
    window.addEventListener('storage', onStorage)
  }
  subscribers.add(updateView)
  return () => {
    subscribers.delete(updateView)
    if (!subscribers.size) {
      window.removeEventListener('languagechange', onBrowserChange)
      window.removeEventListener('storage', onStorage)
    }
  }
}

// Refresh the existing React tree. A language choice must never reload a
// temporary wardrobe or start a second IndexedDB session.
export function useLanguage() {
  return useSyncExternalStore(subscribe, () => current)
}
