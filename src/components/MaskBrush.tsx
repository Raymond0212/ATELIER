import { Eraser, Hand, Paintbrush, Spline, Undo2, Wand, ZoomIn, ZoomOut } from 'lucide-react'
import { type KeyboardEvent, useId, useLayoutEffect, useRef, useState } from 'react'
import type { AreaAction, Brush } from '../domain/mask'
import { outlinePoint, type Point } from '../domain/maskView'
import { t } from '../i18n'
import type { editableLayer } from '../photo/layer'
import { MaskOutline, OutlineActions, outlineHint } from './MaskOutline'
import { useMaskView } from './useMaskView'

const offsets: Record<string, [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
}

interface Props {
  layer: ReturnType<typeof editableLayer>
  path: Point[] | null
  trace: (points: Point[] | null) => void
  warning: boolean
  original: boolean
  onChange: () => void
}
export function MaskBrush({ layer, path, trace, warning, original, onChange }: Props) {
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
          ? t('brush.edges')
          : result === 'too much'
            ? t('brush.excessive')
            : result === 'unchanged'
              ? t('brush.unchanged')
              : '',
      )
      refresh()
    } catch {
      setNotice(t('brush.unreadable'))
    }
  }

  function addPoint(x: number, y: number) {
    const next = outlinePoint(x, y, width, height, view.zoom)
    if (!path || path.some((point) => point.x === next.x && point.y === next.y)) return
    setNotice('')
    trace([...path, next])
  }
  function applyOutline(action: AreaAction) {
    if (!path) return
    try {
      if (!layer.outline(path, action)) {
        setNotice(t('brush.invalidOutline'))
        return
      }
      trace(null)
      setNotice(t('brush.applied'))
      refresh()
    } catch {
      setNotice(t('brush.failed'))
    }
  }

  const { moving, setMoving, zoomed, zoom, view, pan, transform, handlers } = useMaskView({
    onPaint(phase, point) {
      if (original) return
      const [x, y] = moveTo(point.x * width, point.y * height)
      if (phase === 'hover') return
      // Wait for release so the first finger of a pinch cannot fill a region.
      if (path || fill) {
        if (phase === 'end') {
          if (path) addPoint(x, y)
          else paintArea(x, y)
        }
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
          aria-label={moving ? t('brush.pan') : t('brush.correct')}
          aria-describedby={hintId}
          style={{ width: `min(100%, calc(var(--photo-space) * ${width / height}))` }}
          {...handlers}
          onKeyDown={moveWithKeys}
          onClick={(event) => {
            if (event.detail !== 0 || moving) return
            const [x, y] = position.current
            if (path) return addPoint(x, y)
            if (fill) return paintArea(x, y)
            history.begin(brush, x, y, radius)
            history.finish()
            refresh()
          }}
        >
          <span className="brush-image" style={{ transform }}>
            <canvas ref={preview} width={width} height={height} aria-label={t('brush.preview')} />
            {!original && !!path?.length && (
              <MaskOutline path={path} width={width} height={height} zoom={view.zoom} />
            )}
            <span
              className="brush-cursor"
              ref={ring}
              aria-hidden="true"
              style={{ width: fill || path ? '10px' : `${(radius * 200) / width}%` }}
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
          {t('brush.erase')}
        </button>
        <button
          type="button"
          disabled={original}
          aria-pressed={!moving && brush === 'restore'}
          onClick={() => selectBrush('restore')}
        >
          <Paintbrush size={18} />
          {t('common.restore')}
        </button>
        <button type="button" disabled={original} onClick={zoom}>
          {zoomed ? <ZoomOut size={18} /> : <ZoomIn size={18} />}
          {t(zoomed ? 'brush.zoomOut' : 'brush.zoomIn')}
        </button>
        {zoomed && (
          <button
            type="button"
            aria-pressed={moving}
            disabled={original}
            onClick={() => (moving ? selectBrush(brush) : setMoving(true))}
          >
            <Hand size={18} /> {t('brush.move')}
          </button>
        )}
        <button
          type="button"
          disabled={(!canUndo && !path?.length) || original}
          aria-description={path?.length ? t('brush.undoPoint') : undefined}
          onClick={() => {
            setNotice('')
            if (path?.length) return trace(path.slice(0, -1))
            history.undo()
            refresh()
          }}
        >
          <Undo2 size={18} />
          {t('common.undo')}
        </button>
      </div>
      {path ? (
        <OutlineActions
          brush={brush}
          disabled={original}
          ready={path.length >= 3}
          apply={applyOutline}
          cancel={() => {
            trace(null)
            setNotice('')
          }}
        />
      ) : (
        <div className="brush-settings">
          <label className="brush-size">
            <span className="brush-label">{fill ? t('brush.range') : t('brush.size')}</span>
            <span className="brush-value" aria-hidden="true">
              {fill ? range : size}%
            </span>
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
            {t('brush.byColor')}
          </button>
          <button
            type="button"
            disabled={original}
            className="by-color"
            onClick={() => {
              selectBrush(brush)
              setFill(false)
              trace([])
            }}
          >
            <Spline size={16} /> {t('brush.outline')}
          </button>
        </div>
      )}
      <p className="hint" id={hintId} role="status">
        {original
          ? t('brush.original')
          : moving
            ? t('brush.panHint')
            : notice ||
              (path
                ? outlineHint(path.length, brush)
                : fill
                  ? t('brush.colorHint', {
                      action:
                        brush === 'erase'
                          ? t('brush.erase').toLowerCase()
                          : t('common.restore').toLowerCase(),
                    })
                  : brush === 'restore'
                    ? t('brush.restoreHint')
                    : warning
                      ? t('brush.check')
                      : t('brush.edgesHint'))}
        <span className="sr-only">
          {' '}
          {moving ? t('brush.shift') : path ? t('brush.outlineKeys') : t('brush.paintKeys')}
        </span>
      </p>
    </>
  )
}
