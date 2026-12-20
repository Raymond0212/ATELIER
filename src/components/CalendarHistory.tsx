import { ChevronRight, Copy, Search } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { type CalendarFilter, calendarResults } from '../domain/calendarSearch'
import { dateLabel } from '../domain/dates'
import { labelFor } from '../domain/labels'
import type { CalendarEntry, Look } from '../domain/types'
import { t } from '../i18n'
import { Dialog } from './Dialog'
import { lookTitle, Pieces } from './Saved'
import { SearchField } from './SearchField'

const batch = 12

export function HistoryButton({ open, disabled }: { open: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      className="history-open"
      aria-haspopup="dialog"
      disabled={disabled}
      onClick={open}
    >
      <Search size={16} /> {t('history.title')}
    </button>
  )
}

interface Props {
  days: CalendarEntry[]
  today: string
  date: string
  choose: (look: Look) => void
  visit: (date: string) => void
  close: () => void
}

export function CalendarHistory({ days, today, date, choose, visit, close }: Props) {
  const [query, search] = useState('')
  const [status, filter] = useState<CalendarFilter>('all')
  const [limit, show] = useState(batch)
  const list = useRef<HTMLDivElement>(null)
  const results = useMemo(
    () => calendarResults(days, today, query, status),
    [days, today, query, status],
  )
  const useOn = t('history.use', { date: dateLabel(date, 'dated') })

  function more() {
    const start = list.current?.children.length ?? 0
    show(limit + batch)
    requestAnimationFrame(() => list.current?.children[start]?.querySelector('button')?.focus())
  }

  return (
    <Dialog className="history-sheet" title={t('history.title')} close={close}>
      <div className="history-body">
        <SearchField
          label={t('history.search')}
          query={query}
          change={(next) => {
            search(next)
            show(batch)
          }}
        />
        <div className="history-filters">
          {(['all', 'worn', 'planned'] as const).map((value) => (
            <button
              type="button"
              key={value}
              className="text-tab"
              aria-pressed={value === status}
              onClick={() => {
                filter(value)
                show(batch)
              }}
            >
              {labelFor(value)}
            </button>
          ))}
          <span role="status">{t('history.count', { count: results.length })}</span>
        </div>
        {!results.length && <p className="hint">{t('calendar.noResults')}</p>}
        <div ref={list}>
          {results.slice(0, limit).map(({ date: source, status, look }) => {
            const title = lookTitle(look)
            const when = dateLabel(source, 'dated')
            const pieces = look.pieces.map((p) => p.name).join(' · ')
            const stamp = t('history.stamp', { date: when, status: labelFor(status) })
            return (
              <div className="history-result" key={source}>
                <button className="history-day" type="button" onClick={() => visit(source)}>
                  <div aria-hidden="true">
                    <Pieces look={look} />
                  </div>
                  <span className="history-caption">
                    <span>
                      <span className="sr-only">{t('history.view')} </span>
                      {stamp}
                    </span>
                    <strong>{title}</strong>
                    <span className="history-pieces">{pieces}</span>
                  </span>
                  <ChevronRight size={16} />
                </button>
                {source !== date && (
                  <button
                    className="day-link history-use"
                    type="button"
                    aria-label={t('history.reuse', { action: useOn, name: title, from: when })}
                    onClick={() => choose(look)}
                  >
                    <Copy size={14} /> {useOn}
                  </button>
                )}
              </div>
            )
          })}
        </div>
        {limit < results.length && (
          <button className="day-link" type="button" onClick={more}>
            {t('history.more')}
          </button>
        )}
      </div>
    </Dialog>
  )
}
