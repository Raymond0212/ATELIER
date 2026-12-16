import { useMemo, useState } from 'react'
import { pieceCount } from '../domain/labels'
import { selectWardrobe } from '../domain/selection'
import type { Piece, Wardrobe } from '../domain/types'
import { LocalizedError, t } from '../i18n'
import { downloadBackup } from '../storage/backup'
import { userPhotos } from '../storage/database'
import { useStorage } from '../storage/session'
import { Dialog } from './Dialog'
import { SelectionSummary } from './OrganizeDialog'

interface Props {
  wardrobe: Wardrobe
  selected: Piece[]
  archived: boolean
  close: () => void
  finish: () => void
}
export function ExportSelection({ wardrobe, selected, archived, close, finish }: Props) {
  const storage = useStorage()
  const [include, setInclude] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const slice = useMemo(
    () => selectWardrobe(wardrobe, selected, archived),
    [wardrobe, selected, archived],
  )
  const count = slice ? userPhotos(slice).length : 0
  const looks = slice?.saved.length ?? 0
  async function download() {
    if (!slice || busy) return
    setBusy(true)
    setError('')
    try {
      await downloadBackup(include ? slice : { ...slice, saved: [] }, storage.photo, 'selection')
      finish()
    } catch (e) {
      setError(e instanceof LocalizedError ? t(e.key) : t('export.failed'))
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
        <SelectionSummary items={selected} />
        {slice ? (
          <>
            <details className="export-list">
              <summary>
                {archived
                  ? t('export.archived', { pieces: pieceCount(selected.length) })
                  : pieceCount(selected.length)}{' '}
                · {t('count.localPhotos', { count })}
              </summary>
              <ul>
                {selected.map((piece) => (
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
        ) : (
          <p role="alert">{t('export.changed')}</p>
        )}
        {error && (
          <p className="problem" role="alert">
            {error}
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
          disabled={!slice || busy}
          onClick={() => void download()}
        >
          {t('export.download')}
        </button>
      </div>
    </Dialog>
  )
}
