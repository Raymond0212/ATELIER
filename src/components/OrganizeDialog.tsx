import { useState } from 'react'
import { pieceCount } from '../domain/labels'
import { type Organize, organize, selectionCurrent, type TagSet } from '../domain/organize'
import type { Piece, Wardrobe } from '../domain/types'
import { t } from '../i18n'
import { Dialog } from './Dialog'
import { Photo } from './Photo'
import { TagFields } from './Tags'

interface Props {
  operation: Organize['kind']
  items: Piece[]
  wardrobe: Wardrobe
  close: () => void
  commit: (state: Wardrobe, label: () => string) => Promise<boolean>
  error: string
}
const titles = {
  archive: 'organize.archive',
  restore: 'organize.restore',
  tags: 'organize.tags',
} as const
const labels = {
  archive: 'organize.archived',
  restore: 'organize.restored',
  tags: 'organize.updated',
} as const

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
      ? t('organize.apply')
      : t(operation === 'archive' ? 'organize.archivePieces' : 'organize.restorePieces', {
          count: items.length,
        })

  async function apply() {
    if (busy || !valid || next === wardrobe) return
    setBusy(true)
    if (!(await commit(next, () => t(labels[operation], { count: items.length })))) setBusy(false)
  }
  return (
    <Dialog
      title={t(titles[operation])}
      className="organize-sheet"
      close={() => {
        if (!busy) close()
      }}
    >
      <div className="organize-body">
        <SelectionSummary items={items} />
        {!valid ? (
          <p className="problem" role="alert">
            {t('organize.conflict')}
          </p>
        ) : operation === 'tags' ? (
          <>
            <div className="tag-modes">
              <button type="button" aria-pressed={mode === 'add'} onClick={() => setMode('add')}>
                {t('organize.add')}
              </button>
              <button
                type="button"
                aria-pressed={mode === 'remove'}
                onClick={() => setMode('remove')}
              >
                {t('organize.remove')}
              </button>
            </div>
            <TagFields tags={tags} change={(changed) => setTags({ ...tags, ...changed })} />
            <p className="hint">
              {next === wardrobe && (tags.seasons || tags.occasions)
                ? t('organize.unchanged')
                : t('organize.hint')}
            </p>
          </>
        ) : operation === 'archive' ? (
          <>
            <p>{t('organize.keep')}</p>
            {locked.length > 0 && (
              <p className="hint">
                {locked.length === 1
                  ? t('organize.locked')
                  : t('organize.locks', { count: locked.length })}
              </p>
            )}
          </>
        ) : (
          <p>{t(items.length === 1 ? 'organize.returnOne' : 'organize.return')}</p>
        )}
        {error && (
          <p className="problem" role="alert">
            {error}
          </p>
        )}
      </div>
      <div className="form-end">
        <button type="button" className="button plain" disabled={busy} onClick={close}>
          {t('common.cancel')}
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
