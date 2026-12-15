import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Expand,
  Trash2,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { chooseWeek, currentLook, dateLabel, dayOffset, validDay } from '../domain/calendar'
import { isEarlierLook } from '../domain/collection'
import { titleCase } from '../domain/labels'
import { explainPalette } from '../domain/palette'
import { planLabel } from '../domain/plan'
import { lookSearch } from '../domain/search'
import type { CalendarEntry, Look, Wardrobe } from '../domain/types'
import { Dialog } from './Dialog'
import { OutfitPalette } from './OutfitPalette'
import { Photo } from './Photo'
import { lookTitle, Pieces } from './Saved'
import { SearchField } from './SearchField'
import type { CalendarState } from './useCalendar'
import { useSwipe } from './useSwipe'

interface Props {
  wardrobe: Wardrobe
  calendar: CalendarState
  open: () => void
  wear: (look: Look) => Promise<void>
  board: (look: Look) => void
}

function DayStrip({
  days,
  calendar,
}: {
  days: Map<string, CalendarEntry>
  calendar: CalendarState
}) {
  const { date, today, select, busy } = calendar
  const shift = (step: 1 | -1) => {
    if (!busy) select(dayOffset(date, step * 7))
  }
  const gesture = useSwipe(shift, !busy)
  return (
    <section className="week" aria-label="Choose a day">
      <div className="between">
        <div className="month-title">
          <h2>{dateLabel(date, 'month')}</h2>
          <label className="icon-button date-jump" title="Choose date">
            <CalendarDays size={19} />
            <input
              type="date"
              aria-label="Choose date"
              min="0001-01-01"
              max="9999-12-31"
              value={date}
              disabled={busy}
              onChange={(e) => {
                if (validDay(e.currentTarget.value)) select(e.currentTarget.value)
              }}
            />
          </label>
        </div>
        <div className="week-actions">
          <button
            type="button"
            disabled={busy}
            className="icon-button"
            aria-label="Previous week"
            onClick={() => shift(-1)}
          >
            <ChevronLeft size={18} />
          </button>
          <button type="button" disabled={busy} className="go-today" onClick={() => select(today)}>
            Today
          </button>
          <button
            type="button"
            disabled={busy}
            className="icon-button"
            aria-label="Next week"
            onClick={() => shift(1)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
      <div className="week-strip" {...gesture}>
        {chooseWeek(date).map((day) => {
          const entry = days.get(day)
          const swatches = entry?.look.pieces.flatMap((p) => p.colors?.slice(0, 1) ?? []) ?? []
          return (
            <button
              type="button"
              key={day}
              aria-label={dateLabel(day, 'full') + (entry ? `, ${entry.status}` : '')}
              aria-pressed={date === day}
              aria-current={today === day ? 'date' : undefined}
              disabled={busy}
              onClick={() => select(day)}
            >
              <span className="weekday">{dateLabel(day, 'day')}</span>
              <span className="day-number">{Number(day.slice(-2))}</span>
              {entry && (
                <span className="day-marker" aria-hidden="true">
                  {entry.status === 'worn' ? (
                    <Check size={13} />
                  ) : swatches.length ? (
                    <span className="day-colors">
                      {swatches.map((hex, i) => (
                        <span key={entry.look.pieces[i].id} style={{ backgroundColor: hex }} />
                      ))}
                    </span>
                  ) : (
                    <span className="day-dot" />
                  )}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </section>
  )
}

function ChooseLook({
  looks,
  current,
  choose,
  close,
}: {
  looks: Look[]
  current?: Look
  choose: (look: Look) => void
  close: () => void
}) {
  const [query, setQuery] = useState('')
  const options = looks.filter(lookSearch(query))
  return (
    <Dialog title="Choose an outfit" className="day-picker" close={close}>
      <div className="choose-day">
        {looks.length > 3 && (
          <SearchField label="Search saved looks" query={query} change={setQuery} />
        )}
        {current && !query && (
          <button type="button" aria-label="Current look" onClick={() => choose(current)}>
            <Pieces look={current} />
            <span>
              <strong>Current look</strong>
              {current.pieces.map((p) => p.name).join(' · ')}
            </span>
            <ChevronRight size={16} />
          </button>
        )}
        {options.map((look) => (
          <button
            type="button"
            key={look.id}
            aria-label={`Choose ${lookTitle(look)}`}
            onClick={() => choose(look)}
          >
            <Pieces look={look} />
            <span>
              <strong>{lookTitle(look)}</strong>
              {look.pieces.map((p) => p.name).join(' · ')}
            </span>
            <ChevronRight size={16} />
          </button>
        ))}
        {!options.length && query && <p className="hint">No matching looks.</p>}
      </div>
    </Dialog>
  )
}

function DayActions({
  calendar,
  entry,
  look,
  canChoose,
  pick,
  missing,
  wear,
}: {
  calendar: CalendarState
  entry?: CalendarEntry
  look: Look
  canChoose: boolean
  pick: () => void
  missing: number
  wear: Props['wear']
}) {
  const { date, today, busy, choice, commit, propose } = calendar
  const [opening, setOpening] = useState(false)
  const disabled = busy || opening
  const planned = entry?.status === 'planned'
  const apply = (status: CalendarEntry['status']) => void commit({ look, status })
  const replace = !!choice && !!entry
  const canRecord = date <= today
  const canPlan = date >= today
  async function open() {
    setOpening(true)
    try {
      await wear(look)
    } finally {
      setOpening(false)
    }
  }
  return (
    <div className="day-actions">
      {replace && (
        <p className="day-warning">
          This will replace “{lookTitle(entry.look)}” for {dateLabel(date)}.
        </p>
      )}
      {!entry || choice ? (
        <>
          <div className="day-buttons">
            {canRecord && (
              <button
                className="button solid"
                type="button"
                disabled={disabled}
                onClick={() => apply('worn')}
              >
                {replace
                  ? planned
                    ? 'Wear instead'
                    : 'Replace worn look'
                  : date === today
                    ? 'Wore today'
                    : 'Wore this'}
              </button>
            )}
            {canPlan && (
              <button
                className={`button ${canRecord ? 'outline' : 'solid'}`}
                type="button"
                disabled={disabled}
                onClick={() => apply('planned')}
              >
                {replace
                  ? planned
                    ? 'Replace plan'
                    : 'Plan instead'
                  : date === today
                    ? 'Plan for today'
                    : `Plan for ${dateLabel(date, 'weekday')}`}
              </button>
            )}
          </div>
          {choice ? (
            <button
              type="button"
              className="day-link"
              disabled={disabled}
              onClick={() => propose()}
            >
              Cancel change
            </button>
          ) : (
            canChoose && (
              <button type="button" className="day-link" disabled={disabled} onClick={pick}>
                Choose saved look <ArrowRight size={16} />
              </button>
            )
          )}
        </>
      ) : (
        <>
          <div className="day-buttons">
            {canRecord && planned && (
              <button
                className="button solid"
                type="button"
                disabled={disabled}
                onClick={() => apply('worn')}
              >
                Mark worn
              </button>
            )}
            <button
              type="button"
              className="button outline"
              disabled={disabled}
              onClick={() => void open()}
            >
              {missing ? 'Restore & open' : 'Open in Lookbook'}
            </button>
          </div>
          <div className="day-changes">
            {canChoose && (
              <button type="button" className="day-link" disabled={disabled} onClick={pick}>
                Change outfit
              </button>
            )}
            <button
              className="day-link"
              type="button"
              disabled={disabled}
              onClick={() => void commit(null)}
            >
              <Trash2 size={15} />
              Remove from calendar
            </button>
          </div>
        </>
      )}
    </div>
  )
}

function OtherDays({ days, calendar }: { days: CalendarEntry[]; calendar: CalendarState }) {
  const { date, select, busy } = calendar
  const matches = days.filter((day) => day.date !== date)
  const compare = (a: CalendarEntry, b: CalendarEntry) => a.date.localeCompare(b.date)
  const recent = matches
    .filter((d) => d.date < date)
    .sort((a, b) => compare(b, a))
    .slice(0, 3)
  const upcoming = matches
    .filter((d) => d.date > date)
    .sort(compare)
    .slice(0, 3)
  return (
    <div className="other-days">
      {[
        { items: upcoming, title: 'Coming up' },
        { items: recent, title: 'Earlier dates' },
      ].map(
        ({ items, title }) =>
          items.length > 0 && (
            <section key={title}>
              <h2>{title}</h2>
              {items.map(({ look, status, date: day }) => {
                const focus =
                  look.pieces.find((p) => p.category === 'top' || p.category === 'dress') ??
                  look.pieces[0]
                return (
                  <button
                    type="button"
                    key={day}
                    disabled={busy}
                    onClick={(event) => {
                      const main = event.currentTarget.closest('main')
                      select(day)
                      requestAnimationFrame(() => {
                        main
                          ?.querySelector<HTMLButtonElement>('.week-strip [aria-pressed="true"]')
                          ?.focus({ preventScroll: true })
                        main?.scrollTo({ top: 0, behavior: 'instant' })
                      })
                    }}
                  >
                    <span className="other-photo">
                      <Photo piece={focus} lazy />
                    </span>
                    <span>
                      <span className="eyebrow">
                        {dateLabel(day)} · {status}
                      </span>
                      <strong>{lookTitle(look)}</strong>
                    </span>
                    <ChevronRight size={17} />
                  </button>
                )
              })}
            </section>
          ),
      )}
    </div>
  )
}

export function Calendar({ calendar, wardrobe, wear, open, board }: Props) {
  const { date, today, choice, stale, propose, busy } = calendar
  const [choosing, showChoices] = useState(false)
  const days = useMemo(
    () => new Map(wardrobe.calendar?.map((entry) => [entry.date, entry])),
    [wardrobe.calendar],
  )
  const saved = wardrobe.saved.filter((look) => !isEarlierLook(look))
  const entry = days.get(date)
  const thisWeek = chooseWeek(date).flatMap((key) => days.get(key) ?? [])
  const worn = thisWeek.filter((day) => day.status === 'worn').length
  const current = useMemo(() => currentLook(wardrobe), [wardrobe])
  const look = choice ?? entry?.look ?? current
  const missing =
    look?.pieces.filter((p) => !wardrobe.closet.some((active) => active.id === p.id)).length ?? 0
  const displayDate =
    date === today
      ? 'Today'
      : date === dayOffset(today, 1)
        ? 'Tomorrow'
        : date === dayOffset(today, -1)
          ? 'Yesterday'
          : dateLabel(date, 'weekday')
  const status = choice ? 'Selected outfit' : entry ? titleCase(entry.status) : 'From Lookbook'
  const context =
    look &&
    [
      planLabel(look.preferences),
      look.preferences.weather !== 'all' && `${titleCase(look.preferences.weather)} weather`,
      look.preferences.style !== 'all' && `${titleCase(look.preferences.style)} style`,
    ]
      .filter(Boolean)
      .join(' · ')
  const title =
    look && (look.name || explainPalette(look.pieces, look.preferences)?.title || lookTitle(look))
  return (
    <div className="archive calendar-page">
      <div className="archive-heading">
        <h1>Calendar</h1>
        {!!thisWeek.length && (
          <span className="eyebrow">
            <span className="sr-only">Selected week </span>
            {worn} worn · {thisWeek.length - worn} planned
          </span>
        )}
      </div>
      <DayStrip days={days} calendar={calendar} />
      <div className="day-view" aria-busy={busy}>
        {stale ? (
          <div className="confirm-body">
            <p role="alert">Your closet changed. Choose a look again to use the latest version.</p>
            <button className="button outline" type="button" onClick={() => propose()}>
              See latest
            </button>
          </div>
        ) : look ? (
          <article className="day-card" key={date}>
            <div className="between" aria-live="polite">
              <span className="eyebrow">
                {displayDate} · {dateLabel(date)}
              </span>
              <span className="day-status">
                {entry?.status === 'worn' && !choice && <Check size={15} />} {status}
              </span>
            </div>
            <h2>{title}</h2>
            <div className="saved-art">
              <Pieces look={look} />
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
            </div>
            <OutfitPalette pieces={look.pieces} />
            {context && <p className="day-context">{context}</p>}
            <p className="hint day-pieces">{look.pieces.map((p) => p.name).join(' · ')}</p>
            {missing > 0 && (
              <p className="hint day-note">
                {missing} {missing === 1 ? 'piece is' : 'pieces are'} outside the active closet.
                Opening this look restores {missing === 1 ? 'it' : 'them'}.
              </p>
            )}
            {!!wardrobe.locks.length && entry && !choice && (
              <p className="hint day-note">Opening in Lookbook clears your current locks.</p>
            )}
            <DayActions
              calendar={calendar}
              entry={entry}
              look={look}
              missing={missing}
              wear={wear}
              canChoose={!!saved.length || (!!entry && !!current)}
              pick={() => showChoices(true)}
            />
          </article>
        ) : (
          <div className="empty calendar-empty">
            <CalendarDays size={26} />
            <h2>{date < today ? 'Remember a look' : 'Dress for the day'}</h2>
            <p>
              Start with a dress or two pieces in Lookbook. Plan ahead or mark a look as worn to
              keep track of your favorites.
            </p>
            {saved.length > 0 && (
              <button className="button solid" type="button" onClick={() => showChoices(true)}>
                Choose saved look
              </button>
            )}
            <button
              className={`button ${saved.length ? 'outline' : 'solid'}`}
              type="button"
              onClick={open}
            >
              Open lookbook <ArrowRight size={15} />
            </button>
          </div>
        )}
        {!choice && days.size > (entry ? 1 : 0) && (
          <OtherDays days={wardrobe.calendar ?? []} calendar={calendar} />
        )}
      </div>
      {choosing && (
        <ChooseLook
          looks={saved}
          current={entry ? current : undefined}
          close={() => showChoices(false)}
          choose={(look) => {
            propose(look)
            showChoices(false)
          }}
        />
      )}
    </div>
  )
}
