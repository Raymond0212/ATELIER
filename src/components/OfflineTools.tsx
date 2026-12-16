import { ChevronDown, Download, HardDrive, Trash2 } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Wardrobe } from '../domain/types'
import { t } from '../i18n'
import {
  type CutoutStatus,
  cutoutStatus,
  downloadCutout,
  removeCutoutFiles,
} from '../photo/assistant'
import { useUpdateGuard } from '../pwa/activation'
import { userPhotos } from '../storage/database'

const messages = {
  unavailable: 'offline.unavailable',
  ready: 'offline.ready',
  partial: 'offline.partial',
  missing: 'offline.missing',
  checking: 'offline.checking',
  download: 'offline.downloading',
  remove: 'offline.removing',
} as const

function siteUsage() {
  return navigator.storage
    ?.estimate?.()
    .then(({ usage }) => {
      if (usage === undefined || !Number.isFinite(usage)) return ''
      const size =
        usage < 1_000_000 ? `${Math.ceil(usage / 1000)} KB` : `${(usage / 1_000_000).toFixed(1)} MB`
      return size
    })
    .catch(() => '')
}

const retention = {
  optional: 'retention.info',
  pending: 'retention.pending',
  granted: 'retention.granted',
  denied: 'retention.denied',
  error: 'retention.error',
} as const

function Retention() {
  const [status, setStatus] = useState<keyof typeof retention>()
  useEffect(() => {
    const storage = navigator.storage
    if (!storage?.persisted || !storage.persist) return
    let live = true
    void storage
      .persisted()
      .then((saved) => {
        if (live) setStatus(saved ? 'granted' : 'optional')
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  if (!status) return null

  async function request() {
    setStatus('pending')
    try {
      setStatus((await navigator.storage.persist()) ? 'granted' : 'denied')
    } catch {
      setStatus('error')
    }
  }
  return (
    <div className="retention">
      <p role="status">{t(retention[status])}</p>
      {status === 'optional' && (
        <button type="button" onClick={() => void request()}>
          {t('retention.request')}
        </button>
      )}
    </div>
  )
}

interface FilesProps {
  wardrobe: Wardrobe
  onBusy: (busy: boolean) => void
}
function LocalFiles({ wardrobe, onBusy }: FilesProps) {
  const count = userPhotos(wardrobe).length
  const [status, setStatus] = useState<CutoutStatus>()
  const [busy, setBusy] = useState<'download' | 'remove'>()
  useUpdateGuard(!!busy)
  useLayoutEffect(() => {
    if (!busy) return
    onBusy(true)
    return () => onBusy(false)
  }, [busy, onBusy])
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState<'' | 'offline.downloadFailed' | 'offline.removeFailed'>('')
  const [space, setSpace] = useState('')
  const request = useRef<AbortController>(null)
  useEffect(() => {
    let live = true
    if (!busy) {
      void cutoutStatus().then((value) => {
        if (live) setStatus(value)
      })
      void siteUsage()?.then((value) => {
        if (live) setSpace(value)
      })
    }
    return () => {
      live = false
    }
  }, [busy])
  useEffect(() => () => request.current?.abort(), [])
  async function update(action: 'download' | 'remove') {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    const timeout = window.setTimeout(() => controller.abort('timeout'), 90000)
    setBusy(action)
    setConfirm(false)
    setError('')
    try {
      if (action === 'download') await downloadCutout(controller.signal)
      else await removeCutoutFiles()
    } catch {
      if (!controller.signal.aborted || controller.signal.reason === 'timeout') {
        setError(action === 'download' ? 'offline.downloadFailed' : 'offline.removeFailed')
      }
    } finally {
      window.clearTimeout(timeout)
      request.current = null
      setBusy(undefined)
    }
  }
  return (
    <div className="device-files">
      <strong>{t('count.localPhotos', { count })}</strong>
      <p>{t('offline.count', { space: space ? t('offline.space', { size: space }) : '' })}</p>
      <Retention />
      <div className="device-cutout">
        <span className="eyebrow">{t('offline.cutout')}</span>
        <p role="status">{t(messages[busy ?? status ?? 'checking'])}</p>
        {status && status !== 'unavailable' && (
          <>
            <p>{t('offline.manual')}</p>
            {confirm ? (
              <>
                <p>{t('offline.removeHint')}</p>
                <button
                  type="button"
                  className="button solid wide"
                  onClick={() => void update('remove')}
                >
                  {t('offline.confirm')}
                </button>
                <button
                  type="button"
                  className="button plain wide"
                  onClick={() => setConfirm(false)}
                >
                  {t('offline.keep')}
                </button>
              </>
            ) : busy ? (
              busy === 'download' && (
                <button
                  type="button"
                  className="button outline wide"
                  onClick={() => request.current?.abort()}
                >
                  {t('offline.stop')}
                </button>
              )
            ) : (
              <>
                {status !== 'ready' && (
                  <button
                    type="button"
                    className="button outline wide"
                    onClick={() => void update('download')}
                  >
                    <Download size={16} />
                    {status === 'partial' ? t('offline.finish') : t('offline.download')}
                  </button>
                )}
                {status !== 'missing' && (
                  <button
                    type="button"
                    className="button outline wide"
                    onClick={() => setConfirm(true)}
                  >
                    <Trash2 size={16} />
                    {t('offline.remove')}
                  </button>
                )}
              </>
            )}
          </>
        )}
        {error && (
          <p className="problem" role="alert">
            {t(error)}
          </p>
        )}
      </div>
    </div>
  )
}

export function OfflineTools({ inactive, ...props }: FilesProps & { inactive: boolean }) {
  const [open, toggle] = useState(false)
  return (
    <details
      inert={inactive}
      className="offline-tools"
      onToggle={(event) => toggle(event.currentTarget.open)}
    >
      <summary>
        <HardDrive size={19} />
        {t('offline.title')}
        <ChevronDown className="device-chevron" size={16} />
      </summary>
      {open && <LocalFiles {...props} />}
    </details>
  )
}
