import { useMemo, useState } from 'react'
import { pieceCount } from '../domain/labels'
import { selectWardrobe } from '../domain/selection'
import type { Piece, Wardrobe } from '../domain/types'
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
      const { downloadBackup } = await import('../storage/backup')
      await downloadBackup(include ? slice : { ...slice, saved: [] }, storage.photo, 'selection')
      finish()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not prepare this ZIP. Try fewer pieces.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      title="Export pieces"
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
                {pieceCount(selected.length)}
                {archived ? ' archived' : ''} · {count} local {count === 1 ? 'photo' : 'photos'}
              </summary>
              <ul>
                {selected.map((piece) => (
                  <li key={piece.id}>{piece.name}</li>
                ))}
              </ul>
            </details>
            <p>
              Keep a smaller ZIP of these pieces, their tags and photos. Importing it adds new items
              only. Your settings and skin swatch stay here.
            </p>
            {!!looks && (
              <label className="profile-export">
                <input
                  type="checkbox"
                  checked={include}
                  disabled={busy}
                  onChange={(e) => setInclude(e.currentTarget.checked)}
                />
                Include {looks} saved {looks === 1 ? 'look' : 'looks'} made entirely from these
                pieces
              </label>
            )}
            <p className="hint">
              Keep this file private. For a complete backup, use Manage closet.
            </p>
          </>
        ) : (
          <p role="alert">Your selection changed. Close this panel and select the pieces again.</p>
        )}
        {error && (
          <p className="problem" role="alert">
            {error}
          </p>
        )}
        {busy && (
          <p className="hint" role="status">
            Preparing ZIP…
          </p>
        )}
      </div>
      <div className="form-end">
        <button type="button" className="button plain" onClick={close} disabled={busy}>
          Cancel
        </button>
        <button
          type="button"
          className="button solid"
          disabled={!slice || busy}
          onClick={() => void download()}
        >
          Download selection
        </button>
      </div>
    </Dialog>
  )
}
