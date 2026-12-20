import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ChevronRight,
  CircleCheck,
  Copy,
  Download,
  ListFilter,
  Pencil,
  Plus,
  Trash2,
  WashingMachine,
} from 'lucide-react'
import { type RefObject, useMemo, useState } from 'react'
import { calendarDay, dateLabel, dateRange } from '../domain/dates'
import { categoryLabel, term } from '../domain/labels'
import { packingList } from '../domain/packing'
import type { Essential, Piece, Trip, Wardrobe } from '../domain/types'
import { t } from '../i18n'
import { Photo } from './Photo'
import { lookTitle } from './Saved'

type List = ReturnType<typeof packingList>
export function tripDates(trip: Trip) {
  return dateRange(trip.start, trip.end)
}

function essentialName(item: Essential) {
  return item.quantity === 1 ? item.name : `${item.name} × ${item.quantity}`
}

// Plain text deliberately contains no photos, identifiers or prices.
function download(trip: Trip, list: List) {
  const line = (packed: boolean, name: string) =>
    `[${packed ? 'x' : ' '}] ${name.replace(/[\r\n]+/g, ' ')}`
  const text = [
    trip.name,
    tripDates(trip),
    t('trip.progress', { packed: list.packed, total: list.total }),
    '',
    t('trip.garments'),
    ...list.garments.map(({ piece, packed, laundry, unavailable }) => {
      const note = laundry ? t('laundry.pending') : unavailable ? t('trip.unavailable') : ''
      return line(packed, note ? `${piece.name} · ${note}` : piece.name)
    }),
    '',
    t('trip.extras'),
    ...trip.essentials.map((item) => line(item.packed, essentialName(item))),
    '',
  ].join('\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  link.download = `atelier-packing-${trip.start}.txt`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

interface Props {
  detail: RefObject<HTMLDivElement | null>
  trip: Trip
  wardrobe: Wardrobe
  busy: boolean
  index: () => void
  toggle: (next: Trip) => void
  edit: (copy: boolean) => void
  pieces: () => void
  extra: (item?: Essential) => void
  remove: () => void
  visit: (date: string, tripId: string) => void
  clean: (items: Piece[], tripId: string) => void
}

export function PackingChecklist({
  detail,
  trip,
  wardrobe,
  busy,
  index,
  toggle,
  edit,
  pieces,
  extra,
  remove,
  visit,
  clean,
}: Props) {
  const [remaining, filter] = useState(false)
  const list = useMemo(() => packingList(wardrobe, trip), [wardrobe, trip])
  const { days, gap, duration, garments, packed, total } = list
  const washing = garments.filter((row) => row.laundry).map((row) => row.piece)
  const progress = t('trip.progress', { packed, total })
  const complete = packed === total && total > 0
  const summary = t('trip.days', { used: days.length, total: duration })
  const highlights = remaining ? garments.filter((row) => !row.packed) : garments
  const extras = remaining ? trip.essentials.filter((item) => !item.packed) : trip.essentials
  function advance(input: HTMLInputElement, event: Event) {
    // Under the filter this checkbox is about to disappear. Preserve the
    // keyboard position without scrolling the sheet after a touch gesture.
    if (!remaining || (event instanceof MouseEvent && event.detail > 0) || !detail.current) return
    const boxes = Array.from(
      detail.current.querySelectorAll<HTMLInputElement>('input[type="checkbox"]:enabled'),
    )
    const index = boxes.indexOf(input)
    const target =
      boxes[index + 1] ??
      boxes[index - 1] ??
      detail.current.querySelector<HTMLButtonElement>('[aria-pressed]')
    target?.focus()
  }
  function check(id: string, checked: boolean) {
    toggle({
      ...trip,
      packed: checked ? [...trip.packed, id] : trip.packed.filter((p) => p !== id),
    })
  }
  function checkExtra(item: Essential) {
    toggle({
      ...trip,
      essentials: trip.essentials.map((p) => (p === item ? { ...p, packed: !p.packed } : p)),
    })
  }
  return (
    <div className="packing-detail" ref={detail}>
      <div className="between">
        <button type="button" className="day-link" onClick={index}>
          <ArrowLeft size={16} />
          {t('trip.all')}
        </button>
        <button type="button" className="day-link" disabled={busy} onClick={() => edit(false)}>
          <Pencil size={15} />
          {t('trip.edit')}
        </button>
      </div>
      <h3>{trip.name}</h3>
      <p className="packing-when">{tripDates(trip)}</p>
      <div className="packing-progress">
        <div className="between">
          <strong role="status">
            {complete && <CircleCheck size={17} />}
            {progress}
          </strong>
          {total > 0 && (
            <button
              type="button"
              className="day-link"
              aria-pressed={remaining}
              onClick={() => filter(!remaining)}
            >
              <ListFilter size={16} />
              {t('trip.left')}
            </button>
          )}
        </div>
        <progress aria-label={progress} value={packed} max={total || 1} />
        <div className="between packing-calendar">
          {days.length ? (
            <details>
              <summary>{summary}</summary>
              {days.map((day) => (
                <button
                  type="button"
                  className="packing-link"
                  key={day.date}
                  disabled={busy}
                  onClick={() => visit(day.date, trip.id)}
                >
                  <span>
                    <span className="hint">
                      {dateLabel(day.date)} · {term(day.status)}
                    </span>
                    {lookTitle(day.look)}
                  </span>
                  <ChevronRight size={16} />
                </button>
              ))}
            </details>
          ) : (
            <span>
              <CalendarDays size={16} />
              {summary}
            </span>
          )}
          {gap && (
            <button
              type="button"
              className="day-link"
              disabled={busy}
              onClick={() => visit(gap, trip.id)}
            >
              {t(gap < calendarDay() ? 'trip.log' : 'trip.plan', { date: dateLabel(gap) })}
              <ArrowRight size={15} />
            </button>
          )}
        </div>
      </div>
      {washing.length > 0 && (
        <button
          type="button"
          className="packing-wash"
          disabled={busy}
          onClick={() => clean(washing, trip.id)}
        >
          <WashingMachine size={18} />
          {t('laundry.check')}
          <ArrowRight size={16} />
        </button>
      )}
      {complete && <p className="hint packing-note">{t('trip.complete')}</p>}
      <div className="between packing-heading">
        <h4>{t('trip.garments')}</h4>
        <button className="day-link" type="button" disabled={busy} onClick={pieces}>
          <Plus size={16} />
          {t('trip.addPieces')}
        </button>
      </div>
      {highlights.map(({ piece, dates, manual, packed: done, laundry, unavailable }) => (
        <label key={piece.id} className="laundry-item packing-row">
          <span className="insight-thumb" aria-hidden="true">
            <Photo lazy piece={piece} />
          </span>
          <span>
            <span className="eyebrow">{categoryLabel(piece.category)}</span>
            <span className="insight-name">{piece.name}</span>
            <span className="hint">
              {[
                dates.length > 3
                  ? t('trip.uses', { count: dates.length })
                  : dates.map((day) => dateLabel(day)).join(', '),
                manual && t('trip.manual'),
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
            {laundry && <span className="laundry-badge">{t('laundry.pending')}</span>}
            {unavailable && <span className="laundry-badge">{t('trip.unavailable')}</span>}
          </span>
          <input
            type="checkbox"
            checked={done}
            disabled={laundry}
            onChange={(e) => {
              advance(e.currentTarget, e.nativeEvent)
              check(piece.id, e.currentTarget.checked)
            }}
          />
        </label>
      ))}
      {!highlights.length && (
        <p className="hint packing-note">
          {t(garments.length ? 'trip.allClothes' : 'trip.noPieces')}
        </p>
      )}
      <div className="between packing-heading">
        <h4>{t('trip.extras')}</h4>
        <button
          className="day-link"
          data-add-essential
          type="button"
          disabled={busy}
          onClick={() => extra()}
        >
          <Plus size={16} />
          {t('trip.addExtra')}
        </button>
      </div>
      {extras.map((item) => (
        <div className="packing-extra" key={item.id}>
          <label>
            <input
              type="checkbox"
              data-essential={item.id}
              checked={item.packed}
              onChange={(e) => {
                advance(e.currentTarget, e.nativeEvent)
                checkExtra(item)
              }}
            />
            <span>{essentialName(item)}</span>
          </label>
          <button
            className="icon-button"
            type="button"
            disabled={busy}
            aria-label={t('trip.change', { name: item.name })}
            onClick={() => extra(item)}
          >
            <Pencil size={16} />
          </button>
        </div>
      ))}
      {!extras.length && (
        <p className="hint packing-note">
          {t(trip.essentials.length ? 'trip.allExtras' : 'trip.noExtras')}
        </p>
      )}
      <div className="packing-actions">
        <button
          type="button"
          className="button outline wide"
          disabled={busy || !total}
          onClick={() => download(trip, list)}
        >
          <Download size={16} />
          {t('trip.download')}
        </button>
        <div className="between">
          <button type="button" className="day-link" disabled={busy} onClick={() => edit(true)}>
            <Copy size={16} />
            {t('trip.again')}
          </button>
          <button type="button" className="day-link" disabled={busy} onClick={remove}>
            <Trash2 size={15} />
            {t('trip.delete')}
          </button>
        </div>
      </div>
    </div>
  )
}
