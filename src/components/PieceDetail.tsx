import {
  Archive,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  Crop,
  Layers,
  LockKeyhole,
  Plus,
  Trash2,
  WashingMachine,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { canSuggest, rankSwaps } from '../domain/advice'
import { dateLabel, type Wear } from '../domain/calendar'
import { categoryLabel, categoryPlural, labelFor, term, weatherLabel } from '../domain/labels'
import { match } from '../domain/matching'
import { compatible, conflicts, optionalRow } from '../domain/outfit'
import { sampleId } from '../domain/pairings'
import { nearFace } from '../domain/personal'
import { pieceSearch } from '../domain/search'
import type { Category, Piece, Wardrobe } from '../domain/types'
import { currentPieces } from '../domain/wardrobe'
import { samples } from '../domain/wheel'
import { t } from '../i18n'
import { Dialog } from './Dialog'
import { PersonalFabric } from './FabricNotes'
import { Photo } from './Photo'
import { FindShade } from './PieceSwatches'
import { PieceCost } from './Price'
import { SearchField } from './SearchField'

interface DetailProps {
  piece: Piece
  wardrobe: Wardrobe
  place: 'closet' | 'lookbook'
  close: () => void
  edit: () => void
  editPhoto: () => void
  explore: (anchor: string) => void
  findShade: (hex: string) => void
  wearHistory?: Wear
  visitDay: (date: string) => void
  plan: () => void
  personalize: (sample: string) => void
  selectedSample?: string
  choose: (category: Category, id: string | null) => Promise<void>
  addLayer: () => void
  remove: () => void
  archive: () => void
  wash: () => void
  error: string
}

function attributes(piece: Piece) {
  return t('piece.attributes', {
    style: labelFor(piece.style),
    tone: labelFor(piece.tone),
    weather: weatherLabel(piece.weather),
  })
}

function DetailColors({
  piece,
  wardrobe,
  explore,
  findShade,
  personalize,
  selectedSample,
}: Pick<
  DetailProps,
  'selectedSample' | 'piece' | 'wardrobe' | 'explore' | 'findShade' | 'personalize'
>) {
  const entries = samples([piece])
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      entries.findIndex((item) => sampleId(item) === selectedSample),
    ),
  )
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
                  {accent ? t('color.accent') : t('color.main')} · {labelFor(shade.name)}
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
            {t('piece.styleColor')} <ArrowUpRight size={16} />
          </button>
        )}
        <FindShade sample={selected} closet={wardrobe.closet} find={findShade} />
      </div>
      {nearFace(piece) && (
        <PersonalFabric
          profile={wardrobe.profile}
          name={selected.accent ? t('color.accentIn', { name: piece.name }) : piece.name}
          hex={selected.shade.hex}
          open={() => personalize(sampleId(selected))}
        />
      )}
    </>
  )
}

export function PieceDetail({
  piece,
  wardrobe,
  place,
  close,
  edit,
  editPhoto,
  choose,
  addLayer,
  explore,
  findShade,
  plan,
  personalize,
  selectedSample,
  wearHistory,
  visitDay,
  remove,
  archive,
  wash,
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
  const layerLocked = wardrobe.locks.includes('outerwear')
  const layerBase = current && (category === 'top' || category === 'dress')
  const layers = layerBase ? wardrobe.closet.filter((p) => p.category === 'outerwear') : []
  const underneath =
    category === 'outerwear' &&
    current &&
    wardrobe.closet.find((p) => p.id === (wardrobe.outfit.dress ?? wardrobe.outfit.top))
  async function select(slot: Category, id: string | null) {
    if (busy) return
    setBusy(true)
    try {
      await choose(slot, id)
    } finally {
      setBusy(false)
    }
  }
  function wear(next: Piece | null) {
    return select(category, next?.id ?? null)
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
    <Dialog title={categoryLabel(category)} close={dismiss} className="piece-sheet">
      <div className="detail-body">
        <div className="detail-photo">
          <Photo piece={piece} alt={piece.name} />
          {piece.photo && (
            <button type="button" className="edit-photo" disabled={busy} onClick={editPhoto}>
              <Crop size={15} /> {t('photo.edit')}
            </button>
          )}
        </div>
        <h3>{piece.name}</h3>
        <p className="hint">{attributes(piece)}</p>
        {underneath && (
          <p className="hint layer-note">
            <Layers size={15} />
            {t('piece.layeredOver', { name: underneath.name })}
          </p>
        )}
        {place === 'lookbook' && layerBase && (
          <div className="layer-control">
            {layers.length ? (
              <label>
                <Layers size={17} />
                <span>{t('piece.layer')}</span>
                <select
                  aria-label={t('piece.layer')}
                  value={wardrobe.outfit.outerwear ?? ''}
                  disabled={busy || layerLocked}
                  onChange={(e) => void select('outerwear', e.currentTarget.value || null)}
                >
                  <option value="">{t('piece.noLayer')}</option>
                  {layers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                {layerLocked ? <LockKeyhole size={15} /> : <ChevronDown size={15} />}
              </label>
            ) : (
              <button type="button" onClick={addLayer} disabled={busy}>
                <Plus size={16} /> {t('piece.addLayer')}
              </button>
            )}
          </div>
        )}
        {wearHistory && (
          <button type="button" className="last-worn" onClick={() => visitDay(wearHistory.last)}>
            {t('piece.worn', {
              count: wearHistory.count,
              date: dateLabel(wearHistory.last, 'dated'),
            })}{' '}
            <ArrowUpRight size={15} />
          </button>
        )}
        {piece.price && <PieceCost price={piece.price} count={wearHistory?.count ?? 0} />}
        <DetailColors
          personalize={personalize}
          selectedSample={selectedSample}
          piece={piece}
          wardrobe={wardrobe}
          explore={explore}
          findShade={findShade}
        />
        {piece.seasons?.length || piece.occasions?.length ? (
          <p className="hint">
            {[...(piece.seasons ?? []), ...(piece.occasions ?? [])].map(labelFor).join(' · ')}
          </p>
        ) : null}
        {place === 'closet' && locked && !current && (
          <p className="hint">{t('piece.unlock', { category: term(category) })}</p>
        )}
        {place === 'closet' && switchesBase && (
          <p className="hint">
            {blocking
              ? t('piece.blocked', { locked: term(blocking), category: term(category) })
              : category === 'dress'
                ? t('piece.dress')
                : t('piece.separates')}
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
            {t('piece.build')} <ArrowUpRight size={16} />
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
              {t('piece.wear')}
            </button>
          )}
          {place === 'lookbook' && hasOptions && (
            <button
              type="button"
              className="button solid"
              disabled={busy}
              onClick={() => setComparing(true)}
            >
              {t('piece.swap', { category: term(category) })}
            </button>
          )}
          <button type="button" className="button outline" disabled={busy} onClick={edit}>
            {t('piece.edit')}
          </button>
          <button
            type="button"
            className="button outline"
            aria-label={t('piece.remove')}
            title={t('piece.remove')}
            disabled={busy}
            onClick={remove}
          >
            <Trash2 size={17} />
          </button>
        </div>
        <div className="piece-care">
          <button type="button" className="button plain" disabled={busy} onClick={wash}>
            <WashingMachine size={16} />
            {t('laundry.send')}
          </button>
          <button
            className="button plain archive-piece"
            type="button"
            onClick={archive}
            disabled={busy}
          >
            <Archive size={16} />
            {t('piece.archive')}
          </button>
        </div>
        {place === 'lookbook' && optionalRow(category) && (
          <button
            type="button"
            className="button plain wide omit"
            disabled={busy || (category === 'outerwear' && locked)}
            onClick={() => void wear(null)}
          >
            {t(category === 'hat' ? 'piece.noHat' : 'piece.noLayer')}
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
    <Dialog title={t('piece.swap', { category: term(category) })} close={close}>
      <div className="comparison">
        <div className="comparison-head">
          <span className="eyebrow">
            {t('piece.current')}
            {current && t('plan.score', { score: current.total })}
          </span>
          <h3>{piece.name}</h3>
          {wardrobe.locks.includes(category) && <p className="hint">{t('piece.unlockRow')}</p>}
        </div>
        {options.length > 5 && (
          <SearchField
            label={t('piece.search', { category: categoryPlural(category).toLowerCase() })}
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
            {t('piece.none')}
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
                <span className="sr-only">{t('piece.choose')} </span>
                {option.name}
              </span>
              <span className="hint">{attributes(option)}</span>
            </span>
            {total !== null && (
              <span className="choice-score">
                {total}%<span className="sr-only"> {t('piece.match')}</span>
              </span>
            )}
            <ArrowRight size={16} />
          </button>
        ))}
      </div>
    </Dialog>
  )
}
