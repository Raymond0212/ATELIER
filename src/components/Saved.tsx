import { ArrowRight, Bookmark, BookmarkMinus, CalendarPlus, Expand, Pencil } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { isEarlierLook, isSample } from '../domain/collection'
import { pieceCount } from '../domain/labels'
import { match } from '../domain/matching'
import { planLabel } from '../domain/plan'
import { laundryInLook } from '../domain/references'
import { lookSearch } from '../domain/search'
import type { Look, Piece, Wardrobe } from '../domain/types'
import { t } from '../i18n'
import type { MessageKey } from '../i18n/en'
import { Dialog, DiscardChanges } from './Dialog'
import { OutfitPalette } from './OutfitPalette'
import { Photo } from './Photo'
import { SearchField } from './SearchField'

const sampleNames: Partial<Record<string, Extract<MessageKey, `sample.${string}`>>> = {
  h1: 'sample.h1',
  h2: 'sample.h2',
  c1: 'sample.c1',
  c2: 'sample.c2',
  c3: 'sample.c3',
  c4: 'sample.c4',
  p1: 'sample.p1',
  p2: 'sample.p2',
  s1: 'sample.s1',
  s2: 'sample.s2',
}

// The exact historical name is part of the migration fingerprint. Only
// translate the presentation of a recognized sample, never a personal edit.
function displayPiece(piece: Piece) {
  const key = sampleNames[piece.id]
  return key && isSample(piece) ? { ...piece, name: t(key) } : piece
}

export function lookTitle(look: Look) {
  if (look.name) return look.name
  const lead = look.pieces.find((piece) => piece.category === 'top' || piece.category === 'dress')
  return displayPiece(lead ?? look.pieces[0]).name
}

export function Pieces({
  look,
  muted,
}: {
  look: Pick<Look, 'pieces'>
  muted?: ReadonlySet<string>
}) {
  return (
    <div className="saved-pieces">
      {look.pieces.map((piece) => (
        <div
          key={piece.id}
          className="saved-piece"
          title={piece.name}
          data-muted={muted?.has(piece.id)}
        >
          <Photo lazy piece={piece} alt={piece.name} />
        </div>
      ))}
    </div>
  )
}

interface Props {
  wardrobe: Wardrobe
  wear: (look: Look) => void
  board: (look: Look) => void
  schedule: (look: Look) => void
  forget: (look: Look) => void
  rename: (look: Look) => void
  explore: () => void
}

export function Saved({ wardrobe, wear, forget, rename, explore, board, schedule }: Props) {
  const [query, setQuery] = useState('')
  const personal = wardrobe.saved.filter((look) => !isEarlierLook(look))
  const earlier = wardrobe.saved.filter(isEarlierLook)
  const results = personal.filter(lookSearch(query))

  function card(original: Look) {
    const previewOnly = isEarlierLook(original)
    const look = previewOnly ? { ...original, pieces: original.pieces.map(displayPiece) } : original
    const title = lookTitle(look)
    const score = match(look.pieces, look.preferences, wardrobe.profile)
    const pending = laundryInLook(wardrobe, look)
    const missing = look.pieces.filter((piece) => !wardrobe.closet.some((p) => p.id === piece.id))
    return (
      <article key={look.id} className="look">
        <div className="look-head">
          <div>
            <span className="eyebrow">
              {previewOnly
                ? t('saved.previous')
                : score
                  ? t('match.score', { score: score.total })
                  : t('category.dress')}{' '}
              · {pieceCount(look.pieces.length)}
              {planLabel(look.preferences) && ` · ${planLabel(look.preferences)}`}
            </span>
            <div className="look-title">
              <h2>{title}</h2>
              {!previewOnly && (
                <button
                  type="button"
                  className="icon-button"
                  aria-label={t('saved.renameTitle', { name: title })}
                  title={t('saved.rename')}
                  onClick={() => rename(look)}
                >
                  <Pencil size={15} />
                </button>
              )}
            </div>
          </div>
          <div className="look-actions">
            {!previewOnly && (
              <button
                type="button"
                className="icon-button"
                aria-label={t('saved.schedule', { name: title })}
                title={t('saved.addDate')}
                onClick={() => schedule(look)}
              >
                <CalendarPlus size={20} />
              </button>
            )}
            <button
              type="button"
              className="icon-button"
              aria-label={t('saved.removeTitle', { name: title })}
              title={t('saved.remove')}
              onClick={() => forget(original)}
            >
              <BookmarkMinus size={21} />
            </button>
          </div>
        </div>
        <div className="saved-art">
          <Pieces look={look} />
          {!previewOnly && (
            <button
              type="button"
              className="saved-preview"
              aria-label={t('saved.preview', { name: title })}
              onClick={() => board(look)}
            >
              <span>
                <Expand size={16} />
              </span>
            </button>
          )}
        </div>
        <OutfitPalette pieces={look.pieces} />
        <div className="look-footer">
          <p>
            {pending.length && !previewOnly
              ? t('laundry.inLook', { pieces: pending.map((p) => p.name).join(' · ') })
              : missing.length && !previewOnly
                ? t('saved.restore', { count: missing.length })
                : look.pieces.map((p) => p.name).join(' · ')}
          </p>
          {!previewOnly && (
            <button type="button" className="wear-link eyebrow" onClick={() => wear(look)}>
              {pending.length
                ? t('laundry.check')
                : missing.length
                  ? t('saved.restoreWear')
                  : t('saved.wear')}
              <ArrowRight size={16} />
            </button>
          )}
        </div>
      </article>
    )
  }
  return (
    <div className="archive">
      <div className="archive-heading">
        <h1>{t('saved.title')}</h1>
        <span className="eyebrow">{t('count.saved', { count: personal.length })}</span>
      </div>
      {(personal.length > 1 || query) && (
        <SearchField label={t('saved.search')} query={query} change={setQuery} />
      )}
      {!!earlier.length && (
        <details className="earlier">
          <summary>{t('saved.earlier', { count: earlier.length })}</summary>
          <p className="hint">{t('saved.earlierInfo')}</p>
          <div className="saved-grid">{earlier.map(card)}</div>
        </details>
      )}
      {results.length ? (
        <div className="saved-grid">{results.map(card)}</div>
      ) : (
        <div className="empty">
          <Bookmark size={28} />
          <h2>{query ? t('saved.none') : t('saved.empty')}</h2>
          {query ? (
            <button className="button outline" type="button" onClick={() => setQuery('')}>
              {t('saved.clear')}
            </button>
          ) : (
            <>
              <p>{t('saved.hint')}</p>
              <button type="button" className="button solid" onClick={explore}>
                {t('calendar.go')}
                <ArrowRight size={17} />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}

export function RenameLook({
  look,
  changed,
  error,
  rename,
  close,
}: {
  look: Look
  changed: boolean
  error: string
  rename: (name: string) => Promise<void>
  close: () => void
}) {
  const original = lookTitle(look)
  const [name, setName] = useState(original)
  const [busy, setBusy] = useState(false)
  const [discard, setDiscard] = useState(false)
  function dismiss() {
    if (busy) return
    if (name !== original) setDiscard(true)
    else close()
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!name.trim() || busy || changed) return
    setBusy(true)
    await rename(name.trim())
    setBusy(false)
  }
  if (discard) return <DiscardChanges resume={() => setDiscard(false)} discard={close} />
  return (
    <Dialog title={t('saved.rename')} close={dismiss}>
      <form className="rename" onSubmit={submit}>
        <Pieces look={look} />
        <OutfitPalette pieces={look.pieces} />
        <label className="field">
          <span className="eyebrow">{t('saved.lookName')}</span>
          <input
            value={name}
            onFocus={(event) => {
              if (!look.name && name === original) event.currentTarget.select()
            }}
            maxLength={80}
            required
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        {(error || changed) && (
          <p role="alert" className="problem">
            {changed ? t('saved.changed') : error}
          </p>
        )}
        <div className="form-end">
          <button type="button" className="button plain" disabled={busy} onClick={close}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="button solid" disabled={busy || changed || !name.trim()}>
            {t('saved.saveName')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
