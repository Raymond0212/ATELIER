import { CalendarDays, Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { isEarlierLook } from '../domain/collection'
import { calendarDay, dateLabel, dateRange, isWeekday, validDay } from '../domain/dates'
import { labelFor } from '../domain/labels'
import type { Wardrobe } from '../domain/types'
import {
  addWeek,
  planWeek,
  type WeekDay,
  type WeekLook,
  type WeekSource,
  weekLookKey,
} from '../domain/week'
import { t } from '../i18n'
import type { Write } from '../storage/session'
import { Dialog } from './Dialog'
import { lookTitle, Pieces } from './Saved'

interface Props {
  wardrobe: Wardrobe
  date: string
  busy: boolean
  error: string
  write: Write
  close: () => void
  visit: (date: string) => void
}

function DayOption({
  day,
  look,
  checked,
  busy,
  change,
  toggle,
}: {
  day: WeekDay
  look?: WeekLook
  checked: boolean
  busy: boolean
  change: (step: number) => void
  toggle: () => void
}) {
  const { date, existing, options } = day
  const stamp = `${dateLabel(date, 'day')} · ${dateLabel(date)}`
  if (existing)
    return (
      <li className="week-kept">
        {existing.status === 'worn' ? <Check size={16} /> : <CalendarDays size={16} />}
        <span>
          <strong>{stamp}</strong> · {labelFor(existing.status)}
          <br />
          {lookTitle(existing.look)}
        </span>
      </li>
    )
  const label = dateLabel(date, 'full')

  if (!look) return null
  return (
    <li className="week-choice" data-skipped={!checked}>
      <div className="between">
        <label>
          <input
            type="checkbox"
            checked={checked}
            onChange={toggle}
            aria-label={t('week.include', { date: label })}
            disabled={busy}
          />
          {stamp}
        </label>
        {options.length > 1 && (
          <div className="week-arrows">
            <button
              type="button"
              className="icon-button"
              aria-label={t('week.previous', { date: label })}
              onClick={() => change(-1)}
              disabled={busy || !checked}
            >
              <ChevronLeft size={17} />
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label={t('week.next', { date: label })}
              onClick={() => change(1)}
              disabled={busy || !checked}
            >
              <ChevronRight size={17} />
            </button>
          </div>
        )}
      </div>
      <div className="week-option">
        <Pieces look={look} />
        <p className="hint" aria-live="polite" aria-atomic="true">
          {look.name && <strong>{look.name}</strong>}
          {look.pieces.map((p) => p.name).join(' · ')}
        </p>
      </div>
    </li>
  )
}

export function WeekPlanner({ wardrobe, date, busy, error, write, close, visit }: Props) {
  const today = calendarDay()
  const [review, setReview] = useState({ wardrobe, today })
  const [start, setStart] = useState(date < today ? today : date)
  const [preferred, choose] = useState<WeekSource>('closet')
  const hasSaved = wardrobe.saved.some((look) => !isEarlierLook(look))
  const source = hasSaved ? preferred : 'closet'
  const [skipped, skip] = useState<Set<string>>(new Set())
  const [indexes, cycle] = useState<Record<string, number>>({})
  const [expired, expire] = useState(false)
  const stale = expired || review.wardrobe !== wardrobe || review.today !== today
  const days = useMemo(
    () => planWeek(review.wardrobe, start, review.today, source),
    [review, start, source],
  )
  const end = days.at(-1)?.date ?? start
  const open = days.filter((day) => !day.existing)
  const full = !open.length
  const available = !!open[0]?.options.length
  const proposals = days.map((day) => {
    const key = source + day.date
    const index = indexes[key] ?? 0
    const look = day.options[index]
    const checked = !!look && !skipped.has(day.date)
    return { ...day, key, index, look, checked }
  })
  const additions = proposals.flatMap(({ date, checked, look }) =>
    checked ? [{ date, look }] : [],
  )
  const pieces = new Set(additions.flatMap(({ look }) => look.pieces.map((p) => p.id)))
  const reserved = new Set(
    days.flatMap(({ existing }) => (existing ? [weekLookKey(existing.look)] : [])),
  )
  const repeated = additions.some(({ look }) => {
    const key = weekLookKey(look)
    if (reserved.has(key)) return true
    reserved.add(key)
    return false
  })
  function reset(first: string) {
    setStart(first)
    cycle({})
    skip(new Set())
  }
  function refresh() {
    const now = calendarDay()
    reset(start.localeCompare(now) < 0 ? now : start)
    setReview({ wardrobe, today: now })
    expire(false)
  }
  async function save() {
    if (stale || busy || !additions.length) return
    const now = calendarDay()
    if (review.today !== now) return expire(true)
    const next = addWeek(wardrobe, now, additions)
    if (next === wardrobe) return expire(true)
    if (await write(next, { undo: () => t('week.done', { count: additions.length }) }))
      visit(additions[0].date)
  }

  return (
    <Dialog
      title={t('week.open')}
      className="week-planner"
      close={() => {
        if (!busy) close()
      }}
    >
      {stale ? (
        <div className="confirm-body">
          <p className="problem" role="alert">
            {t('week.stale')}
          </p>
          <button type="button" className="button outline wide" onClick={refresh} disabled={busy}>
            {t('calendar.latest')}
          </button>
        </div>
      ) : (
        <>
          <div className="week-review">
            <label className="week-period date-jump">
              {dateRange(start, end)} <CalendarDays size={17} />
              <input
                type="date"
                aria-label={t('week.start')}
                value={start}
                min={review.today}
                max="9999-12-31"
                disabled={busy}
                onChange={(event) => {
                  const value = event.currentTarget.value
                  if (validDay(value) && value >= review.today) reset(value)
                }}
              />
            </label>
            {!full && (
              <>
                {hasSaved && (
                  <div className="week-source">
                    {(['closet', 'saved'] as const).map((key) => (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={source === key}
                        disabled={busy}
                        onClick={() => choose(key)}
                      >
                        {t(`week.${key}`)}
                      </button>
                    ))}
                  </div>
                )}
                <p className="hint">
                  {source === 'saved'
                    ? available
                      ? t('week.bookmarks')
                      : t('week.noSaved')
                    : available
                      ? t('week.hint')
                      : t('week.empty')}
                </p>
              </>
            )}
            {full && (
              <p className="hint" role="status">
                {t('week.full')}
              </p>
            )}
            {available && (
              <div className="tabs week-select">
                <button
                  type="button"
                  className="text-tab"
                  aria-pressed={!skipped.size}
                  disabled={busy}
                  onClick={() => skip(new Set())}
                >
                  {t('week.every')}
                </button>
                <button
                  type="button"
                  className="text-tab"
                  aria-pressed={
                    !!skipped.size && open.every((d) => skipped.has(d.date) !== isWeekday(d.date))
                  }
                  disabled={busy || !open.some((d) => isWeekday(d.date))}
                  onClick={() =>
                    skip(new Set(open.filter((d) => !isWeekday(d.date)).map((d) => d.date)))
                  }
                >
                  {t('week.weekdays')}
                </button>
                <button
                  className="text-tab"
                  type="button"
                  aria-pressed={!additions.length}
                  disabled={busy}
                  onClick={() => skip(new Set(open.map((day) => day.date)))}
                >
                  {t('week.noneSelected')}
                </button>
              </div>
            )}
            {(available || full) && (
              <ol className="week-choices">
                {proposals.map((day) => {
                  const { key, index, options, checked, date, look } = day
                  return (
                    <DayOption
                      key={date}
                      day={day}
                      checked={checked}
                      look={look}
                      busy={busy}
                      toggle={() => {
                        const next = new Set(skipped)
                        if (checked) next.add(date)
                        else next.delete(date)
                        skip(next)
                      }}
                      change={(step) =>
                        cycle({
                          ...indexes,
                          [key]: (index + step + options.length) % options.length,
                        })
                      }
                    />
                  )
                })}
              </ol>
            )}
          </div>
          {available && (
            <div className="week-save">
              {error && (
                <p role="alert" className="problem">
                  {error}
                </p>
              )}
              <span className="hint" aria-live="polite">
                {t('trip.distinct', { count: pieces.size })}
                {repeated && <strong>{t('week.repeats')}</strong>}
              </span>
              <button
                type="button"
                className="button solid"
                disabled={busy || !additions.length}
                onClick={() => void save()}
              >
                {additions.length ? t('week.plan', { count: additions.length }) : t('week.none')}
              </button>
            </div>
          )}
        </>
      )}
    </Dialog>
  )
}
