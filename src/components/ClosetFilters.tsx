import { ChevronDown, SlidersHorizontal, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { colorInfo, type Family, families } from '../domain/color'
import { labelFor, term } from '../domain/labels'
import {
  type ClosetFilter,
  type ClosetOrder,
  closetPalette,
  closetResults,
  defaultFilter,
  sortNames,
} from '../domain/search'
import { occasions, type Piece, seasons } from '../domain/types'
import { t } from '../i18n'
import { Dialog } from './Dialog'
import { TagOptions } from './Tags'

interface Props {
  order: ClosetOrder
  filter: ClosetFilter
  pieces: Piece[]
  change: (filter: ClosetFilter) => void
}

function shadeLabel(hex: string) {
  return t('filters.near', { color: term(colorInfo(hex).name), hex: hex.toUpperCase() })
}

function Options({ filter, pieces, change, close, order }: Props & { close: () => void }) {
  const [draft, set] = useState(filter)
  const count = closetResults(pieces, draft).length
  const colors = closetPalette(pieces)
  return (
    <Dialog title={t('filters.title')} close={close} className="filters-sheet">
      <div className="filter-body">
        <label className="field">
          <span className="eyebrow">{t('filters.sort')}</span>
          <span className="select-wrap">
            <select
              value={draft.sort}
              onChange={(e) => set({ ...draft, sort: e.target.value as ClosetFilter['sort'] })}
            >
              {Object.entries(sortNames)
                .filter(([value]) =>
                  value === 'personal'
                    ? !!order.profile
                    : value === 'least' || value === 'most'
                      ? !!order.wears?.size
                      : true,
                )
                .map(([value, title]) => (
                  <option key={value} value={value}>
                    {t(title)}
                  </option>
                ))}
            </select>
            <ChevronDown size={16} />
          </span>
        </label>
        <fieldset className="tag-options">
          <legend className="eyebrow">{t('filters.colors')}</legend>
          {colors.size ? (
            <div className="tag-row palette-options">
              {filter.near && (
                <button
                  type="button"
                  aria-pressed={draft.near === filter.near}
                  onClick={() =>
                    set({ ...draft, color: undefined, near: draft.near ? undefined : filter.near })
                  }
                >
                  <span style={{ backgroundColor: filter.near }} />
                  {shadeLabel(filter.near)}
                </button>
              )}
              {families
                .filter((family) => colors.has(family))
                .map((family) => (
                  <button
                    type="button"
                    key={family}
                    aria-pressed={family === draft.color}
                    onClick={() =>
                      set({
                        ...draft,
                        near: undefined,
                        color: draft.color === family ? undefined : family,
                      })
                    }
                  >
                    <span style={{ backgroundColor: colors.get(family) }} />
                    {labelFor(family)}
                  </button>
                ))}
            </div>
          ) : (
            <p className="hint">{t('filters.empty')}</p>
          )}
        </fieldset>
        <TagOptions
          title={t('tags.season')}
          values={seasons}
          active={draft.season ? [draft.season] : []}
          toggle={(season) =>
            set({ ...draft, season: draft.season === season ? undefined : season })
          }
        />
        <TagOptions
          title={t('tags.occasion')}
          values={occasions}
          active={draft.occasion ? [draft.occasion] : []}
          toggle={(occasion) =>
            set({ ...draft, occasion: draft.occasion === occasion ? undefined : occasion })
          }
        />
      </div>
      <div className="form-end filter-apply">
        <button type="button" className="button plain" onClick={() => set(defaultFilter)}>
          {t('filters.resetAll')}
        </button>
        <button
          type="button"
          className="button solid"
          onClick={() => {
            change(draft)
            close()
          }}
        >
          {t('filters.show', { count })}
        </button>
      </div>
    </Dialog>
  )
}

export function ClosetFilters(props: Props) {
  const [open, setOpen] = useState(false)
  const { color, near, season, occasion, sort } = props.filter
  const count = [color, near, season, occasion].filter(Boolean).length
  return (
    <>
      <button
        type="button"
        className="filter-open"
        aria-label={count ? t('filters.active', { count }) : t('filters.title')}
        aria-haspopup="dialog"
        data-active={!!count || sort !== 'newest'}
        onClick={() => setOpen(true)}
      >
        <SlidersHorizontal size={19} />
        <span className="eyebrow">{t('filters.title')}</span>
      </button>
      {open && <Options {...props} close={() => setOpen(false)} />}
    </>
  )
}

// Retain the other colors while one is selected so a single tap can
// change family. Counts and color order still follow the active category.
export function QuickColors({
  pieces,
  filter,
  change,
  order,
  personalize,
}: Props & { personalize: () => void }) {
  const { category, query, season, occasion, sort, color } = filter
  const colors = useMemo(
    () =>
      closetPalette(
        closetResults(pieces, { ...defaultFilter, category, query, season, occasion }, order),
      ),
    [pieces, query, category, season, occasion, order],
  )
  if (!pieces.length || (!colors.size && !order.profile)) return null
  const sorted = sort === 'personal'
  function pick(family: Family) {
    change({ ...filter, near: undefined, color: color === family ? undefined : family })
  }
  return (
    <div className="quick-colors">
      <fieldset aria-label={t('filters.quick')} className="filter-paints">
        {colors.size > 0 && <span className="eyebrow">{t('filters.color')}</span>}
        {families
          .filter((key) => colors.has(key))
          .map((key) => (
            <button
              type="button"
              key={key}
              aria-label={t('filters.family', { family: term(key) })}
              aria-pressed={color === key}
              title={labelFor(key)}
              onClick={() => pick(key)}
            >
              <i style={{ backgroundColor: colors.get(key) }} />
            </button>
          ))}
      </fieldset>
      {order.profile && (
        <button
          type="button"
          className="colors-first"
          aria-label={sorted ? t('colors.adjust') : t('sort.personal')}
          onClick={() => (sorted ? personalize() : change({ ...filter, sort: 'personal' }))}
        >
          <i style={{ backgroundColor: order.profile.swatch }} />
          {sorted ? t('common.adjust') : t('colors.title')}
        </button>
      )}
    </div>
  )
}

export function ActiveFilters({
  filter,
  change,
  order,
}: Pick<Props, 'filter' | 'change' | 'order'>) {
  const { color, near, season, occasion, sort } = filter
  if (!color && !near && !season && !occasion && sort === 'newest') return null
  const labels = [color, season, occasion]
    .filter((v): v is NonNullable<typeof v> => !!v)
    .map(labelFor)
  if (near) labels.unshift(shadeLabel(near))
  if (sort === 'personal' && order.profile) {
    labels.push(t(sortNames[sort]), t('color.contrast', { level: labelFor(order.profile.effect) }))
    if (order.profile.warmth !== 'any') labels.push(labelFor(order.profile.warmth))
    if (order.profile.intensity) labels.push(labelFor(order.profile.intensity))
  } else if (sort !== 'newest') labels.push(t(sortNames[sort]))
  return (
    <div className="active-filters">
      <span>
        {near && <span className="shade-dot" style={{ backgroundColor: near }} />}
        {labels.join(' · ')}
      </span>
      <button
        type="button"
        aria-label={t('filters.clear')}
        onClick={() => change({ ...defaultFilter, category: filter.category, query: filter.query })}
      >
        <X size={15} />
        {t('common.clear')}
      </button>
    </div>
  )
}
