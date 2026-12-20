import { useEffect, useMemo, useRef } from 'react'
import { pieceCount } from '../domain/labels'
import type { Wardrobe } from '../domain/types'
import { t } from '../i18n'
import type { readBackup } from '../storage/backup'
import { type Merge, mergeBackup } from '../storage/merge'

export type Preview = Awaited<ReturnType<typeof readBackup>> & {
  base: Wardrobe
  partCount?: number
}

export function hasWardrobeData(state: Wardrobe) {
  return !!(
    state.closet.length ||
    state.archived?.length ||
    state.laundry?.length ||
    state.saved.length ||
    state.profile ||
    state.calendar?.length ||
    state.trips?.length
  )
}

function totals(active: number, archived: number, looks: number, days = 0, laundry = 0, trips = 0) {
  return [
    pieceCount(active),
    laundry && t('laundry.total', { count: laundry }),
    archived && t('count.archived', { count: archived }),
    t('count.looks', { count: looks }),
    days && t('count.days', { count: days }),
    trips && t('trip.count', { count: trips }),
  ]
    .filter(Boolean)
    .join(' · ')
}
export function counts(wardrobe: Wardrobe) {
  return totals(
    wardrobe.closet.length,
    wardrobe.archived?.length ?? 0,
    wardrobe.saved.length,
    wardrobe.calendar?.length,
    wardrobe.laundry?.length,
    wardrobe.trips?.length,
  )
}

interface Props {
  preview: Preview
  current: Wardrobe
  temporary: boolean
  damaged: boolean
  busy: boolean
  review: (next: Preview | null) => void
  replace: (backup: Preview) => void
  merge: (additions: Merge) => void
}

export function BackupReview({
  preview,
  current,
  temporary,
  damaged,
  busy,
  review,
  replace,
  merge,
}: Props) {
  const { base, wardrobe, selection } = preview
  const changed = !busy && base !== current
  const adding = selection || (hasWardrobeData(base) && !temporary)
  const additions = useMemo(
    () => (adding ? mergeBackup(base, preview) : null),
    [adding, base, preview],
  )
  const count = additions?.added
  const hasNew =
    count &&
    !!(
      count.active ||
      count.archived ||
      count.looks ||
      additions?.daysAdded ||
      additions?.laundryAdded ||
      additions?.tripsAdded
    )
  return (
    <div className="review">
      <span className="eyebrow">{selection ? t('backup.selection') : t('backup.contents')}</span>
      <strong>{counts(wardrobe)}</strong>
      {!!preview.partCount && preview.partCount > 1 && (
        <p>{t('parts.selected', { count: preview.partCount })}</p>
      )}
      {changed && (
        <div className="backup-change">
          <p className="problem" role="alert">
            {t('backup.changed')}
          </p>
          <button
            className="button outline wide"
            type="button"
            onClick={() => review({ ...preview, base: current })}
          >
            {t('backup.reviewAgain')}
          </button>
        </div>
      )}
      {additions && count && (
        <div className="backup-merge">
          <span className="eyebrow">{t('backup.new')}</span>
          <strong>
            {hasNew
              ? totals(
                  count.active,
                  count.archived,
                  count.looks,
                  additions.daysAdded,
                  additions.laundryAdded,
                  additions.tripsAdded,
                )
              : t('backup.noChanges')}
          </strong>
          {additions.daysSkipped > 0 && (
            <p>{t('backup.skippedDays', { count: additions.daysSkipped })}</p>
          )}
          {additions.tripsSkipped > 0 && (
            <p>{t('trip.skipped', { count: additions.tripsSkipped })}</p>
          )}
          {(additions.tripsAdded > 0 || (additions.daysAdded > 0 && !!base.trips?.length)) && (
            <p>{t('trip.merging')}</p>
          )}
          {additions.conflicts > 0 && (
            <p>{t('backup.conflicts', { pieces: pieceCount(additions.conflicts) })}</p>
          )}
          {hasNew && (
            <>
              <p>{t('backup.keep')}</p>
              <button
                type="button"
                className="button solid wide"
                onClick={() => merge(additions)}
                disabled={busy || changed}
              >
                {t('backup.merge')}
              </button>
            </>
          )}
        </div>
      )}
      {adding && (
        <>
          <span className="eyebrow">{t('backup.local')}</span>
          <strong>{counts(base)}</strong>
        </>
      )}
      {selection ? (
        <>
          <p>{t('backup.selectionOnly')}</p>
          {temporary && <p>{t('backup.temporary')}</p>}
          <button
            type="button"
            className="button plain wide"
            onClick={() => review(null)}
            disabled={busy}
          >
            {t('common.cancel')}
          </button>
        </>
      ) : (
        <>
          {wardrobe.profile ? (
            <p>{t('backup.includesProfile')}</p>
          ) : base.profile ? (
            <p>{t('backup.keepProfile')}</p>
          ) : null}
          <p>
            {damaged
              ? t('backup.replaceDamaged')
              : temporary
                ? t('backup.replaceTemporary')
                : adding
                  ? t('backup.replaceWarning')
                  : t('backup.restoreHint')}
          </p>
          <div className="form-end">
            <button
              type="button"
              className="button plain"
              onClick={() => review(null)}
              disabled={busy}
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              className={adding ? 'button outline' : 'button solid'}
              onClick={() => replace(preview)}
              disabled={busy || changed}
            >
              {t('backup.replace')}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

export function ConfirmReplacement({
  preview,
  busy,
  damaged,
  back,
  replace,
}: Pick<Props, 'preview' | 'busy' | 'damaged' | 'replace'> & { back: () => void }) {
  const safeChoice = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    safeChoice.current?.focus()
  }, [])
  return (
    <div className="review">
      <span className="eyebrow">{t('backup.local')}</span>
      <strong>{damaged ? t('backup.unreadable') : counts(preview.base)}</strong>
      <div className="backup-merge">
        <span className="eyebrow">{t('backup.result')}</span>
        <strong>{counts(preview.wardrobe)}</strong>
      </div>
      <p>{t('backup.permanent')}</p>
      {preview.wardrobe.profile ? (
        <p>{t('backup.applyProfile')}</p>
      ) : preview.base.profile ? (
        <p>{t('backup.keepProfile')}</p>
      ) : null}
      <div className="replace-actions">
        <button
          ref={safeChoice}
          type="button"
          className="button solid wide"
          disabled={busy}
          onClick={back}
        >
          {t('backup.back')}
        </button>
        <button
          type="button"
          className="button plain wide"
          disabled={busy}
          onClick={() => replace(preview)}
        >
          {t('backup.confirm')}
        </button>
      </div>
    </div>
  )
}
