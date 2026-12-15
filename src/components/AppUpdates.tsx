import { Check, RefreshCw } from 'lucide-react'
import type { AppVersion } from '../pwa/useAppUpdates'

export function OfflineBadge({ ready }: { ready: boolean }) {
  return ready ? (
    <span className="offline-ready">
      <Check size={15} />
      Available offline
    </span>
  ) : null
}
const status = {
  idle: 'Reload to reopen your saved wardrobe and refresh the interface.',
  checking: 'Checking for updates…',
  current: 'Your app is up to date.',
  installing: 'Downloading new app files…',
  waiting:
    'Update ready. Reload for the latest interface and features. Your clothes, photos and looks stay on this device.',
  reload: 'An update is active in another window. Reload to use it here.',
  offline: 'Reconnect to check for updates. You can keep using your closet offline.',
  error: 'Couldn’t check for updates. Retry or reload the version stored on this device.',
  broken: 'Couldn’t prepare the new version. Your current app is still available.',
}
function label(version: AppVersion) {
  return version.applying
    ? 'Reloading…'
    : version.phase === 'reload'
      ? 'Reload now'
      : version.available
        ? 'Update now'
        : 'Reload app'
}
export function UpdatePrompt({ version }: { version: AppVersion }) {
  if (!version.available || version.later || version.busy || !version.enabled) return null
  return (
    <div className="version-prompt">
      <span role="status">
        {version.notice ||
          (version.phase === 'reload' ? 'App updated in another window' : 'App update ready')}
      </span>
      <div>
        <button
          type="button"
          className="update-action"
          disabled={version.applying}
          onClick={() => void version.refresh()}
        >
          {label(version)}
        </button>
        <button type="button" disabled={version.applying} onClick={version.dismiss}>
          Later
        </button>
      </div>
    </div>
  )
}

export function AppUpdates({ version, inactive }: { version: AppVersion; inactive: boolean }) {
  if (!version.enabled) return null
  const pending = version.phase === 'checking' || version.phase === 'installing' || version.applying
  return (
    <section className="app-updates" aria-label="App updates" data-ready={version.available}>
      <span className="eyebrow">App updates</span>
      <p role="status">{version.notice || status[version.phase]}</p>
      <div>
        {!version.available && (
          <button
            type="button"
            className="button plain"
            disabled={pending || inactive}
            onClick={() => void version.check()}
          >
            <RefreshCw size={15} />
            Check for updates
          </button>
        )}
        <button
          type="button"
          className={version.available ? 'button solid wide' : 'button outline'}
          disabled={pending || version.busy || inactive}
          onClick={() => void version.refresh()}
        >
          {label(version)}
        </button>
      </div>
    </section>
  )
}
