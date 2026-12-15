import { ChevronDown, Download, HardDrive, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Wardrobe } from '../domain/types'
import {
  type CutoutStatus,
  cutoutStatus,
  downloadCutout,
  removeCutoutFiles,
} from '../photo/assistant'
import { userPhotos } from '../storage/database'
import { AppUpdates } from './AppUpdates'

const messages = {
  unavailable: 'Offline downloads need browser storage. Reopen ATELIER online to try again.',
  ready: 'Automatic cutout is ready offline.',
  partial: 'Some files are missing. Finish the download to cut out garments offline.',
  missing: 'Download before going offline or get it when you first remove a background.',
  checking: 'Checking download…',
  download: 'Downloading cutout…',
  remove: 'Removing cutout files…',
}

function siteUsage() {
  return navigator.storage
    ?.estimate?.()
    .then(({ usage }) => {
      if (usage === undefined || !Number.isFinite(usage)) return ''
      const size =
        usage < 1_000_000 ? `${Math.ceil(usage / 1000)} KB` : `${(usage / 1_000_000).toFixed(1)} MB`
      return `About ${size} used by this site, including app files.`
    })
    .catch(() => '')
}

function LocalFiles({ wardrobe }: { wardrobe: Wardrobe }) {
  const count = userPhotos(wardrobe).length
  const [status, setStatus] = useState<CutoutStatus>()
  const [busy, setBusy] = useState<'download' | 'remove'>()
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState('')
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
        setError(
          action === 'download'
            ? 'Could not download cutout. Check your connection and free space, then try again. The brush still works offline.'
            : 'Could not remove the download. Try again after closing other ATELIER tabs.',
        )
      }
    } finally {
      window.clearTimeout(timeout)
      request.current = null
      setBusy(undefined)
    }
  }
  return (
    <div className="device-files">
      <strong>
        {count} local {count === 1 ? 'photo' : 'photos'}
      </strong>
      <p>{space} This count includes saved looks and archived pieces. Each photo counts once.</p>
      <div className="device-cutout">
        <span className="eyebrow">Automatic cutout</span>
        <p role="status">{messages[busy ?? status ?? 'checking']}</p>
        {status && status !== 'unavailable' && (
          <>
            <p>19.5 MB · The manual brush works without a download.</p>
            {confirm ? (
              <>
                <p>
                  Remove the automatic cutout files? Your pieces and photos stay here. You’ll need a
                  connection to download the tool again.
                </p>
                <button
                  type="button"
                  className="button solid wide"
                  onClick={() => void update('remove')}
                >
                  Remove cutout files
                </button>
                <button
                  type="button"
                  className="button plain wide"
                  onClick={() => setConfirm(false)}
                >
                  Keep download
                </button>
              </>
            ) : busy ? (
              busy === 'download' && (
                <button
                  type="button"
                  className="button outline wide"
                  onClick={() => request.current?.abort()}
                >
                  Stop download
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
                    {status === 'partial' ? 'Finish download' : 'Download cutout'}
                  </button>
                )}
                {status !== 'missing' && (
                  <button
                    type="button"
                    className="button outline wide"
                    onClick={() => setConfirm(true)}
                  >
                    <Trash2 size={16} />
                    Remove download
                  </button>
                )}
              </>
            )}
          </>
        )}
        {error && (
          <p className="problem" role="alert">
            {error}
          </p>
        )}
      </div>
      <AppUpdates />
    </div>
  )
}

export function OfflineTools({ wardrobe }: { wardrobe: Wardrobe }) {
  const [open, toggle] = useState(false)
  return (
    <details className="offline-tools" onToggle={(event) => toggle(event.currentTarget.open)}>
      <summary>
        <HardDrive size={19} />
        Storage &amp; offline
        <ChevronDown className="device-chevron" size={16} />
      </summary>
      {open && <LocalFiles wardrobe={wardrobe} />}
    </details>
  )
}
