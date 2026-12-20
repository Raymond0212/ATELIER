import { useMemo, useState } from 'react'
import { pieceCount } from '../domain/labels'
import { selectWardrobe } from '../domain/selection'
import type { Piece, Wardrobe } from '../domain/types'
import { LocalizedError, type PlainKey, t } from '../i18n'
import { startDownload } from '../storage/archive'
import { prepareSelection } from '../storage/backup'
import { userPhotos } from '../storage/database'
import { useStorage } from '../storage/session'
import { Dialog } from './Dialog'
import { SelectionSummary } from './OrganizeDialog'

interface Props {
  wardrobe: Wardrobe
  revision: number
  refresh: () => Promise<void>
  selected: Piece[]
  archived: boolean
  close: () => void
  finish: () => void
}
export function ExportSelection({
  wardrobe,
  revision,
  refresh,
  selected,
  archived,
  close,
  finish,
}: Props) {
  const storage = useStorage()
  const [include, setInclude] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<PlainKey | ''>('')
  const [reviewed, setReviewed] = useState(() => {
    // A replacement can keep the same IDs and metadata but change the photos
    // between selecting the pieces and opening this panel.
    const current = new Set(archived ? wardrobe.archived : wardrobe.closet)
    return selected.every((piece) => current.has(piece)) ? revision : undefined
  })
  const stale = reviewed !== revision || error === 'export.stale'
  const slice = useMemo(
    () => selectWardrobe(wardrobe, selected, archived),
    [wardrobe, selected, archived],
  )
  const items = archived ? slice?.archived : slice?.closet
  const count = slice ? userPhotos(slice).length : 0
  const looks = slice?.saved.length ?? 0
  async function download() {
    if (!slice || stale || busy) return
    setBusy(true)
    setError('')
    try {
      const plan = await prepareSelection(
        { wardrobe: include ? slice : { ...slice, saved: [] }, revision },
        storage,
      )
      await startDownload(plan)
      finish()
    } catch (e) {
      setError(e instanceof LocalizedError ? e.key : 'export.failed')
      await refresh()
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      title={t('export.title')}
      close={() => {
        if (!busy) close()
      }}
      className="organize-sheet"
    >
      <div className="organize-body">
        {!items ? (
          <p role="alert">{t('export.changed')}</p>
        ) : stale ? (
          <>
            <p role="alert">{t('export.stale')}</p>
            <button
              type="button"
              className="button outline wide"
              disabled={busy}
              onClick={() => {
                setInclude(false)
                setError('')
                setReviewed(revision)
              }}
            >
              {t('export.review')}
            </button>
          </>
        ) : (
          <>
            <SelectionSummary items={items} />
            <details className="export-list">
              <summary>
                {archived
                  ? t('export.archived', { pieces: pieceCount(items.length) })
                  : pieceCount(items.length)}{' '}
                · {t('count.localPhotos', { count })}
              </summary>
              <ul>
                {items.map((piece) => (
                  <li key={piece.id}>{piece.name}</li>
                ))}
              </ul>
            </details>
            <p>{t('export.info')}</p>
            {!!looks && (
              <label className="profile-export">
                <input
                  type="checkbox"
                  checked={include}
                  disabled={busy}
                  onChange={(e) => setInclude(e.currentTarget.checked)}
                />
                {t('export.include', { count: looks })}
              </label>
            )}
            <p className="hint">{t('export.privacy')}</p>
          </>
        )}
        {items && !stale && error && (
          <p className="problem" role="alert">
            {t(error)}
          </p>
        )}
        {busy && (
          <p className="hint" role="status">
            {t('export.preparing')}
          </p>
        )}
      </div>
      <div className="form-end">
        <button type="button" className="button plain" onClick={close} disabled={busy}>
          {t('common.cancel')}
        </button>
        <button
          type="button"
          className="button solid"
          disabled={!slice || stale || busy}
          onClick={() => void download()}
        >
          {t('export.download')}
        </button>
      </div>
    </Dialog>
  )
}
