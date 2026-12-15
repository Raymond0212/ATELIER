import { ChevronDown, SlidersHorizontal, X } from 'lucide-react'
import { useState } from 'react'
import { colorInfo, type Family, families } from '../domain/color'
import { titleCase } from '../domain/labels'
import { type ClosetFilter, closetResults, defaultFilter, sortNames } from '../domain/search'
import { occasions, type Piece, seasons } from '../domain/types'
import { Dialog } from './Dialog'
import { TagOptions } from './Tags'

interface Props {
  filter: ClosetFilter
  pieces: Piece[]
  change: (filter: ClosetFilter) => void
}

function shadeLabel(hex: string) {
  return `Near ${colorInfo(hex).name} ${hex.toUpperCase()}`
}

function Options({ filter, pieces, change, close }: Props & { close: () => void }) {
  const [draft, set] = useState(filter)
  const count = closetResults(pieces, draft).length
  // Show the user's actual swatches, including accents.
  const colors = new Map<Family, string>()
  for (const piece of pieces)
    for (const hex of piece.colors ?? []) {
      const group = colorInfo(hex).family
      if (!colors.has(group)) colors.set(group, hex)
    }
  return (
    <Dialog title="Filter & sort" close={close} className="filters-sheet">
      <div className="filter-body">
        <label className="field">
          <span className="eyebrow">Sort by</span>
          <span className="select-wrap">
            <select
              value={draft.sort}
              onChange={(e) => set({ ...draft, sort: e.target.value as ClosetFilter['sort'] })}
            >
              {Object.entries(sortNames).map(([value, title]) => (
                <option key={value} value={value}>
                  {title}
                </option>
              ))}
            </select>
            <ChevronDown size={16} />
          </span>
        </label>
        <fieldset className="tag-options">
          <legend className="eyebrow">Color · main or accent</legend>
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
                    {titleCase(family)}
                  </button>
                ))}
            </div>
          ) : (
            <p className="hint">Add a color to a piece to filter by swatch.</p>
          )}
        </fieldset>
        <TagOptions
          title="Season"
          values={seasons}
          active={draft.season ? [draft.season] : []}
          toggle={(season) =>
            set({ ...draft, season: draft.season === season ? undefined : season })
          }
        />
        <TagOptions
          title="Occasion"
          values={occasions}
          active={draft.occasion ? [draft.occasion] : []}
          toggle={(occasion) =>
            set({ ...draft, occasion: draft.occasion === occasion ? undefined : occasion })
          }
        />
      </div>
      <div className="form-end filter-apply">
        <button type="button" className="button plain" onClick={() => set(defaultFilter)}>
          Reset all
        </button>
        <button
          type="button"
          className="button solid"
          onClick={() => {
            change(draft)
            close()
          }}
        >
          Show {count} {count === 1 ? 'piece' : 'pieces'}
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
        aria-label={`Filter & sort${count ? `, ${count} active` : ''}`}
        aria-haspopup="dialog"
        data-active={!!count || sort !== 'newest'}
        onClick={() => setOpen(true)}
      >
        <SlidersHorizontal size={19} />
        <span className="eyebrow">Filter &amp; sort</span>
      </button>
      {open && <Options {...props} close={() => setOpen(false)} />}
    </>
  )
}

export function ActiveFilters({ filter, change }: Omit<Props, 'pieces'>) {
  const { color, near, season, occasion, sort } = filter
  if (!color && !near && !season && !occasion && sort === 'newest') return null
  const labels = [color, season, occasion]
    .filter((v): v is NonNullable<typeof v> => !!v)
    .map(titleCase)
  if (near) labels.unshift(shadeLabel(near))
  if (sort !== 'newest') labels.push(sortNames[sort])
  return (
    <div className="active-filters">
      <span>
        {near && <span className="shade-dot" style={{ backgroundColor: near }} />}
        {labels.join(' · ')}
      </span>
      <button
        type="button"
        aria-label="Clear filters"
        onClick={() => change({ ...defaultFilter, category: filter.category, query: filter.query })}
      >
        <X size={15} />
        Clear
      </button>
    </div>
  )
}
