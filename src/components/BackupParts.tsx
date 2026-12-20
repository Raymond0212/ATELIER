import { Check, Download as DownloadIcon, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { LocalizedError, locale, type PlainKey, t } from '../i18n'
import { type Download, startDownload } from '../storage/archive'
import { Dialog } from './Dialog'

export interface BackupSet {
  revision: number
  parts: Download[]
}

interface Props {
  downloads: BackupSet
  revision: number
  back: () => void
  close: () => void
}

function sizeLabel(bytes: number) {
  const unit = bytes >= 1_000_000 ? 'megabyte' : 'kilobyte'
  return new Intl.NumberFormat(locale(), { style: 'unit', unit, maximumFractionDigits: 1 }).format(
    bytes / (unit === 'megabyte' ? 1_000_000 : 1000),
  )
}

// A browser can acknowledge a click but still cancel a download. Track
// requests and allow retries without claiming the files have been saved.
export function BackupParts({ downloads, revision, back, close }: Props) {
  const [requested, setRequested] = useState(() => new Set<number>())
  const [preparing, setPreparing] = useState<number>()
  const [problem, setProblem] = useState<PlainKey | ''>('')
  const { parts } = downloads
  const total = parts.length
  const stale = revision !== downloads.revision || problem === 'parts.changed'
  const busy = preparing !== undefined
  async function download(i: number) {
    if (busy || stale) return
    setProblem('')
    setPreparing(i + 1)
    try {
      await startDownload(parts[i])
      setRequested((previous) => new Set(previous).add(i))
    } catch (e) {
      setProblem(e instanceof LocalizedError ? e.key : 'backup.failed')
    } finally {
      setPreparing(undefined)
    }
  }
  return (
    <Dialog
      title={t('parts.title')}
      close={() => {
        if (!busy) close()
      }}
      className="backup-parts"
    >
      <div className="manage-body">
        <p>{t('parts.intro')}</p>
        <p className="hint">{t('parts.check')}</p>
        <p className="parts-status" role="status">
          {preparing
            ? t('parts.starting', { number: preparing, total })
            : t('parts.progress', { requested: requested.size, total })}
        </p>
        {(problem || stale) && (
          <p className="problem" role="alert">
            {stale ? t('parts.changed') : problem && t(problem)}
          </p>
        )}
        {parts.map((part, index) => {
          const number = index + 1
          const Icon = requested.has(index) ? Check : DownloadIcon
          return (
            <button
              type="button"
              className="part-file"
              key={part.name}
              disabled={busy || stale}
              onClick={() => void download(index)}
            >
              <Icon size={19} />
              <span>
                {t('parts.download', { number, total })} · {sizeLabel(part.size)}
                <span>
                  {part.name}
                  {requested.has(index) && <span className="sr-only"> {t('parts.requested')}</span>}
                </span>
              </span>
              {requested.has(index) && <RefreshCw size={15} />}
            </button>
          )
        })}
        <p className="hint">{t('manage.privacy')}</p>
        <button type="button" className="button outline wide" disabled={busy} onClick={back}>
          {t('parts.back')}
        </button>
      </div>
    </Dialog>
  )
}
