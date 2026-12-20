import { CalendarClock, Check, CheckCheck, ChevronRight } from 'lucide-react'
import { dateLabel } from '../domain/calendar'
import type { TodayChoice, todayAction } from '../domain/today'
import type { CalendarEntry, Look } from '../domain/types'
import { t } from '../i18n'
import { Dialog } from './Dialog'
import { Pieces } from './Saved'

interface ButtonProps {
  action: ReturnType<typeof todayAction>
  busy: boolean
  press: () => void
}

export function TodayButton({ action, busy, press }: ButtonProps) {
  if (action === 'unavailable') return null
  const labels = {
    record: t('calendar.woreToday'),
    confirm: t('calendar.markWorn'),
    review: t('today.review'),
    logged: t('today.logged'),
  }
  const compact = {
    record: t('today.woreShort'),
    confirm: t('today.confirmShort'),
    review: t('today.reviewShort'),
    logged: t('today.loggedShort'),
  }
  const Icon = action === 'logged' ? Check : action === 'review' ? CalendarClock : CheckCheck
  return (
    <button
      type="button"
      className="today-action eyebrow"
      aria-label={labels[action]}
      title={action === 'logged' ? t('today.open') : labels[action]}
      aria-haspopup={action === 'review' ? 'dialog' : undefined}
      data-state={action}
      aria-disabled={busy}
      onClick={busy ? undefined : press}
    >
      <Icon size={16} />
      <span className="today-full">{labels[action]}</span>
      <span className="today-short">{compact[action]}</span>
    </button>
  )
}

interface ReviewProps {
  previous: CalendarEntry
  current: Look
  busy: boolean
  stale: boolean
  error: string
  choose: (choice: TodayChoice) => void
  open: () => void
  close: () => void
}

export function TodayReview({
  previous,
  current,
  busy,
  stale,
  error,
  choose,
  open,
  close,
}: ReviewProps) {
  const planned = previous.status === 'planned'
  const shared = previous.look.pieces.filter((p) =>
    current.pieces.some((other) => other.id === p.id),
  )
  const common = new Set(shared.map((piece) => piece.id))
  return (
    <Dialog
      title={t('today.question')}
      close={() => {
        if (!busy) close()
      }}
    >
      <div className="today-review">
        {stale ? (
          <>
            <p className="problem" role="alert">
              {t('today.stale')}
            </p>
            <button type="button" className="button outline wide" onClick={open} disabled={busy}>
              {t('calendar.latest')}
            </button>
          </>
        ) : (
          <>
            <p className="hint">
              {dateLabel(previous.date, 'full')} · {t('today.limit')}
            </p>
            {[previous.look, current].map((look, index) => (
              <section key={index ? 'current' : 'previous'}>
                <h3>
                  {index ? t('calendar.source') : planned ? t('today.plan') : t('today.record')}
                </h3>
                <Pieces look={look} muted={common} />
                {look.name && <strong>{look.name}</strong>}
                <p className="hint">
                  {look.pieces
                    .filter((p) => !common.has(p.id))
                    .map((p) => p.name)
                    .join(' · ') || t('today.noExtra')}
                </p>
              </section>
            ))}
            {error && (
              <p className="problem" role="alert">
                {error}
              </p>
            )}
            <div className="today-decide">
              <button
                type="button"
                className="button solid"
                disabled={busy}
                onClick={planned ? () => choose('planned') : close}
              >
                {planned ? t('today.asPlanned') : t('today.keep')}
              </button>
              <button
                type="button"
                className="button outline"
                disabled={busy}
                onClick={() => choose('current')}
              >
                {planned ? t('calendar.wearInstead') : t('calendar.replaceWorn')}
              </button>
            </div>
            <button type="button" className="day-link" disabled={busy} onClick={open}>
              {t('today.open')} <ChevronRight size={15} />
            </button>
          </>
        )}
      </div>
    </Dialog>
  )
}
