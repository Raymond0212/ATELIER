import { type KeyboardEvent, type PointerEvent, useRef } from 'react'
import { adjustCrop, type Crop, type Handle } from '../domain/framing'
import { t } from '../i18n'

const labels = {
  move: 'crop.move',
  nw: 'crop.topLeft',
  ne: 'crop.topRight',
  sw: 'crop.bottomLeft',
  se: 'crop.bottomRight',
} as const satisfies Record<Handle, string>
const keys: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

type Start = { id: number; handle: Handle; x: number; y: number; bounds: DOMRect; crop: Crop }

export function CropBox({ crop, change }: { crop: Crop; change: (crop: Crop) => void }) {
  const start = useRef<Start | null>(null)
  function down(event: PointerEvent<HTMLButtonElement>, handle: Handle) {
    if (!event.isPrimary || event.button !== 0) return
    const bounds = event.currentTarget.closest('.photo-stage')?.getBoundingClientRect()
    if (!bounds) return
    start.current = {
      handle,
      bounds,
      crop,
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  function move(event: PointerEvent) {
    const s = start.current
    if (!s || event.pointerId !== s.id) return
    change(
      adjustCrop(
        s.crop,
        s.handle,
        (event.clientX - s.x) / s.bounds.width,
        (event.clientY - s.y) / s.bounds.height,
      ),
    )
  }
  function reset() {
    start.current = null
  }
  function key(event: KeyboardEvent, handle: Handle) {
    const delta = keys[event.key]
    if (!delta) return
    event.preventDefault()
    const step = event.shiftKey ? 0.08 : 0.02
    change(adjustCrop(crop, handle, delta[0] * step, delta[1] * step))
  }
  return (
    <div
      className="crop-box"
      style={{
        left: `${crop.x * 100}%`,
        top: `${crop.y * 100}%`,
        width: `${crop.w * 100}%`,
        height: `${crop.h * 100}%`,
      }}
    >
      {(Object.keys(labels) as Handle[]).map((handle) => (
        <button
          key={handle}
          type="button"
          className={`crop-handle ${handle}`}
          aria-label={t(labels[handle])}
          title={t(labels[handle])}
          onPointerDown={(event) => down(event, handle)}
          onPointerMove={move}
          onPointerUp={reset}
          onLostPointerCapture={reset}
          onPointerCancel={reset}
          onKeyDown={(event) => key(event, handle)}
        />
      ))}
    </div>
  )
}
