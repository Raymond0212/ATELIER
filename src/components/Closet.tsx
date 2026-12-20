import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ChartNoAxesColumn,
  Check,
  CheckSquare2,
  Download,
  Images,
  Plus,
  Shirt,
  Tags,
  WashingMachine,
  X,
} from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { dateLabel } from '../domain/calendar'
import { categoryLabel, categoryPlural, labelFor, pieceCount } from '../domain/labels'
import type { Organize } from '../domain/organize'
import { contrastWithSkin, nearFace } from '../domain/personal'
import { type ClosetFilter, type ClosetOrder, closetResults, defaultFilter } from '../domain/search'
import { type Category, categories, type Piece } from '../domain/types'
import { t } from '../i18n'
import { ActiveFilters, ClosetFilters, QuickColors } from './ClosetFilters'
import { Photo } from './Photo'
import { PieceSwatches } from './PieceSwatches'
import { SearchField } from './SearchField'

const batchSize = 100

function CardNote({
  piece,
  order,
  sort,
}: {
  piece: Piece
  order: ClosetOrder
  sort: ClosetFilter['sort']
}) {
  const { profile, wears } = order
  if (sort === 'personal' && profile && nearFace(piece) && piece.colors?.length) {
    return (
      <span className="card-note">
        {t('color.contrast', { level: labelFor(contrastWithSkin(piece.colors[0], profile)) })}
      </span>
    )
  }
  if (sort !== 'least' && sort !== 'most') return null
  const wear = wears?.get(piece.id)
  return (
    <span className="card-note">
      {wear
        ? `${t('count.worn', { count: wear.count })} · ${dateLabel(wear.last)}`
        : t('closet.unworn')}
    </span>
  )
}

// Limit the number of DOM nodes up front. Search, sort, count and selection
// all operate on the full list above this view. NearViewport still releases
// individual image URLs as cards move away from the screen.
function ClosetGrid({
  order,
  filter,
  results,
  ids,
  archived,
  toggle,
}: {
  results: Piece[]
  order: ClosetOrder
  filter: ClosetFilter
  ids: Set<string> | null
  archived: boolean
  toggle: (piece: Piece) => void
}) {
  // Keep matching cards mounted as text changes. A new search starts at
  // the first batch without opening a second URL for a retained photo.
  const [page, show] = useState<{ filter: ClosetFilter; limit: number }>()
  const limit = page?.filter === filter ? page.limit : batchSize
  const more = useRef<HTMLButtonElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const focus = useRef<number | null>(null)
  const hasMore = results.length > limit
  useEffect(() => {
    const button = more.current
    if (!button || !hasMore || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting && document.activeElement !== button)
          show({ filter, limit: limit + batchSize })
      },
      { root: button.closest('main'), rootMargin: '760px 0px' },
    )
    observer.observe(button)
    return () => observer.disconnect()
  }, [filter, limit, hasMore])
  useLayoutEffect(() => {
    if (focus.current === null || focus.current >= limit) return
    const first = grid.current?.children.item(focus.current)
    if (first instanceof HTMLElement) first.focus()
    focus.current = null
  }, [limit])
  return (
    <>
      <div ref={grid} className="closet-grid">
        {results.slice(0, limit).map((piece) => (
          <button
            type="button"
            key={piece.id}
            className="closet-item"
            aria-pressed={ids ? ids.has(piece.id) : undefined}
            onClick={() => toggle(piece)}
          >
            <span className="closet-photo" aria-hidden="true">
              <Photo lazy piece={piece} />
              {ids && (
                <span className="selection-tick">{ids.has(piece.id) && <Check size={16} />}</span>
              )}
            </span>
            {(ids || archived) && (
              <span className="sr-only">{ids ? t('closet.select') : t('common.restore')}</span>
            )}
            <span className="eyebrow">
              {categoryLabel(piece.category)} · {labelFor(piece.style)}
            </span>
            <span className="item-name">{piece.name}</span>
            <span className="card-paints">
              <PieceSwatches colors={piece.colors} />
              <CardNote piece={piece} order={order} sort={filter.sort} />
            </span>
          </button>
        ))}
      </div>
      {hasMore && (
        <button
          ref={more}
          type="button"
          className="button outline more-pieces"
          onClick={() => {
            focus.current = limit
            show({ filter, limit: limit + batchSize })
          }}
        >
          {t('closet.more', { shown: limit, total: results.length })}
        </button>
      )}
    </>
  )
}

interface Props {
  order: ClosetOrder
  insights: () => void
  personalize: () => void
  pieces: Piece[]
  archived: boolean
  archiveCount: number
  laundryCount: number
  clean: () => void
  wash: (items: Piece[]) => void
  switchList: () => void
  filter: ClosetFilter
  change: (next: ClosetFilter) => void
  view: (piece: Piece) => void
  add: (category: Category) => void
  selected: Piece[] | null
  select: (selected: Piece[] | null) => void
  editPhotos: (items: Piece[]) => void
  transfer: (items: Piece[]) => void
  organize: (operation: Organize['kind'], items: Piece[]) => void
}

export function Closet({
  pieces,
  order,
  insights,
  personalize,
  archived,
  archiveCount,
  laundryCount,
  wash,
  clean,
  switchList,
  filter,
  change,
  view,
  add,
  selected,
  select,
  organize,
  editPhotos,
  transfer,
}: Props) {
  const { category, query } = filter
  const results = useMemo(() => closetResults(pieces, filter, order), [pieces, filter, order])
  const filtering = query || filter.color || filter.near || filter.season || filter.occasion
  const ids = new Set(selected?.map((item) => item.id))
  const selectedHere = results.filter((piece) => ids.has(piece.id)).length
  const hidden = ids.size - selectedHere
  const allShown = selectedHere === results.length && !!results.length
  const noActive = !archived && !pieces.length && !!(archiveCount || laundryCount)

  function toggle(piece: Piece) {
    if (!selected) return archived ? organize('restore', [piece]) : view(piece)
    select(
      ids.has(piece.id) ? selected.filter((item) => item.id !== piece.id) : [...selected, piece],
    )
  }
  function toggleAll() {
    if (!selected) return
    if (allShown) {
      const shown = new Set(results.map((p) => p.id))
      select(selected.filter((p) => !shown.has(p.id)))
    } else select([...selected, ...results.filter((p) => !ids.has(p.id))])
  }

  return (
    <div className="archive">
      <div className="archive-heading closet-heading">
        <div className="closet-title">
          <h1>{archived ? t('closet.archive') : t('closet.title')}</h1>
          <span className="eyebrow" aria-live="polite">
            {pieceCount(results.length)}
          </span>
        </div>
        <div className="closet-actions">
          {!archived && !selected && !!(pieces.length || laundryCount) && (
            <button type="button" className="scope-link" onClick={insights} aria-haspopup="dialog">
              <ChartNoAxesColumn size={17} />
              {t('insights.openSheet')}
            </button>
          )}
          {!archived && !selected && laundryCount > 0 && (
            <button
              type="button"
              className="scope-link laundry-open"
              onClick={clean}
              aria-haspopup="dialog"
            >
              <WashingMachine size={16} />
              {t('laundry.count', { count: laundryCount })}
            </button>
          )}
          {(archived || archiveCount > 0) && (
            <button className="scope-link" type="button" onClick={switchList}>
              {archived ? (
                <>
                  <ArrowLeft size={16} />
                  {t('closet.back')}
                </>
              ) : (
                <>
                  <Archive size={16} />
                  {t('closet.archived', { count: archiveCount })}
                </>
              )}
            </button>
          )}
        </div>
        {pieces.length > 0 && !selected && (
          <button
            type="button"
            aria-label={t('closet.selectPieces')}
            className="scope-link select-pieces"
            onClick={() => select([])}
          >
            <CheckSquare2 size={16} />
            {t('closet.select')}
          </button>
        )}
      </div>
      {!noActive && (
        <>
          <div className="archive-tools" data-sticky={!selected && pieces.length > 12}>
            <div className="tabs">
              {(['all', ...categories] as const).map((key) => (
                <button
                  type="button"
                  className="text-tab eyebrow"
                  key={key}
                  aria-pressed={key === category}
                  onClick={() => change({ ...filter, category: key })}
                >
                  {key === 'all' ? t('common.all') : categoryPlural(key)}
                </button>
              ))}
            </div>
            <div className="closet-search">
              <SearchField
                label={archived ? t('closet.searchArchive') : t('closet.search')}
                query={query}
                change={(query) => change({ ...filter, query })}
              />
              <ClosetFilters order={order} pieces={pieces} filter={filter} change={change} />
            </div>
          </div>
          <QuickColors
            pieces={pieces}
            filter={filter}
            change={change}
            order={order}
            personalize={personalize}
          />
          <ActiveFilters filter={filter} change={change} order={order} />
        </>
      )}
      {selected && (
        <div className="selection-bar">
          <div className="selection-state">
            <button
              type="button"
              className="icon-button"
              aria-label={t('closet.cancel')}
              onClick={() => select(null)}
            >
              <X size={18} />
            </button>
            <span role="status">
              {t('closet.selected', { count: ids.size })}
              {hidden > 0 && <> · {t('closet.hidden', { count: hidden })}</>}
            </span>
            <button
              type="button"
              className="select-all"
              disabled={!results.length}
              onClick={toggleAll}
            >
              {results.length > batchSize
                ? t(allShown ? 'closet.deselect' : 'closet.selectAll', { count: results.length })
                : allShown
                  ? t('closet.deselectShown')
                  : t('closet.selectShown')}
            </button>
          </div>
          <div className="selection-ops">
            {!archived && (
              <button
                type="button"
                disabled={!selected.some((piece) => piece.photo)}
                className="button outline"
                aria-label={t('closet.editPhotos')}
                onClick={() => editPhotos(selected.filter((piece) => piece.photo))}
              >
                <Images size={16} /> {t('closet.photos')}
              </button>
            )}
            <button
              type="button"
              disabled={!ids.size}
              className="button outline"
              aria-label={t('closet.exportSelected')}
              onClick={() => transfer(selected)}
            >
              <Download size={16} /> {t('closet.export')}
            </button>
            {!archived && (
              <button
                type="button"
                disabled={!ids.size}
                className="button outline"
                aria-label={t('closet.tagSelected')}
                onClick={() => organize('tags', selected)}
              >
                <Tags size={16} />
                {t('closet.tags')}
              </button>
            )}
            {!archived && (
              <button
                type="button"
                className="button outline"
                disabled={!ids.size}
                aria-label={t('laundry.selected')}
                onClick={() => wash(selected)}
              >
                <WashingMachine size={16} /> {t('laundry.short')}
              </button>
            )}
            <button
              type="button"
              disabled={!ids.size}
              className="button solid"
              aria-label={archived ? t('closet.restoreSelected') : t('closet.archiveSelected')}
              onClick={() => organize(archived ? 'restore' : 'archive', selected)}
            >
              {archived ? (
                <>
                  <ArchiveRestore size={16} />
                  {t('common.restore')}
                </>
              ) : (
                <>
                  <Archive size={16} />
                  {t('closet.archive')}
                </>
              )}
            </button>
          </div>
        </div>
      )}
      {results.length ? (
        <ClosetGrid
          order={order}
          key={archived ? 'archive' : 'closet'}
          filter={filter}
          results={results}
          ids={selected ? ids : null}
          archived={archived}
          toggle={toggle}
        />
      ) : noActive ? (
        <div className="empty">
          {laundryCount ? <WashingMachine size={28} /> : <Archive size={28} />}
          <h2>{t(laundryCount ? 'laundry.empty' : 'closet.emptyArchive')}</h2>
          {laundryCount > 0 && (
            <button type="button" className="button solid" onClick={clean}>
              {t('laundry.view')}
            </button>
          )}
          {archiveCount > 0 && (
            <button
              type="button"
              className={laundryCount ? 'button outline' : 'button solid'}
              onClick={switchList}
            >
              {t('welcome.viewArchive')}
            </button>
          )}
          <button type="button" className="button plain" onClick={() => add('top')}>
            {t('closet.add')}
          </button>
        </div>
      ) : (
        <div className="empty">
          <Shirt size={28} />
          <h2>{filtering || archived ? t('closet.noResults') : t('closet.empty')}</h2>
          {filtering || archived ? (
            <button type="button" className="button outline" onClick={() => change(defaultFilter)}>
              {t('filters.reset')}
            </button>
          ) : (
            <button
              type="button"
              className="button solid"
              onClick={() => add(category === 'all' ? 'top' : category)}
            >
              <Plus size={17} />
              {category === 'all'
                ? t('closet.add')
                : t('closet.addCategory', { category: categoryLabel(category) })}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
