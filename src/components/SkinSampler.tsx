import { Undo2 } from 'lucide-react'
import { type KeyboardEvent, type PointerEvent, useLayoutEffect, useRef, useState } from 'react'
import { skinLabel } from '../domain/draping'
import { closestReference, combinePatches, type Patch, readPatch } from '../domain/skinSample'
import { t } from '../i18n'
import { SampleLoupe } from './SampleLoupe'
import { useRaster } from './useRaster'

interface Point {
  x: number
  y: number
}
interface Mark extends Point {
  patch: Patch
  key: number
}
interface Props {
  file: File
  cancel: () => void
  select: (hex: string, portrait?: HTMLCanvasElement) => void
}
const clamp = (value: number) => Math.max(0, Math.min(1, value))
const directions: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

// Keep a small in-memory preview for comparing two colored backgrounds.
// The decoded photo and temporary URL are released by useRaster on exit.
function thumbnail(source: HTMLCanvasElement) {
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 360 / Math.max(source.width, source.height))
  canvas.width = Math.max(1, Math.round(source.width * scale))
  canvas.height = Math.max(1, Math.round(source.height * scale))
  const context = canvas.getContext('2d')
  if (!context) return undefined
  context.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas
}

function at(source: HTMLCanvasElement, point: Point) {
  const { width, height } = source
  const context = source.getContext('2d')
  if (!context) return null
  const x = Math.round(point.x * (width - 1))
  const y = Math.round(point.y * (height - 1))
  function patch(fraction: number) {
    const r = Math.max(1, Math.round(Math.min(width, height) * fraction))
    const left = Math.max(0, x - r),
      top = Math.max(0, y - r)
    return context?.getImageData(
      left,
      top,
      Math.min(width, x + r + 1) - left,
      Math.min(height, y + r + 1) - top,
    ).data
  }
  const center = patch(0.014)
  return center ? readPatch(center, patch(0.075)) : null
}

export function SkinSampler({ file, cancel, select }: Props) {
  const [error, setError] = useState('')
  const source = useRaster(file, setError)
  const ref = useRef<HTMLCanvasElement>(null)
  const sequence = useRef(0)
  const [cursor, move] = useState<Point>()
  const [marks, mark] = useState<Mark[]>([])
  const result = marks.length ? combinePatches(marks.map((m) => m.patch)) : null
  const nearest = result?.quality === 'clear' ? closestReference(result.hex) : null
  useLayoutEffect(() => {
    const canvas = ref.current
    if (!source || !canvas) return
    canvas.width = source.width
    canvas.height = source.height
    canvas.getContext('2d')?.drawImage(source, 0, 0)
    return () => {
      canvas.width = canvas.height = 0
    }
  }, [source])
  function pointAt(event: PointerEvent<HTMLButtonElement>) {
    const target = event.currentTarget
    if (!event.isPrimary) return
    if (event.type === 'pointerdown') {
      if (event.button !== 0) return
      target.setPointerCapture(event.pointerId)
    } else if (!target.hasPointerCapture(event.pointerId)) return
    const rect = target.getBoundingClientRect()
    const point = {
      x: clamp((event.clientX - rect.left) / rect.width),
      y: clamp((event.clientY - rect.top) / rect.height),
    }
    if (event.type === 'pointerup') sample(point)
    else move(point)
  }
  function sample(point: Point) {
    if (!source) return
    move(undefined)
    const patch = at(source, point)
    if (!patch) {
      setError(t('skin.opaque'))
      return
    }
    setError('')
    mark([...marks.slice(-2), { ...point, patch, key: sequence.current++ }])
  }
  function adjust(event: KeyboardEvent<HTMLButtonElement>) {
    const delta = directions[event.key]
    if (!source || !delta) return
    event.preventDefault()
    const start = cursor ?? marks.at(-1) ?? { x: 0.5, y: 0.5 }
    const step = event.shiftKey ? 20 : 3
    move({
      x: clamp(start.x + (delta[0] * step) / source.width),
      y: clamp(start.y + (delta[1] * step) / source.height),
    })
  }
  return (
    <div className="photo-review sampler skin-sampler">
      {source ? (
        <>
          <p className="hint" id="sample-skin-help">
            {t('skin.sampleTip')}
            <span className="sr-only"> {t('skin.keys')}</span>
          </p>
          <div className="photo-mat with-loupe">
            <button
              className="photo-stage"
              type="button"
              aria-label={t('skin.sample')}
              aria-describedby="sample-skin-help"
              style={{
                width: `min(100%, calc(var(--photo-space) * ${source.width / source.height}))`,
              }}
              onPointerDown={pointAt}
              onPointerMove={pointAt}
              onPointerUp={pointAt}
              onPointerCancel={() => move(undefined)}
              onClick={(event) => {
                if (event.detail === 0) sample(cursor ?? { x: 0.5, y: 0.5 })
              }}
              onKeyDown={adjust}
            >
              <canvas ref={ref} />
              {marks.map(({ x, y, key, patch }) => (
                <span
                  aria-hidden="true"
                  key={key}
                  className="sample-target mark"
                  style={{ left: `${x * 100}%`, top: `${y * 100}%`, backgroundColor: patch.hex }}
                />
              ))}
              {cursor && (
                <span
                  className="sample-target"
                  style={{ left: `${cursor.x * 100}%`, top: `${cursor.y * 100}%` }}
                />
              )}
            </button>
            {cursor && <SampleLoupe area source={source} {...cursor} />}
          </div>
          <div className="between sample-line">
            <div className="sample-result" role="status">
              {result ? (
                <>
                  <i className="color-chip" style={{ backgroundColor: result.hex }} />
                  <span>{result.hex.toUpperCase()}</span>
                  <span> · {marks.length}/3</span>
                </>
              ) : (
                t('skin.tap')
              )}
            </div>
            <button
              type="button"
              className="icon-button"
              aria-label={t('skin.undo')}
              onClick={() => {
                mark(marks.slice(0, -1))
                setError('')
              }}
              disabled={!marks.length}
            >
              <Undo2 size={18} />
            </button>
          </div>
          {nearest && result && (
            <p className="nearest-skin">
              <strong>{skinLabel(result.hex)}</strong> {t('skin.nearest', { label: nearest.label })}
            </p>
          )}
          {result?.quality === 'surroundings' && (
            <p className="sample-warning" role="status">
              {t('skin.surroundings')}
            </p>
          )}
          {result?.quality === 'uneven' && (
            <p className="sample-warning" role="status">
              {t('skin.uneven')}
            </p>
          )}
          {result?.quality === 'clipped' && (
            <p className="sample-warning" role="status">
              {t('skin.clipped')}
            </p>
          )}
        </>
      ) : (
        !error && (
          <div className="preparing" role="status">
            {t('photo.preparing')}
          </div>
        )
      )}
      {error && (
        <p role="alert" className="problem">
          {error}
        </p>
      )}
      <div className="form-end">
        <button type="button" className="button plain" onClick={cancel}>
          {source ? t('common.back') : t('photo.another')}
        </button>
        {source && (
          <button
            type="button"
            className="button solid"
            onClick={() => result && select(result.hex, thumbnail(source))}
            disabled={!result}
          >
            {t('skin.use')}
          </button>
        )}
      </div>
    </div>
  )
}
