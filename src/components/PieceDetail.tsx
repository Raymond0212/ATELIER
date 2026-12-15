import { Archive, ArrowRight, ArrowUpRight, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { canSuggest, rankSwaps } from '../domain/advice'
import { labels, plurals, titleCase } from '../domain/labels'
import { match } from '../domain/matching'
import { compatible, conflicts } from '../domain/outfit'
import { sampleId } from '../domain/pairings'
import { pieceSearch } from '../domain/search'
import type { Piece, Wardrobe } from '../domain/types'
import { currentPieces } from '../domain/wardrobe'
import { samples } from '../domain/wheel'
import { Dialog } from './Dialog'
import { Photo } from './Photo'
import { FindShade } from './PieceSwatches'
import { SearchField } from './SearchField'

interface DetailProps {
  piece: Piece
  wardrobe: Wardrobe
  place: 'closet' | 'lookbook'
  close: () => void
  edit: () => void
  explore: (anchor: string) => void
  findShade: (hex: string) => void
  plan: () => void
  choose: (piece: Piece | null) => Promise<void>
  remove: () => void
  archive: () => void
  error: string
}

function attributes(piece: Piece) {
  return `${titleCase(piece.style)} · ${titleCase(piece.tone)} tone · ${titleCase(piece.weather)} weather`
}

function DetailColors({
  piece,
  wardrobe,
  explore,
  findShade,
}: Pick<DetailProps, 'piece' | 'wardrobe' | 'explore' | 'findShade'>) {
  const [index, setIndex] = useState(0)
  const entries = samples([piece])
  const selected = entries[index] ?? entries[0]
  if (!selected) return null
  const canStyle = canSuggest(
    wardrobe,
    currentPieces(wardrobe).find((p) => p.category === piece.category),
    piece,
  )
  return (
    <>
      <div className="detail-colors">
        {entries.map((entry, i) => {
          const { shade, accent } = entry
          const label = (
            <>
              <span
                aria-hidden="true"
                className="color-chip"
                style={{ backgroundColor: shade.hex }}
              />
              <span>
                <span className="color-caption">
                  {accent ? 'Accent' : 'Main'} · {titleCase(shade.name)}
                </span>
                <span className="color-code">{shade.hex.toUpperCase()}</span>
              </span>
            </>
          )
          return entries.length === 1 ? (
            <span key="main">{label}</span>
          ) : (
            <button
              type="button"
              key={sampleId(entry)}
              aria-pressed={entry === selected}
              onClick={() => setIndex(i)}
            >
              {label}
            </button>
          )
        })}
      </div>
      <div className="shade-actions">
        {canStyle && (
          <button className="note-link" type="button" onClick={() => explore(sampleId(selected))}>
            Style this color <ArrowUpRight size={16} />
          </button>
        )}
        <FindShade sample={selected} closet={wardrobe.closet} find={findShade} />
      </div>
    </>
  )
}

export function PieceDetail({
  piece,
  wardrobe,
  place,
  close,
  edit,
  choose,
  explore,
  findShade,
  plan,
  remove,
  archive,
  error,
}: DetailProps) {
  const [comparing, setComparing] = useState(false)
  const [busy, setBusy] = useState(false)
  const { category } = piece
  const current = wardrobe.outfit[category] === piece.id
  const locked = wardrobe.locks.includes(category)
  const blocking = wardrobe.locks.find((slot) => conflicts(category, slot))
  const switchesBase = !compatible(wardrobe.outfit, category)
  const hasOptions = wardrobe.closet.some(
    (item) => item.category === category && item.id !== piece.id,
  )
  async function wear(next: Piece | null) {
    if (busy) return
    setBusy(true)
    await choose(next)
    setBusy(false)
  }
  function dismiss() {
    if (!busy) close()
  }
  if (comparing)
    return (
      <Comparison
        piece={piece}
        wardrobe={wardrobe}
        close={dismiss}
        wear={wear}
        busy={busy}
        error={error}
      />
    )

  return (
    <Dialog title={labels[category]} close={dismiss} className="piece-sheet">
      <div className="detail-body">
        <div className="detail-photo">
          <Photo piece={piece} alt={piece.name} />
        </div>
        <h3>{piece.name}</h3>
        <p className="hint">{attributes(piece)}</p>
        <DetailColors piece={piece} wardrobe={wardrobe} explore={explore} findShade={findShade} />
        {piece.seasons?.length || piece.occasions?.length ? (
          <p className="hint">
            {[...(piece.seasons ?? []), ...(piece.occasions ?? [])].map(titleCase).join(' · ')}
          </p>
        ) : null}
        {place === 'closet' && locked && !current && (
          <p className="hint">Wearing this piece unlocks the current {category}.</p>
        )}
        {place === 'closet' && switchesBase && (
          <p className="hint">
            {blocking
              ? `Unlock your ${blocking} in Lookbook to wear this ${category}.`
              : category === 'dress'
                ? 'This dress replaces the top and bottom in your look.'
                : 'This brings back separates in place of your dress.'}
          </p>
        )}
        {error && (
          <p className="problem" role="alert">
            {error}
          </p>
        )}
        {wardrobe.closet.length > 1 && !blocking && (!locked || current) && (
          <button
            type="button"
            className="button outline wide build-around"
            disabled={busy}
            onClick={plan}
          >
            Build around this piece <ArrowUpRight size={16} />
          </button>
        )}
        <div className="detail-actions">
          {place === 'closet' && (
            <button
              type="button"
              className="button solid"
              disabled={busy || !!blocking}
              onClick={() => void wear(piece)}
            >
              Wear piece
            </button>
          )}
          {place === 'lookbook' && hasOptions && (
            <button
              type="button"
              className="button solid"
              disabled={busy}
              onClick={() => setComparing(true)}
            >
              Swap {category}
            </button>
          )}
          <button type="button" className="button outline" disabled={busy} onClick={edit}>
            Edit piece
          </button>
          <button
            type="button"
            className="button outline"
            aria-label="Remove piece"
            title="Remove piece"
            disabled={busy}
            onClick={remove}
          >
            <Trash2 size={17} />
          </button>
        </div>
        <button
          className="button plain archive-piece"
          type="button"
          onClick={archive}
          disabled={busy}
        >
          <Archive size={16} />
          Archive piece
        </button>
        {place === 'lookbook' && category === 'hat' && (
          <button
            type="button"
            className="button plain wide omit"
            disabled={busy}
            onClick={() => void wear(null)}
          >
            Leave out hat
          </button>
        )}
      </div>
    </Dialog>
  )
}

function Comparison({
  piece,
  wardrobe,
  close,
  wear,
  busy,
  error,
}: Pick<DetailProps, 'piece' | 'wardrobe' | 'close' | 'error'> & {
  wear: (piece: Piece) => void
  busy: boolean
}) {
  const { category } = piece
  const [query, setQuery] = useState('')
  const current = match(currentPieces(wardrobe), wardrobe.preferences, wardrobe.profile)
  const options = useMemo(() => rankSwaps(wardrobe, category), [wardrobe, category])
  const matches = pieceSearch(query)
  const results = options.filter(({ piece }) => matches(piece))
  return (
    <Dialog title={`Swap ${category}`} close={close}>
      <div className="comparison">
        <div className="comparison-head">
          <span className="eyebrow">Wearing now{current && ` · ${current.total}% match`}</span>
          <h3>{piece.name}</h3>
          {wardrobe.locks.includes(category) && (
            <p className="hint">Choosing a replacement unlocks this row.</p>
          )}
        </div>
        {options.length > 5 && (
          <SearchField
            label={`Search ${plurals[category].toLowerCase()}`}
            query={query}
            change={setQuery}
          />
        )}
        {error && (
          <p className="problem" role="alert">
            {error}
          </p>
        )}
        {results.length === 0 && (
          <p role="status" className="hint">
            No matching pieces.
          </p>
        )}
        {results.map(({ piece: option, total }) => (
          <button
            className="choice"
            key={option.id}
            type="button"
            onClick={() => wear(option)}
            disabled={busy}
          >
            <span className="choice-photo" aria-hidden="true">
              <Photo piece={option} lazy />
            </span>
            <span className="choice-details">
              <span className="item-name">
                <span className="sr-only">Wear </span>
                {option.name}
              </span>
              <span className="hint">{attributes(option)}</span>
            </span>
            {total !== null && (
              <span className="choice-score">
                {total}%<span className="sr-only"> match</span>
              </span>
            )}
            <ArrowRight size={16} />
          </button>
        ))}
      </div>
    </Dialog>
  )
}
