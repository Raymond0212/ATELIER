import { Check, RefreshCw } from 'lucide-react'
import { t } from '../i18n'
import type { AppVersion } from '../pwa/useAppUpdates'

export function OfflineBadge({ ready }: { ready: boolean }) {
  return ready ? (
    <span className="offline-ready">
      <Check size={15} />
      {t('updates.offlineReady')}
    </span>
  ) : null
}
const status = {
  idle: 'updates.idle',
  checking: 'updates.checking',
  current: 'updates.current',
  installing: 'updates.installing',
  waiting: 'updates.waiting',
  reload: 'updates.reload',
  offline: 'updates.offline',
  error: 'updates.error',
  broken: 'updates.broken',
} as const
function label(version: AppVersion) {
  return version.applying
    ? t('updates.reloading')
    : version.phase === 'reload'
      ? t('updates.reloadNow')
      : version.available
        ? t('updates.apply')
        : t('updates.refresh')
}
export function UpdatePrompt({ version }: { version: AppVersion }) {
  if (!version.available || version.later || version.busy || !version.enabled) return null
  return (
    <div className="version-prompt">
      <span role="status">
        {version.notice ||
          (version.phase === 'reload' ? t('updates.otherWindow') : t('updates.ready'))}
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
          {t('updates.later')}
        </button>
      </div>
    </div>
  )
}

export function AppUpdates({ version, inactive }: { version: AppVersion; inactive: boolean }) {
  if (!version.enabled) return null
  const pending = version.phase === 'checking' || version.phase === 'installing' || version.applying
  return (
    <section className="app-updates" aria-label={t('updates.title')} data-ready={version.available}>
      <span className="eyebrow">{t('updates.title')}</span>
      <p role="status">{version.notice || t(status[version.phase])}</p>
      <div>
        {!version.available && (
          <button
            type="button"
            className="button plain"
            disabled={pending || inactive}
            onClick={() => void version.check()}
          >
            <RefreshCw size={15} />
            {t('updates.check')}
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
