import { ChevronRight, Plus } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { deleteTrip, saveTrip } from '../domain/packing'
import type { Essential, Piece, Trip, Wardrobe } from '../domain/types'
import { t } from '../i18n'
import type { Write } from '../storage/session'
import { Dialog } from './Dialog'
import { PackingChecklist, tripDates } from './PackingChecklist'
import { EssentialForm, PackingPicker, TripForm } from './PackingForms'

interface Props {
  wardrobe: Wardrobe
  date: string
  initialId?: string
  write: Write
  busy: boolean
  error: string
  close: () => void
  visit: (date: string, tripId: string) => void
  clean: (items: Piece[], tripId: string) => void
}

type Panel =
  | { kind: 'form'; source?: Trip; copy: boolean }
  | { kind: 'pieces'; source: Trip }
  | { kind: 'extra'; source: Trip; item?: Essential }
  | { kind: 'delete'; source: Trip }

export function Packing({
  wardrobe,
  date,
  initialId,
  write,
  busy,
  error,
  close,
  visit,
  clean,
}: Props) {
  const trips = wardrobe.trips ?? []
  const [current, pick] = useState(
    () =>
      trips.find((t) => t.id === initialId)?.id ?? (trips.length === 1 ? trips[0].id : undefined),
  )
  const [panel, setPanel] = useState<Panel | null>(() =>
    trips.length ? null : { kind: 'form', copy: false },
  )
  const returnTo = useRef<{ id?: string } | null>(null)
  const detail = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (panel || !returnTo.current) return
    const id = returnTo.current.id
    returnTo.current = null
    const root = detail.current
    if (!root) return
    const item = Array.from(root.querySelectorAll<HTMLInputElement>('[data-essential]')).find(
      (input) => input.dataset.essential === id,
    )
    const target = item ?? root.querySelector<HTMLButtonElement>('[data-add-essential]')
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'nearest' })
  }, [panel])
  const trip = trips.find((t) => t.id === current)
  const stale = !!panel?.source && !trips.includes(panel.source)
  function cancel() {
    if (!trips.length) return close()
    setPanel(null)
  }
  async function commit(next: Trip, original?: Trip) {
    if (busy || stale) return
    const update = saveTrip(wardrobe, next, original)
    if (update !== wardrobe && (await write(update, { afterCommit: true }))) {
      if (panel?.kind === 'extra')
        returnTo.current = { id: panel.item?.id ?? next.essentials.at(-1)?.id }
      pick(next.id)
      setPanel(null)
    }
  }
  async function remove(source: Trip) {
    if (busy || stale) return
    if (await write(deleteTrip(wardrobe, source), { undo: () => t('trip.removed') })) close()
  }
  const editor = { busy, error, stale, cancel, commit }
  if (panel?.kind === 'form')
    return (
      <TripForm
        editor={editor}
        wardrobe={wardrobe}
        source={panel.source}
        copy={panel.copy}
        date={date}
      />
    )
  if (panel?.kind === 'pieces')
    return <PackingPicker editor={editor} source={panel.source} wardrobe={wardrobe} />
  if (panel?.kind === 'extra')
    return <EssentialForm editor={editor} source={panel.source} item={panel.item} />
  if (panel?.kind === 'delete')
    return (
      <Dialog
        title={t('trip.delete')}
        close={() => {
          if (!busy) cancel()
        }}
        className="confirm"
      >
        <div className="confirm-body">
          <p>{t('trip.deleting', { name: panel.source.name })}</p>
          {(stale || error) && (
            <p role="alert" className="problem">
              {stale ? t('trip.stale') : error}
            </p>
          )}
          <div className="form-end">
            <button type="button" className="button plain" disabled={busy} onClick={cancel}>
              {t(stale ? 'trip.latest' : 'common.cancel')}
            </button>
            <button
              type="button"
              className="button solid"
              disabled={busy || stale}
              onClick={() => void remove(panel.source)}
            >
              {t('trip.confirm')}
            </button>
          </div>
        </div>
      </Dialog>
    )
  return (
    <Dialog
      key={trip?.id ?? 'index'}
      title={t('trip.title')}
      close={close}
      className="packing-sheet"
    >
      {error && (
        <p role="alert" className="problem packing-problem">
          {error}
        </p>
      )}
      {trip ? (
        <PackingChecklist
          detail={detail}
          trip={trip}
          wardrobe={wardrobe}
          busy={busy}
          visit={visit}
          clean={clean}
          index={() => pick(undefined)}
          toggle={(next) => {
            const changed = saveTrip(wardrobe, next, trip)
            if (changed !== wardrobe) void write(changed)
          }}
          edit={(copy) => setPanel({ kind: 'form', source: trip, copy })}
          pieces={() => setPanel({ kind: 'pieces', source: trip })}
          extra={(item) => {
            returnTo.current = { id: item?.id }
            setPanel({ kind: 'extra', source: trip, item })
          }}
          remove={() => setPanel({ kind: 'delete', source: trip })}
        />
      ) : (
        <div className="packing-index">
          {current && (
            <p role="alert" className="problem">
              {t('trip.stale')}
            </p>
          )}
          <button
            className="button solid wide"
            type="button"
            disabled={busy}
            onClick={() => setPanel({ kind: 'form', copy: false })}
          >
            <Plus size={16} />
            {t('trip.new')}
          </button>
          {trips.map((item) => (
            <button
              type="button"
              className="packing-link"
              key={item.id}
              onClick={() => pick(item.id)}
            >
              <span>
                <span className="hint">{tripDates(item)}</span>
                {item.name}
              </span>
              <ChevronRight size={18} />
            </button>
          ))}
        </div>
      )}
    </Dialog>
  )
}
