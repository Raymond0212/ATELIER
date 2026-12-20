import { CalendarDays, Trash2 } from 'lucide-react'
import { type FormEvent, useMemo, useState } from 'react'
import { dayOffset } from '../domain/dates'
import { uniqueId } from '../domain/identity'
import { categoryLabel } from '../domain/labels'
import { createTrip, packingList, tripDraft, validTripDates } from '../domain/packing'
import { everydayPieces } from '../domain/references'
import { pieceSearch } from '../domain/search'
import type { Essential, Trip, Wardrobe } from '../domain/types'
import { t } from '../i18n'
import { useUnloadWarning } from '../pwa/activation'
import { Dialog, DiscardChanges } from './Dialog'
import { Photo } from './Photo'
import { SearchField } from './SearchField'

interface Editor {
  cancel: () => void
  commit: (trip: Trip, original?: Trip) => Promise<void>
  busy: boolean
  error: string
  stale: boolean
}

function useDraft(changed: boolean, busy: boolean, cancel: () => void) {
  const [discard, setDiscard] = useState(false)
  useUnloadWarning(changed)
  return {
    close: () => {
      if (!busy) changed ? setDiscard(true) : cancel()
    },
    warning: discard ? <DiscardChanges resume={() => setDiscard(false)} discard={cancel} /> : null,
  }
}

function Actions({ editor, valid, label }: { editor: Editor; valid: boolean; label: string }) {
  const { busy, error, stale, cancel } = editor
  return (
    <div className="packing-end">
      {stale ? (
        <p className="problem" role="alert">
          {t('trip.stale')}
        </p>
      ) : (
        error && (
          <p className="problem" role="alert">
            {error}
          </p>
        )
      )}
      <div className="form-end">
        <button type="button" className="button plain" disabled={busy} onClick={cancel}>
          {t(stale ? 'trip.latest' : 'common.cancel')}
        </button>
        <button type="submit" className="button solid" disabled={busy || !valid || stale}>
          {label}
        </button>
      </div>
    </div>
  )
}

interface TripFormProps {
  editor: Editor
  wardrobe: Wardrobe
  source?: Trip
  copy: boolean
  date: string
}
export function TripForm({ editor, wardrobe, source, copy, date }: TripFormProps) {
  const editing = source && !copy
  const [initial] = useState(() => {
    if (source)
      return copy
        ? tripDraft(wardrobe, source, date > source.end ? date : dayOffset(source.end, 1))
        : source
    return createTrip({ name: '', start: date, end: dayOffset(date, 2) })
  })
  const [name, rename] = useState(initial.name)
  const [start, setStart] = useState(initial.start)
  const [end, setEnd] = useState(initial.end)
  const changed = name !== initial.name || start !== initial.start || end !== initial.end
  const { close, warning } = useDraft(changed, editor.busy, editor.cancel)
  const dates = validTripDates(start, end)
  const preview = useMemo(
    () => (dates ? packingList(wardrobe, { ...initial, start, end }) : null),
    [dates, wardrobe, initial, start, end],
  )
  const lost = initial.packed.length - (preview?.garments.filter((row) => row.packed).length ?? 0)
  const valid = dates && !!name.trim() && (!editing || changed)
  function submit(event: FormEvent) {
    event.preventDefault()
    if (valid && !editor.busy && !editor.stale)
      void editor.commit(
        { ...initial, name: name.trim(), start, end },
        editing ? source : undefined,
      )
  }
  if (warning) return warning
  return (
    <Dialog
      title={t(editing ? 'trip.edit' : copy ? 'trip.again' : 'trip.new')}
      close={close}
      className="packing-sheet"
    >
      <form onSubmit={submit}>
        <div className="packing-form">
          <p className="hint">{t(copy ? 'trip.reuseHint' : 'trip.explain')}</p>
          <label className="field">
            <span className="eyebrow">{t('trip.name')}</span>
            <input
              value={name}
              required
              maxLength={80}
              onChange={(e) => rename(e.currentTarget.value)}
              placeholder={t('trip.example')}
              autoComplete="off"
            />
          </label>
          <div className="packing-dates">
            <label className="field">
              <span className="eyebrow">{t('trip.start')}</span>
              <input
                type="date"
                value={start}
                required
                min="0001-01-01"
                max="9999-12-31"
                onChange={(e) => setStart(e.currentTarget.value)}
              />
            </label>
            <label className="field">
              <span className="eyebrow">{t('trip.end')}</span>
              <input
                type="date"
                value={end}
                required
                min={start || '0001-01-01'}
                max="9999-12-31"
                aria-invalid={!!start && !!end && !dates}
                onChange={(e) => setEnd(e.currentTarget.value)}
              />
            </label>
          </div>
          {preview ? (
            <div className="packing-preview" role="status">
              <CalendarDays size={21} />
              <div>
                <p>{t('trip.days', { used: preview.days.length, total: preview.duration })}</p>
                <p className="hint">{t('trip.distinct', { count: preview.garments.length })}</p>
                {lost > 0 && <p className="hint">{t('trip.uncheck', { count: lost })}</p>}
              </div>
            </div>
          ) : (
            <p className="problem" role="alert">
              {t('trip.invalid')}
            </p>
          )}
        </div>
        <Actions
          editor={editor}
          valid={valid}
          label={t(editing ? 'common.saveChanges' : 'trip.create')}
        />
      </form>
    </Dialog>
  )
}

export function EssentialForm({
  editor,
  source,
  item,
}: {
  editor: Editor
  source: Trip
  item?: Essential
}) {
  const [name, setName] = useState(item?.name ?? '')
  const [quantity, setQuantity] = useState(String(item?.quantity ?? 1))
  const [remove, setRemove] = useState(false)
  const changed = name !== (item?.name ?? '') || quantity !== String(item?.quantity ?? 1)
  const { close, warning } = useDraft(changed, editor.busy, editor.cancel)
  const validQuantity = /^[0-9]{1,2}$/.test(quantity) && Number(quantity) > 0
  const valid = !!name.trim() && validQuantity && changed
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!valid || editor.busy || editor.stale) return
    const next = {
      id: item?.id ?? uniqueId(),
      name: name.trim(),
      quantity: Number(quantity),
      packed: !!item?.packed && Number(quantity) <= item.quantity && item.name === name.trim(),
    }
    const essentials = item
      ? source.essentials.map((p) => (p === item ? next : p))
      : [...source.essentials, next]
    void editor.commit({ ...source, essentials }, source)
  }
  if (warning) return warning
  return (
    <Dialog
      title={t(item ? 'trip.editExtra' : 'trip.addExtra')}
      close={close}
      className="packing-sheet"
    >
      <form onSubmit={submit}>
        <div className="packing-form">
          <label className="field">
            <span className="eyebrow">{t('trip.extraName')}</span>
            <input
              value={name}
              onChange={(e) => setName(e.currentTarget.value)}
              placeholder={t('trip.extraExample')}
              required
              maxLength={80}
              autoComplete="off"
            />
          </label>
          <label className="field">
            <span className="eyebrow">{t('trip.quantity')}</span>
            <input
              type="text"
              inputMode="numeric"
              required
              aria-invalid={!validQuantity}
              value={quantity}
              onChange={(e) => setQuantity(e.currentTarget.value)}
            />
          </label>
          {!validQuantity && (
            <p role="alert" className="problem">
              {t('trip.quantityError')}
            </p>
          )}
          {item?.packed && (Number(quantity) > item.quantity || name.trim() !== item.name) && (
            <p className="hint">{t('trip.reset')}</p>
          )}
          {item && (
            <button
              type="button"
              disabled={editor.stale || editor.busy}
              className="day-link remove-extra"
              onClick={() => {
                if (!remove) return setRemove(true)
                void editor.commit(
                  { ...source, essentials: source.essentials.filter((p) => p !== item) },
                  source,
                )
              }}
            >
              <Trash2 size={16} />
              {t(remove ? 'trip.confirmItem' : 'trip.removeItem')}
            </button>
          )}
        </div>
        <Actions
          editor={editor}
          valid={valid}
          label={t(item ? 'common.saveChanges' : 'trip.addItem')}
        />
      </form>
    </Dialog>
  )
}

export function PackingPicker({
  editor,
  source,
  wardrobe,
}: {
  editor: Editor
  source: Trip
  wardrobe: Wardrobe
}) {
  const [query, search] = useState('')
  const [limit, setLimit] = useState(32)
  const [checked, setChecked] = useState(() => new Set(source.manual))
  const changed =
    source.manual.length !== checked.size || source.manual.some((id) => !checked.has(id))
  const { close, warning } = useDraft(changed, editor.busy, editor.cancel)
  const { pieces, dates, pending, archive } = useMemo(() => {
    const archive = (wardrobe.archived ?? []).filter((item) => source.manual.includes(item.id))
    const pieces = [...everydayPieces(wardrobe), ...archive]
    const dates = new Set(
      packingList(wardrobe, source)
        .garments.filter((item) => item.dates.length)
        .map((item) => item.piece.id),
    )
    return {
      pieces,
      dates,
      pending: new Set(wardrobe.laundry?.map((item) => item.id)),
      archive: new Set(archive.map((item) => item.id)),
    }
  }, [wardrobe, source])
  const results = useMemo(() => pieces.filter(pieceSearch(query)), [pieces, query])
  const hidden = checked.size - results.filter((p) => checked.has(p.id)).length
  function submit(e: FormEvent) {
    e.preventDefault()
    if (changed && !editor.busy && !editor.stale)
      void editor.commit({ ...source, manual: [...checked] }, source)
  }
  if (warning) return warning
  return (
    <Dialog title={t('trip.addPieces')} close={close} className="packing-sheet">
      <form onSubmit={submit}>
        <div className="packing-picker">
          <p className="hint">{t('trip.manualHint')}</p>
          <SearchField
            label={t('closet.search')}
            query={query}
            change={(next) => {
              search(next)
              setLimit(32)
            }}
          />
          <p className="packing-selection" role="status">
            {t('closet.selected', { count: checked.size })}
            {hidden > 0 && <> · {t('closet.hidden', { count: hidden })}</>}
          </p>
          {!results.length && <p className="hint">{t('closet.noResults')}</p>}
          {results.slice(0, limit).map((piece) => (
            <label key={piece.id} className="laundry-item">
              <span className="insight-thumb" aria-hidden="true">
                <Photo lazy piece={piece} />
              </span>
              <span>
                <span className="eyebrow">{categoryLabel(piece.category)}</span>
                <span className="insight-name">{piece.name}</span>
                {dates.has(piece.id) && <span className="hint">{t('trip.onCalendar')}</span>}
                {pending.has(piece.id) && (
                  <span className="laundry-badge">{t('laundry.pending')}</span>
                )}
                {archive.has(piece.id) && (
                  <span className="laundry-badge">{t('closet.archive')}</span>
                )}
              </span>
              <input
                type="checkbox"
                disabled={editor.busy || editor.stale}
                checked={checked.has(piece.id)}
                onChange={(e) => {
                  const next = new Set(checked)
                  if (e.currentTarget.checked) next.add(piece.id)
                  else next.delete(piece.id)
                  setChecked(next)
                }}
              />
            </label>
          ))}
          {results.length > limit && (
            <button
              type="button"
              className="button outline wide"
              onClick={() => setLimit(limit + 32)}
            >
              {t('closet.more', { shown: limit, total: results.length })}
            </button>
          )}
        </div>
        <Actions editor={editor} valid={changed} label={t('common.saveChanges')} />
      </form>
    </Dialog>
  )
}
