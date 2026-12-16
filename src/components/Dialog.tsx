import { X } from 'lucide-react'
import {
  type PointerEvent,
  type PropsWithChildren,
  type ReactNode,
  useId,
  useLayoutEffect,
  useRef,
} from 'react'
import { t } from '../i18n'
import { useSheetHistory } from './navigation'

type Props = PropsWithChildren<{
  title: string
  close: () => void
  className?: string
  action?: ReactNode
}>

type Pointer = PointerEvent<HTMLDialogElement>

function backdrop(event: Pointer) {
  if (event.target !== event.currentTarget) return false
  const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect()
  const { clientX: x, clientY: y } = event
  return x < left || x > right || y < top || y > bottom
}

// Keep the body scrollable. Only the header can initiate a downward pull,
// and crossing the backdrop when selecting text never dismisses the sheet.
function useSheetGesture(close: () => void) {
  const start = useRef<{ id: number; x: number; y: number; time: number; pull: boolean } | null>(
    null,
  )
  function reset(event: Pointer) {
    start.current = null
    event.currentTarget.removeAttribute('data-pulling')
    event.currentTarget.style.removeProperty('--pull')
  }
  return {
    onPointerDown(event: Pointer) {
      if (!event.isPrimary || event.button !== 0) return reset(event)
      const target = event.target as Element
      const pull =
        !!target.closest('.sheet-head') &&
        !target.closest('button') &&
        matchMedia('(max-width: 579px)').matches
      if (!pull && !backdrop(event)) return
      start.current = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        time: event.timeStamp,
        pull,
      }
      event.currentTarget.setPointerCapture(event.pointerId)
    },
    onPointerMove(event: Pointer) {
      const origin = start.current
      if (!origin || event.pointerId !== origin.id) return
      const dy = event.clientY - origin.y
      if (origin.pull) {
        event.currentTarget.dataset.pulling = 'true'
        event.currentTarget.style.setProperty('--pull', `${Math.max(0, dy)}px`)
      } else if (Math.hypot(event.clientX - origin.x, dy) > 9) reset(event)
    },
    onPointerUp(event: Pointer) {
      const origin = start.current
      if (!origin || event.pointerId !== origin.id) return
      reset(event)
      const dy = event.clientY - origin.y
      if (origin.pull) {
        const speed = dy / Math.max(1, event.timeStamp - origin.time)
        if (dy > 88 || (dy > 42 && speed > 0.55)) close()
      } else if (Math.hypot(event.clientX - origin.x, dy) <= 9 && backdrop(event)) close()
    },
    onPointerCancel: reset,
    onLostPointerCapture: reset,
  }
}

export function Dialog({ title, close, children, className = '', action }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const label = useId()
  const gesture = useSheetGesture(close)
  useSheetHistory(close)
  useLayoutEffect(() => {
    const el = ref.current
    el?.showModal()
    return () => el?.close()
  }, [])
  return (
    <dialog
      className={`sheet ${className}`}
      ref={ref}
      aria-labelledby={label}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      {...gesture}
    >
      <div className="sheet-head">
        <h2 id={label}>{title}</h2>
        {action}
        <button
          type="button"
          className="icon-button"
          aria-label={t('common.close')}
          onClick={close}
        >
          <X />
        </button>
      </div>
      {children}
    </dialog>
  )
}

export function DiscardChanges({ resume, discard }: { resume: () => void; discard: () => void }) {
  return (
    <Dialog title={t('dialog.discardTitle')} close={resume} className="confirm">
      <div className="confirm-body">
        <p>{t('dialog.unsaved')}</p>
        <div className="form-end">
          <button type="button" className="button plain" onClick={resume}>
            {t('dialog.keepEditing')}
          </button>
          <button type="button" className="button solid" onClick={discard}>
            {t('dialog.discard')}
          </button>
        </div>
      </div>
    </Dialog>
  )
}
