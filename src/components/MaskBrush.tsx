import { Eraser, Hand, Paintbrush, Undo2, Wand, ZoomIn, ZoomOut } from 'lucide-react'
import { type KeyboardEvent, useId, useLayoutEffect, useRef, useState } from 'react'
import type { Brush } from '../domain/mask'
import type { editableLayer } from '../photo/layer'

import { useMaskView } from './useMaskView'

const offsets: Record<string, [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
}

interface Props {
  layer: ReturnType<typeof editableLayer>
  warning: boolean
  original: boolean
  onChange: () => void
}
export function MaskBrush({ layer, warning, original, onChange }: Props) {
  const { history, draw } = layer
  const { width, height } = history
  const [brush, setBrush] = useState<Brush>('erase')
  const mode = original ? 'original' : brush
  const [size, setSize] = useState(10)
  const [fill, setFill] = useState(false)
  const [range, setRange] = useState(14)
  const [notice, setNotice] = useState('')
  const [canUndo, setCanUndo] = useState(false)
  const radius = (size * Math.min(width, height)) / 200
  const preview = useRef<HTMLCanvasElement>(null)
  const ring = useRef<HTMLSpanElement>(null)
  const position = useRef([width / 2, height / 2])
  const paintFrame = useRef(0)
  const hintId = useId()

  useLayoutEffect(() => {
    if (preview.current) draw(preview.current, mode)
    return () => {
      cancelAnimationFrame(paintFrame.current)
      paintFrame.current = 0
    }
  }, [mode, draw])

  function refresh() {
    onChange()
    setCanUndo(history.canUndo)
    if (paintFrame.current) return
    paintFrame.current = requestAnimationFrame(() => {
      paintFrame.current = 0
      if (preview.current) draw(preview.current, mode)
    })
  }

  function moveTo(x: number, y: number) {
    const u = Math.max(0, Math.min(x, width - 1))
    const v = Math.max(0, Math.min(y, height - 1))
    position.current = [u, v]
    if (ring.current) {
      ring.current.style.left = `${(u * 100) / width}%`
      ring.current.style.top = `${(v * 100) / height}%`
    }
    return [u, v]
  }

  function paintArea(x: number, y: number) {
    try {
      const result = history.byColor(brush, x, y, range, layer.sourcePixels())
      setNotice(
        result === 'background'
          ? 'This reaches all four edges. Lower the range or switch off By color to brush the area.'
          : result === 'too much'
            ? 'This would erase almost everything. Try a smaller range or use the brush.'
            : result === 'unchanged'
              ? 'No change here. Try another point or increase the color range.'
              : '',
      )
      refresh()
    } catch {
      setNotice('Couldn’t read this area. Switch off By color to use the brush.')
    }
  }

  const { moving, setMoving, zoomed, zoom, view, pan, transform, handlers } = useMaskView({
    onPaint(phase, point) {
      if (original) return
      const [x, y] = moveTo(point.x * width, point.y * height)
      if (phase === 'hover') return
      // Wait for release so the first finger of a pinch cannot fill a region.
      if (fill) {
        if (phase === 'end') paintArea(x, y)
        return
      }
      if (phase === 'begin') history.begin(brush, x, y, radius)
      else {
        history.extend(x, y)
        if (phase === 'end') history.finish()
      }
      refresh()
    },
    onCancel() {
      history.cancel()
      refresh()
    },
  })

  function moveWithKeys(event: KeyboardEvent<HTMLButtonElement>) {
    const delta = offsets[event.key]
    if (!delta) return
    event.preventDefault()
    if (moving) {
      const step = event.shiftKey ? 0.5 : 0.12
      pan(delta[0] * step, delta[1] * step)
      return
    }
    const step = event.shiftKey ? 10 : 1
    const [x, y] = position.current
    const [u, v] = moveTo(x + delta[0] * step, y + delta[1] * step)
    if (zoomed) {
      const left = (u / width - view.x) * view.zoom
      const top = (v / height - view.y) * view.zoom
      if (left < 0 || left > 1 || top < 0 || top > 1) pan(left - 0.5, top - 0.5)
    }
  }

  function selectBrush(next: Brush) {
    setMoving(false)
    setNotice('')
    setBrush(next)
    if (moving) moveTo((view.x + 0.5 / view.zoom) * width, (view.y + 0.5 / view.zoom) * height)
  }

  return (
    <>
      <div className="photo-mat">
        <button
          type="button"
          className="photo-stage brush-pad"
          disabled={original}
          data-moving={moving}
          aria-label={moving ? 'Move enlarged photo' : 'Correct cutout'}
          aria-describedby={hintId}
          style={{ width: `min(100%, calc(var(--photo-space) * ${width / height}))` }}
          {...handlers}
          onKeyDown={moveWithKeys}
          onClick={(event) => {
            if (event.detail !== 0 || moving) return
            const [x, y] = position.current
            if (fill) return paintArea(x, y)
            history.begin(brush, x, y, radius)
            history.finish()
            refresh()
          }}
        >
          <span className="brush-image" style={{ transform }}>
            <canvas ref={preview} width={width} height={height} aria-label="Cutout preview" />
            <span
              className="brush-cursor"
              ref={ring}
              aria-hidden="true"
              style={{ width: fill ? '10px' : `${(radius * 200) / width}%` }}
            />
          </span>
        </button>
      </div>
      <div className="photo-tools brush-tools" data-zoomed={zoomed}>
        <button
          type="button"
          disabled={original}
          aria-pressed={!moving && brush === 'erase'}
          onClick={() => selectBrush('erase')}
        >
          <Eraser size={18} />
          Erase
        </button>
        <button
          type="button"
          disabled={original}
          aria-pressed={!moving && brush === 'restore'}
          onClick={() => selectBrush('restore')}
        >
          <Paintbrush size={18} />
          Restore
        </button>
        <button
          type="button"
          disabled={original}
          aria-label={zoomed ? 'Zoom out' : 'Zoom in'}
          onClick={zoom}
        >
          {zoomed ? <ZoomOut size={18} /> : <ZoomIn size={18} />}
          {zoomed ? 'Zoom out' : 'Zoom'}
        </button>
        {zoomed && (
          <button
            type="button"
            aria-pressed={moving}
            disabled={original}
            onClick={() => (moving ? selectBrush(brush) : setMoving(true))}
          >
            <Hand size={18} /> Move
          </button>
        )}
        <button
          type="button"
          disabled={!canUndo || original}
          onClick={() => {
            setNotice('')
            history.undo()
            refresh()
          }}
        >
          <Undo2 size={18} />
          Undo
        </button>
      </div>
      <div className="brush-settings">
        <label className="brush-size">
          {fill ? 'Color range' : 'Brush size'}{' '}
          <span aria-hidden="true">{fill ? range : size}%</span>
          <input
            type="range"
            disabled={original}
            min="1"
            max="40"
            value={fill ? range : size}
            onChange={(e) => {
              setNotice('')
              const next = Number(e.target.value)
              if (fill) setRange(next)
              else setSize(next)
            }}
          />
        </label>
        <button
          className="by-color"
          type="button"
          disabled={original}
          aria-pressed={fill}
          onClick={() => {
            selectBrush(brush)
            setFill(!fill)
          }}
        >
          <Wand size={16} />
          By color
        </button>
      </div>
      <p className="hint" id={hintId} role="status">
        {original
          ? 'This is your photo before removal. Switch to Cutout to adjust the edges.'
          : moving
            ? 'Drag or use the arrow keys to move. Select Erase or Restore to brush the details.'
            : notice ||
              (fill
                ? `Tap to ${brush} a connected area of similar color. Lower the range for finer edges.`
                : brush === 'restore'
                  ? 'Brush over the faint original to bring fabric back.'
                  : warning
                    ? 'Some fabric may be missing. Compare with Original, then restore it or keep the background.'
                    : 'Check straps, sleeves and hems. Pinch to zoom or use the zoom button.')}
        <span className="sr-only">
          {' '}
          {moving
            ? 'Use Shift for larger movements.'
            : 'Move with arrow keys, hold Shift for larger steps and press Space to paint.'}
        </span>
      </p>
    </>
  )
}
