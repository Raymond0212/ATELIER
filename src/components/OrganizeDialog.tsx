import { useState } from 'react'
import { pieceCount } from '../domain/labels'
import { type Organize, organize, selectionCurrent, type TagSet } from '../domain/organize'
import type { Piece, Wardrobe } from '../domain/types'
import { Dialog } from './Dialog'
import { Photo } from './Photo'
import { TagFields } from './Tags'

interface Props {
  operation: Organize['kind']
  items: Piece[]
  wardrobe: Wardrobe
  close: () => void
  commit: (state: Wardrobe, label: string) => Promise<boolean>
  error: string
}
const titles = { archive: 'Move to archive?', restore: 'Return to closet?', tags: 'Edit tags' }
const labels = { archive: 'Archived', restore: 'Restored', tags: 'Updated' }

export function SelectionSummary({ items }: { items: Piece[] }) {
  return (
    <div className="selection-summary">
      <div className="selection-photos" aria-hidden="true">
        {items.slice(0, 4).map((piece) => (
          <span key={piece.id}>
            <Photo piece={piece} />
          </span>
        ))}
      </div>
      <p>{items.length === 1 ? items[0].name : pieceCount(items.length)}</p>
    </div>
  )
}

export function OrganizeDialog({ operation, items, wardrobe, close, commit, error }: Props) {
  const [mode, setMode] = useState<'add' | 'remove'>('add')
  const [tags, setTags] = useState<TagSet>({})
  const [busy, setBusy] = useState(false)
  const count = pieceCount(items.length)
  const active = operation === 'restore' ? (wardrobe.archived ?? []) : wardrobe.closet
  const valid = selectionCurrent(active, items)
  const action: Organize =
    operation === 'tags' ? { kind: operation, mode, ...tags } : { kind: operation }
  const next = organize(wardrobe, items, action)
  const locked = wardrobe.locks.filter((slot) =>
    items.some((item) => item.id === wardrobe.outfit[slot]),
  )
  const confirm =
    operation === 'tags'
      ? 'Apply tags'
      : `${operation === 'archive' ? 'Archive' : 'Restore'} ${count}`

  async function apply() {
    if (busy || !valid || next === wardrobe) return
    setBusy(true)
    if (!(await commit(next, `${labels[operation]} ${count}`))) setBusy(false)
  }
  return (
    <Dialog
      title={titles[operation]}
      className="organize-sheet"
      close={() => {
        if (!busy) close()
      }}
    >
      <div className="organize-body">
        <SelectionSummary items={items} />
        {!valid ? (
          <p className="problem" role="alert">
            Your selection changed in another window. Close this panel and select the pieces again.
          </p>
        ) : operation === 'tags' ? (
          <>
            <div className="tag-modes">
              <button type="button" aria-pressed={mode === 'add'} onClick={() => setMode('add')}>
                Add tags
              </button>
              <button
                type="button"
                aria-pressed={mode === 'remove'}
                onClick={() => setMode('remove')}
              >
                Remove tags
              </button>
            </div>
            <TagFields tags={tags} change={(changed) => setTags({ ...tags, ...changed })} />
            <p className="hint">
              {next === wardrobe && (tags.seasons || tags.occasions)
                ? 'These tags would leave your selection unchanged.'
                : 'Only the tags you choose will change. Saved looks update too.'}
            </p>
          </>
        ) : operation === 'archive' ? (
          <>
            <p>
              Archived pieces stay in saved looks and backups. They won’t appear in new matches
              until you restore them.
            </p>
            {locked.length > 0 && (
              <p className="hint">
                {locked.length === 1
                  ? 'One selected piece is locked. Archiving releases its lock.'
                  : `${locked.length} selected pieces are locked. Archiving releases their locks.`}
              </p>
            )}
          </>
        ) : (
          <p>
            Return {items.length === 1 ? 'this piece' : 'these pieces'} to your closet and include{' '}
            {items.length === 1 ? 'it' : 'them'} in outfit suggestions.
          </p>
        )}
        {error && (
          <p className="problem" role="alert">
            {error}
          </p>
        )}
      </div>
      <div className="form-end">
        <button type="button" className="button plain" disabled={busy} onClick={close}>
          Cancel
        </button>
        <button
          type="button"
          className="button solid"
          disabled={busy || !valid || next === wardrobe}
          onClick={() => void apply()}
        >
          {confirm}
        </button>
      </div>
    </Dialog>
  )
}
