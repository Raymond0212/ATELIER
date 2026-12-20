import { LockKeyhole } from 'lucide-react'
import { useMemo, useState } from 'react'
import { categoryLabel } from '../domain/labels'
import { type LaundryOperation, organize, selectionCurrent } from '../domain/organize'
import { pieceSearch } from '../domain/search'
import type { Piece, Wardrobe } from '../domain/types'
import { t } from '../i18n'
import { Dialog } from './Dialog'
import { Photo } from './Photo'
import { SearchField } from './SearchField'

interface Props {
  wardrobe: Wardrobe
  items: Piece[]
  operation: LaundryOperation
  commit: (state: Wardrobe, label: () => string) => Promise<boolean>
  close: () => void
  error: string
}

const batch = 32

export function Laundry({ wardrobe, items, operation, commit, close, error }: Props) {
  const clean = operation === 'clean'
  const [query, search] = useState('')
  const [limit, setLimit] = useState(batch)
  const [checked, setChecked] = useState(
    () => new Set(clean && items.length > 1 ? [] : items.map((item) => item.id)),
  )
  const [busy, setBusy] = useState(false)
  const source = clean ? (wardrobe.laundry ?? []) : wardrobe.closet
  const valid = useMemo(() => selectionCurrent(source, items), [source, items])
  const results = useMemo(() => items.filter(pieceSearch(query)), [items, query])
  const selected = items.filter((p) => checked.has(p.id))
  const visible = results.filter((p) => checked.has(p.id)).length
  const allShown = !!results.length && visible === results.length
  const hidden = selected.length - visible
  const locked = (piece: Piece) =>
    wardrobe.locks.includes(piece.category) && wardrobe.outfit[piece.category] === piece.id
  const unlock = selected
    .filter(locked)
    .map((item) => item.name)
    .join(' · ')

  function toggle(pieces: Piece[], add: boolean) {
    const next = new Set(checked)
    for (const p of pieces) {
      if (add) next.add(p.id)
      else next.delete(p.id)
    }
    setChecked(next)
  }

  async function apply() {
    if (!valid || busy || !selected.length) return
    const next = organize(wardrobe, selected, { kind: operation })
    if (next === wardrobe) return
    setBusy(true)
    if (
      !(await commit(next, () =>
        t(clean ? 'laundry.cleaned' : 'laundry.sent', { count: selected.length }),
      ))
    )
      setBusy(false)
  }

  return (
    <Dialog
      title={t(clean ? 'laundry.title' : 'laundry.send')}
      className="laundry-sheet"
      close={() => {
        if (!busy) close()
      }}
    >
      <div className="laundry-body">
        <p className="hint">{t(clean ? 'laundry.return' : 'laundry.pause')}</p>
        {items.length > 1 && (
          <>
            <SearchField
              label={t('laundry.search')}
              query={query}
              change={(value) => {
                search(value)
                setLimit(batch)
              }}
            />
            <div className="laundry-tools">
              <p className="laundry-count" role="status">
                {t('closet.selected', { count: selected.length })}
                {hidden > 0 && <> · {t('closet.hidden', { count: hidden })}</>}
              </p>
              <button
                type="button"
                className="select-all"
                disabled={busy || !results.length}
                onClick={() => toggle(results, !allShown)}
              >
                {results.length > limit
                  ? t(allShown ? 'closet.deselect' : 'closet.selectAll', { count: results.length })
                  : t(allShown ? 'closet.deselectShown' : 'closet.selectShown')}
              </button>
            </div>
          </>
        )}
        {!results.length && (
          <p className="hint" role="status">
            {t('closet.noResults')}
          </p>
        )}
        {results.slice(0, limit).map((piece) => (
          <label className="laundry-item" key={piece.id}>
            <span className="insight-thumb" aria-hidden="true">
              <Photo lazy piece={piece} />
            </span>
            <span>
              <span className="eyebrow">{categoryLabel(piece.category)}</span>
              <span className="insight-name">{piece.name}</span>
            </span>
            {locked(piece) && <LockKeyhole size={16} aria-hidden="true" />}
            <input
              type="checkbox"
              checked={checked.has(piece.id)}
              disabled={busy || !valid}
              onChange={(e) => toggle([piece], e.currentTarget.checked)}
            />
          </label>
        ))}
        {results.length > limit && (
          <button
            type="button"
            className="button outline wide"
            onClick={() => setLimit(limit + batch)}
          >
            {t('closet.more', { shown: limit, total: results.length })}
          </button>
        )}
      </div>
      <div className="laundry-footer">
        {!valid ? (
          <p className="problem" role="alert">
            {t('organize.conflict')}
          </p>
        ) : (
          unlock.length > 0 && (
            <p className={unlock.length > 80 ? 'hint long-warning' : 'hint'} role="status">
              {t('laundry.unlock', { pieces: unlock })}
            </p>
          )
        )}
        {error && (
          <p className="problem" role="alert">
            {error}
          </p>
        )}
        <div className="form-end">
          <button type="button" className="button plain" disabled={busy} onClick={close}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="button solid"
            disabled={!valid || busy || !selected.length}
            onClick={() => void apply()}
          >
            {t(clean ? 'laundry.clean' : 'laundry.wash', { count: selected.length })}
          </button>
        </div>
      </div>
    </Dialog>
  )
}
