import { useEffect, useMemo, useRef } from 'react'
import { pieceCount } from '../domain/labels'
import type { Wardrobe } from '../domain/types'
import type { readBackup } from '../storage/backup'
import { type Merge, mergeBackup } from '../storage/merge'

export type Preview = Awaited<ReturnType<typeof readBackup>> & { base: Wardrobe }

function totals(active: number, archived: number, looks: number, days = 0) {
  const history = days ? ` · ${days} calendar ${days === 1 ? 'day' : 'days'}` : ''
  return `${pieceCount(active)}${archived ? ` · ${archived} archived` : ''} · ${looks} saved ${looks === 1 ? 'look' : 'looks'}${history}`
}
export function counts(wardrobe: Wardrobe) {
  return totals(
    wardrobe.closet.length,
    wardrobe.archived?.length ?? 0,
    wardrobe.saved.length,
    wardrobe.calendar?.length,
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
  const adding =
    selection ||
    (!!(
      base.closet.length ||
      base.archived?.length ||
      base.saved.length ||
      base.profile ||
      base.calendar?.length
    ) &&
      !temporary)
  const additions = useMemo(
    () => (adding ? mergeBackup(base, preview) : null),
    [adding, base, preview],
  )
  const count = additions?.added
  const hasNew = count && !!(count.active || count.archived || count.looks || additions?.daysAdded)
  return (
    <div className="review">
      <span className="eyebrow">{selection ? 'Selected pieces' : 'In this backup'}</span>
      <strong>{counts(wardrobe)}</strong>
      {changed && (
        <div className="backup-change">
          <p className="problem" role="alert">
            Your wardrobe changed while you were reviewing this backup. Check the new totals before
            continuing.
          </p>
          <button
            className="button outline wide"
            type="button"
            onClick={() => review({ ...preview, base: current })}
          >
            Review again
          </button>
        </div>
      )}
      {additions && count && (
        <div className="backup-merge">
          <span className="eyebrow">New to this device</span>
          <strong>
            {hasNew
              ? totals(count.active, count.archived, count.looks, additions.daysAdded)
              : 'Nothing new to add'}
          </strong>
          {additions.daysSkipped > 0 && (
            <p>
              Skipped {additions.daysSkipped} calendar{' '}
              {additions.daysSkipped === 1 ? 'day' : 'days'} with a date already in use or a
              conflicting garment. Your calendar stays in place.
            </p>
          )}
          {additions.conflicts > 0 && (
            <p>
              {pieceCount(additions.conflicts)} with conflicting edits and any looks that use them
              will be skipped.
            </p>
          )}
          {hasNew && (
            <>
              <p>
                Keep your local edits, current outfit and personal colors. Archived pieces stay
                archived.
              </p>
              <button
                type="button"
                className="button solid wide"
                onClick={() => merge(additions)}
                disabled={busy || changed}
              >
                Add new items
              </button>
            </>
          )}
        </div>
      )}
      {adding && (
        <>
          <span className="eyebrow">On this device</span>
          <strong>{counts(base)}</strong>
        </>
      )}
      {selection ? (
        <>
          <p>Import only adds new pieces and looks. Your wardrobe will stay in place.</p>
          {temporary && <p>Changes in this temporary tab will be lost when you close it.</p>}
          <button
            type="button"
            className="button plain wide"
            onClick={() => review(null)}
            disabled={busy}
          >
            Cancel
          </button>
        </>
      ) : (
        <>
          {wardrobe.profile ? (
            <p>
              This ZIP includes a skin swatch and color preferences. Replacing your wardrobe applies
              them to My colors.
            </p>
          ) : base.profile ? (
            <p>Your current skin swatch and color preferences will stay on this device.</p>
          ) : null}
          <p>
            {damaged
              ? 'This will permanently replace the unreadable wardrobe on this device and discard this temporary closet. Check that you have the right backup.'
              : temporary
                ? 'This will replace the temporary closet in this tab. Changes will be lost when you close it.'
                : adding
                  ? 'Replacement removes your local pieces, looks and calendar. Download a copy first to keep them.'
                  : 'Restore the pieces, looks and settings in this backup to this device.'}
          </p>
          <div className="form-end">
            <button
              type="button"
              className="button plain"
              onClick={() => review(null)}
              disabled={busy}
            >
              Cancel
            </button>
            <button
              type="button"
              className={adding ? 'button outline' : 'button solid'}
              onClick={() => replace(preview)}
              disabled={busy || changed}
            >
              Replace wardrobe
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
      <span className="eyebrow">On this device</span>
      <strong>{damaged ? 'Unreadable wardrobe' : counts(preview.base)}</strong>
      <div className="backup-merge">
        <span className="eyebrow">After replacement</span>
        <strong>{counts(preview.wardrobe)}</strong>
      </div>
      <p>
        This will permanently replace your local pieces, photos, saved looks and settings. You can’t
        undo it.
      </p>
      {preview.wardrobe.profile ? (
        <p>The skin swatch and color preferences from this backup will be applied.</p>
      ) : preview.base.profile ? (
        <p>Your current skin swatch and color preferences will stay on this device.</p>
      ) : null}
      <div className="replace-actions">
        <button
          ref={safeChoice}
          type="button"
          className="button solid wide"
          disabled={busy}
          onClick={back}
        >
          Back to review
        </button>
        <button
          type="button"
          className="button plain wide"
          disabled={busy}
          onClick={() => replace(preview)}
        >
          Confirm replacement
        </button>
      </div>
    </div>
  )
}
