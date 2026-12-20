import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Circle,
} from 'lucide-react'
import { type KeyboardEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { chooseWeek, dateLabel } from '../domain/dates'
import { term } from '../domain/labels'
import { monthDays, monthOffset, monthSummary, moveDate } from '../domain/month'
import type { CalendarEntry } from '../domain/types'
import { t } from '../i18n'
import { Dialog } from './Dialog'
import { Photo } from './Photo'
import { lookTitle } from './Saved'
import { useSwipe } from './useSwipe'

interface Props {
  days: ReadonlyMap<string, CalendarEntry>
  today: string
  selected: string
  choose: (date: string) => void
  close: () => void
}

// Use one complete Monday–Sunday week for the column labels, including
// when the displayed month is at the limit of supported civil dates.
const week = chooseWeek('2024-01-01')

function cellLabel(date: string, entry?: CalendarEntry) {
  const full = dateLabel(date, 'full')
  if (!entry) return full
  return t('month.outfit', { date: full, status: term(entry.status), name: lookTitle(entry.look) })
}

export function MonthView({ days, today, selected, choose, close }: Props) {
  const [cursor, move] = useState(selected)
  const month = cursor.slice(0, 7)
  const { dates, offset } = useMemo(() => monthDays(`${month}-01`), [month])
  const { worn, planned, pieces } = monthSummary(dates, days, today)
  const grid = useRef<HTMLFieldSetElement>(null)
  const keyboard = useRef(false)
  const swipe = useSwipe((direction) => move(monthOffset(cursor, direction)))

  useLayoutEffect(() => {
    if (!keyboard.current) return
    keyboard.current = false
    grid.current?.querySelector<HTMLButtonElement>(`[data-date="${cursor}"]`)?.focus()
  }, [cursor])

  function navigate(e: KeyboardEvent<HTMLButtonElement>, date: string) {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const next = moveDate(date, e.key, e.shiftKey)
    if (!next) return
    e.preventDefault()
    if (next === cursor) return
    keyboard.current = true
    move(next)
  }

  function arrow(step: -1 | 1 | -12 | 12) {
    const Icon =
      step === -12
        ? ChevronsLeft
        : step === -1
          ? ChevronLeft
          : step === 1
            ? ChevronRight
            : ChevronsRight
    const label =
      step === -12
        ? 'month.previousYear'
        : step === -1
          ? 'month.previous'
          : step === 1
            ? 'month.next'
            : 'month.nextYear'
    const next = monthOffset(cursor, step)
    return (
      <button
        className="icon-button"
        type="button"
        aria-label={t(label)}
        title={t(label)}
        disabled={cursor === next}
        onClick={() => move(next)}
      >
        <Icon size={18} />
      </button>
    )
  }

  return (
    <Dialog title={t('month.view')} className="month-sheet" close={close}>
      <div className="month-body">
        <div className="month-nav">
          {arrow(-12)}
          {arrow(-1)}
          <h3 aria-live="polite">{dateLabel(cursor, 'month')}</h3>
          {arrow(1)}
          {arrow(12)}
        </div>
        <div className="month-totals" role="status">
          <span>
            <Check size={14} />
            {t('month.worn', { count: worn })}
          </span>
          <span>
            <Circle size={11} />
            {t('month.planned', { count: planned })}
          </span>
          {pieces > 0 && <span>{t('month.pieces', { count: pieces })}</span>}
        </div>
        <div className="month-week" aria-hidden="true">
          {week.map((key) => (
            <span key={key}>{dateLabel(key, 'day')}</span>
          ))}
        </div>
        <fieldset className="month-days" ref={grid} {...swipe}>
          <legend className="sr-only">{t('calendar.chooseDay')}</legend>
          {dates.map((date, index) => {
            const entry = days.get(date)
            const photo =
              entry?.look.pieces.find((p) => p.category === 'dress' || p.category === 'top') ??
              entry?.look.pieces[0]
            const worn = entry?.status === 'worn'
            const label = cellLabel(date, entry)
            return (
              <button
                key={date}
                type="button"
                data-date={date}
                data-status={entry?.status}
                aria-label={label}
                title={label}
                aria-pressed={date === selected}
                aria-current={today === date ? 'date' : undefined}
                tabIndex={cursor === date ? 0 : -1}
                onFocus={() => move(date)}
                style={!index ? { gridColumnStart: offset + 1 } : undefined}
                onClick={() => choose(date)}
                onKeyDown={(e) => navigate(e, date)}
              >
                <span className="month-number">{Number(date.slice(-2))}</span>
                {photo && (
                  <span className="month-thumb" aria-hidden="true">
                    <Photo piece={photo} lazy />
                  </span>
                )}
                {entry && (
                  <span className="month-status" aria-hidden="true">
                    {worn ? <Check size={12} /> : <Circle size={9} />}
                  </span>
                )}
              </button>
            )
          })}
        </fieldset>
        <div className="month-footer">
          <p className="hint">{t('month.hint')}</p>
          <button type="button" className="day-link" onClick={() => choose(today)}>
            {t('month.today')}
            <ArrowUpRight size={15} />
          </button>
        </div>
      </div>
    </Dialog>
  )
}
