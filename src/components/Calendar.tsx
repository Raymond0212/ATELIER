import {
  ArrowRight,
  CalendarDays,
  CalendarRange,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Expand,
  Luggage,
  Trash2,
  WashingMachine,
} from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { chooseWeek, currentLook, dateLabel, dayOffset, validDay } from '../domain/calendar'
import { isEarlierLook } from '../domain/collection'
import { labelFor, term, weatherLabel } from '../domain/labels'
import { explainPalette } from '../domain/palette'
import { planLabel } from '../domain/plan'
import { laundryInLook } from '../domain/references'
import { lookSearch } from '../domain/search'
import type { CalendarEntry, Look, Piece, Wardrobe } from '../domain/types'
import { t } from '../i18n'
import { CalendarHistory, HistoryButton } from './CalendarHistory'
import { Dialog } from './Dialog'
import { MonthView } from './MonthView'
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
  wash: (items: Piece[]) => void
  packing: () => void
  planWeek: () => void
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
  const [month, showMonth] = useState(false)
  const weekRef = useRef<HTMLElement>(null)
  const shift = (step: 1 | -1) => {
    if (!busy) select(dayOffset(date, step * 7))
  }
  const gesture = useSwipe(shift, !busy)
  return (
    <section className="week" aria-label={t('calendar.chooseDay')} ref={weekRef}>
      <div className="between">
        <div className="month-title">
          <h2>
            <button
              className="month-open"
              type="button"
              disabled={busy}
              aria-haspopup="dialog"
              aria-label={t('month.open', { month: dateLabel(date, 'month') })}
              onClick={() => showMonth(true)}
            >
              {dateLabel(date, 'month')}
              <ChevronDown size={15} />
            </button>
          </h2>
          <label className="icon-button date-jump" title={t('calendar.chooseDate')}>
            <CalendarDays size={19} />
            <input
              type="date"
              aria-label={t('calendar.chooseDate')}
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
            aria-label={t('calendar.previousWeek')}
            onClick={() => shift(-1)}
          >
            <ChevronLeft size={18} />
          </button>
          <button type="button" disabled={busy} className="go-today" onClick={() => select(today)}>
            {t('calendar.today')}
          </button>
          <button
            type="button"
            disabled={busy}
            className="icon-button"
            aria-label={t('calendar.nextWeek')}
            onClick={() => shift(1)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
      <div className="week-strip" {...gesture}>
        {chooseWeek(date).map((day) => {
          const entry = days.get(day)
          const weekday = dateLabel(day, 'weekday')
          const number = Number(day.slice(-2))
          // Keep weekday and number together for voice control. A compact
          // weekday can be shown in full even in the narrowest seven-day row.
          const label = t('calendar.weekDate', {
            month: dateLabel(day, 'month'),
            weekday,
            day: number,
          })
          const swatches = entry?.look.pieces.flatMap((p) => p.colors?.slice(0, 1) ?? []) ?? []
          return (
            <button
              type="button"
              key={day}
              aria-label={
                entry ? t('calendar.dayStatus', { date: label, status: term(entry.status) }) : label
              }
              aria-pressed={date === day}
              aria-current={today === day ? 'date' : undefined}
              disabled={busy}
              onClick={() => select(day)}
            >
              <span className="weekday">
                {weekday.length <= 3 ? weekday : dateLabel(day, 'day')}
              </span>
              <span className="day-number">{number}</span>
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
      {month && (
        <MonthView
          selected={date}
          days={days}
          today={today}
          close={() => showMonth(false)}
          choose={(day) => {
            select(day)
            showMonth(false)
            requestAnimationFrame(() =>
              weekRef.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus(),
            )
          }}
        />
      )}
    </section>
  )
}

function ChooseLook({
  looks,
  current,
  history,
  choose,
  close,
}: {
  looks: Look[]
  current?: Look
  history?: () => void
  choose: (look: Look) => void
  close: () => void
}) {
  const [query, setQuery] = useState('')
  const options = looks.filter(lookSearch(query))
  return (
    <Dialog title={t('calendar.chooseLook')} className="day-picker" close={close}>
      <div className="choose-day">
        {history && <HistoryButton open={history} />}
        {looks.length > 3 && (
          <SearchField label={t('saved.search')} query={query} change={setQuery} />
        )}
        {current && !query && (
          <button type="button" aria-label={t('calendar.current')} onClick={() => choose(current)}>
            <Pieces look={current} />
            <span>
              <strong>{t('calendar.current')}</strong>
              {current.pieces.map((p) => p.name).join(' · ')}
            </span>
            <ChevronRight size={16} />
          </button>
        )}
        {options.map((look) => (
          <button
            type="button"
            key={look.id}
            aria-label={t('calendar.choose', { name: lookTitle(look) })}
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
        {!options.length && query && <p className="hint">{t('calendar.noResults')}</p>}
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
  pending,
  wear,
}: {
  calendar: CalendarState
  entry?: CalendarEntry
  look: Look
  canChoose: boolean
  pick: () => void
  missing: number
  pending: boolean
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
          {t('calendar.replace', { name: lookTitle(entry.look), date: dateLabel(date) })}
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
                    ? t('calendar.wearInstead')
                    : t('calendar.replaceWorn')
                  : date === today
                    ? t('calendar.woreToday')
                    : t('calendar.wore')}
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
                    ? t('calendar.replacePlan')
                    : t('calendar.planInstead')
                  : date === today
                    ? t('calendar.planToday')
                    : t('calendar.planDay', { day: dateLabel(date, 'weekday') })}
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
              {t('calendar.cancel')}
            </button>
          ) : (
            canChoose && (
              <button type="button" className="day-link" disabled={disabled} onClick={pick}>
                {t('calendar.chooseSaved')} <ArrowRight size={16} />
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
                {t('calendar.markWorn')}
              </button>
            )}
            <button
              type="button"
              className="button outline"
              disabled={disabled}
              onClick={() => void open()}
            >
              {pending
                ? t('laundry.check')
                : missing
                  ? t('calendar.restoreOpen')
                  : t('calendar.open')}
            </button>
          </div>
          <div className="day-changes">
            {canChoose && (
              <button type="button" className="day-link" disabled={disabled} onClick={pick}>
                {t('calendar.change')}
              </button>
            )}
            <button
              className="day-link"
              type="button"
              disabled={disabled}
              onClick={() => void commit(null)}
            >
              <Trash2 size={15} />
              {t('calendar.remove')}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

function OtherDays({
  days,
  calendar,
  history,
  visit,
}: {
  days: CalendarEntry[]
  calendar: CalendarState
  history: () => void
  visit: (date: string) => void
}) {
  const { date, busy } = calendar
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
      <HistoryButton open={history} disabled={busy} />
      {[
        { items: upcoming, title: t('calendar.upcoming') },
        { items: recent, title: t('calendar.earlier') },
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
                  <button type="button" key={day} disabled={busy} onClick={() => visit(day)}>
                    <span className="other-photo">
                      <Photo piece={focus} lazy />
                    </span>
                    <span>
                      <span className="eyebrow">
                        {dateLabel(day)} · {term(status)}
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

export function Calendar({
  calendar,
  wardrobe,
  wear,
  open,
  board,
  wash,
  packing,
  planWeek,
}: Props) {
  const { date, today, choice, stale, propose, busy } = calendar
  const [choosing, showChoices] = useState<'saved' | 'history'>()
  const root = useRef<HTMLDivElement>(null)
  const history = () => showChoices('history')
  const close = () => showChoices(undefined)
  function visit(day: string) {
    calendar.select(day)
    close()
    requestAnimationFrame(() => {
      root.current
        ?.querySelector<HTMLButtonElement>('.week-strip [aria-pressed="true"]')
        ?.focus({ preventScroll: true })
      root.current?.closest('main')?.scrollTo({ top: 0, behavior: 'instant' })
    })
  }
  function choose(look: Look) {
    propose(look)
    visit(date)
  }
  const days = useMemo(
    () => new Map(wardrobe.calendar?.map((entry) => [entry.date, entry])),
    [wardrobe.calendar],
  )
  const saved = wardrobe.saved.filter((look) => !isEarlierLook(look))
  const entry = days.get(date)
  const thisWeek = chooseWeek(date).flatMap((key) => days.get(key) ?? [])
  const worn = thisWeek.filter((day) => day.status === 'worn').length
  const current = useMemo(() => currentLook(wardrobe), [wardrobe])
  const hasHistory = days.size > (entry ? 1 : 0)
  const hasOptions = !!saved.length || (!!entry && !!current)
  const look = choice ?? entry?.look ?? current
  const pending = look ? laundryInLook(wardrobe, look) : []
  const active = look?.pieces.filter((p) => wardrobe.closet.some((item) => p.id === item.id)) ?? []
  const missing = (look?.pieces.length ?? 0) - active.length - pending.length
  const displayDate =
    date === today
      ? t('calendar.today')
      : date === dayOffset(today, 1)
        ? t('calendar.tomorrow')
        : date === dayOffset(today, -1)
          ? t('calendar.yesterday')
          : dateLabel(date, 'weekday')
  const status = choice
    ? t('calendar.selected')
    : entry
      ? labelFor(entry.status)
      : t('calendar.source')
  const context =
    look &&
    [
      planLabel(look.preferences),
      look.preferences.weather !== 'all' &&
        t('context.weather', { weather: weatherLabel(look.preferences.weather) }),
      look.preferences.style !== 'all' &&
        t('context.style', { style: labelFor(look.preferences.style) }),
    ]
      .filter(Boolean)
      .join(' · ')
  const title = look
    ? look.name || explainPalette(look.pieces, look.preferences)?.title || lookTitle(look)
    : ''
  return (
    <div className="archive calendar-page" ref={root}>
      <div className="archive-heading">
        <h1>{t('nav.calendar')}</h1>
        {!!thisWeek.length && (
          <span className="eyebrow">
            <span className="sr-only">{t('calendar.selectedWeek')} </span>
            {t('calendar.week', { worn, planned: thisWeek.length - worn })}
          </span>
        )}
      </div>
      <div className="calendar-tools">
        {!!wardrobe.closet.length && (
          <button
            type="button"
            className="day-link"
            aria-haspopup="dialog"
            disabled={busy || !!choice}
            onClick={planWeek}
          >
            <CalendarRange size={17} />
            {t('week.open')}
          </button>
        )}
        <button
          type="button"
          className="day-link"
          aria-haspopup="dialog"
          disabled={busy || !!choice}
          onClick={packing}
        >
          <Luggage size={18} />
          {t('trip.title')}
        </button>
      </div>
      <DayStrip days={days} calendar={calendar} />
      <div className="day-view" aria-busy={busy}>
        {stale ? (
          <div className="confirm-body">
            <p role="alert">{t('calendar.stale')}</p>
            <button className="button outline" type="button" onClick={() => propose()}>
              {t('calendar.latest')}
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
                aria-label={t('saved.preview', { name: title })}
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
            {pending.length > 0 && (
              <p className="hint day-note">
                {t('laundry.inLook', { pieces: pending.map((p) => p.name).join(' · ') })}
              </p>
            )}
            {missing > 0 && (
              <p className="hint day-note">{t('calendar.missing', { count: missing })}</p>
            )}
            {!!wardrobe.locks.length && entry && !choice && (
              <p className="hint day-note">{t('calendar.unlock')}</p>
            )}
            <DayActions
              calendar={calendar}
              entry={entry}
              look={look}
              missing={missing}
              pending={!!pending.length}
              wear={wear}
              canChoose={hasOptions || (!!entry && hasHistory)}
              pick={hasOptions ? () => showChoices('saved') : history}
            />
            {entry?.status === 'worn' && !choice && active.length > 0 && (
              <button
                type="button"
                className="day-link day-wash"
                disabled={calendar.busy}
                onClick={() => wash(active)}
              >
                <WashingMachine size={16} />
                {t('laundry.send')}
              </button>
            )}
          </article>
        ) : (
          <div className="empty calendar-empty">
            <CalendarDays size={26} />
            <h2>{date < today ? t('calendar.past') : t('calendar.future')}</h2>
            <p>{t('calendar.empty')}</p>
            {saved.length > 0 && (
              <button className="button solid" type="button" onClick={() => showChoices('saved')}>
                {t('calendar.chooseSaved')}
              </button>
            )}
            <button
              className={`button ${saved.length ? 'outline' : 'solid'}`}
              type="button"
              onClick={open}
            >
              {t('calendar.go')} <ArrowRight size={15} />
            </button>
          </div>
        )}
        {!choice && hasHistory && (
          <OtherDays
            days={wardrobe.calendar ?? []}
            calendar={calendar}
            history={history}
            visit={visit}
          />
        )}
      </div>
      {choosing === 'saved' && (
        <ChooseLook
          looks={saved}
          current={entry ? current : undefined}
          history={hasHistory ? history : undefined}
          close={close}
          choose={choose}
        />
      )}
      {choosing === 'history' && (
        <CalendarHistory
          days={wardrobe.calendar ?? []}
          today={today}
          date={date}
          choose={choose}
          visit={visit}
          close={close}
        />
      )}
    </div>
  )
}
