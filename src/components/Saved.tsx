import { ArrowRight, Bookmark, BookmarkMinus, CalendarPlus, Expand, Pencil } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { isEarlierLook } from '../domain/collection'
import { pieceCount } from '../domain/labels'
import { match } from '../domain/matching'
import { planLabel } from '../domain/plan'
import { lookSearch } from '../domain/search'
import type { Look, Wardrobe } from '../domain/types'
import { Dialog, DiscardChanges } from './Dialog'
import { OutfitPalette } from './OutfitPalette'
import { Photo } from './Photo'
import { SearchField } from './SearchField'

export function lookTitle(look: Look) {
  return (
    look.name ||
    look.pieces.find((piece) => piece.category === 'top' || piece.category === 'dress')?.name ||
    look.pieces[0].name
  )
}

export function Pieces({ look }: { look: Look }) {
  return (
    <div className="saved-pieces">
      {look.pieces.map((piece) => (
        <div key={piece.id} className="saved-piece" title={piece.name}>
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

  function card(look: Look) {
    const title = lookTitle(look)
    const previewOnly = isEarlierLook(look)
    const score = match(look.pieces, look.preferences, wardrobe.profile)
    const missing = look.pieces.filter((piece) => !wardrobe.closet.some((p) => p.id === piece.id))
    return (
      <article key={look.id} className="look">
        <div className="look-head">
          <div>
            <span className="eyebrow">
              {previewOnly ? 'Previous collection' : score ? `${score.total}% match` : 'Dress'} ·{' '}
              {pieceCount(look.pieces.length)}
              {planLabel(look.preferences) && ` · ${planLabel(look.preferences)}`}
            </span>
            <div className="look-title">
              <h2>{title}</h2>
              {!previewOnly && (
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Rename ${title}`}
                  title="Rename look"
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
                aria-label={`Schedule ${title}`}
                title="Add to calendar"
                onClick={() => schedule(look)}
              >
                <CalendarPlus size={20} />
              </button>
            )}
            <button
              type="button"
              className="icon-button"
              aria-label={`Remove ${title} from Saved`}
              title="Remove saved look"
              onClick={() => forget(look)}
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
              aria-label={`Preview ${title}`}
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
            {missing.length && !previewOnly
              ? `Restores ${missing.length} ${missing.length === 1 ? 'piece' : 'pieces'} to your closet.`
              : look.pieces.map((p) => p.name).join(' · ')}
          </p>
          {!previewOnly && (
            <button type="button" className="wear-link eyebrow" onClick={() => wear(look)}>
              {missing.length ? 'Restore & wear' : 'Wear look'}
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
        <h1>Saved Looks</h1>
        <span className="eyebrow">
          {personal.length} {personal.length === 1 ? 'look' : 'looks'}
        </span>
      </div>
      {(personal.length > 1 || query) && (
        <SearchField label="Search saved looks" query={query} change={setQuery} />
      )}
      {!!earlier.length && (
        <details className="earlier">
          <summary>Earlier looks ({earlier.length})</summary>
          <p className="hint">
            These saved looks include former sample pieces. They stay here for reference and are
            excluded from your closet and matches.
          </p>
          <div className="saved-grid">{earlier.map(card)}</div>
        </details>
      )}
      {results.length ? (
        <div className="saved-grid">{results.map(card)}</div>
      ) : (
        <div className="empty">
          <Bookmark size={28} />
          <h2>{query ? 'No matching looks' : 'Save a look you love'}</h2>
          {query ? (
            <button className="button outline" type="button" onClick={() => setQuery('')}>
              Clear search
            </button>
          ) : (
            <>
              <p>Choose a dress or combine two pieces, then tap the bookmark in Lookbook.</p>
              <button type="button" className="button solid" onClick={explore}>
                Open lookbook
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
    <Dialog title="Rename look" close={dismiss}>
      <form className="rename" onSubmit={submit}>
        <Pieces look={look} />
        <OutfitPalette pieces={look.pieces} />
        <label className="field">
          <span className="eyebrow">Look name</span>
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
            {changed
              ? 'This look changed in another window. Close to see the latest version.'
              : error}
          </p>
        )}
        <div className="form-end">
          <button type="button" className="button plain" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button type="submit" className="button solid" disabled={busy || changed || !name.trim()}>
            Save name
          </button>
        </div>
      </form>
    </Dialog>
  )
}
