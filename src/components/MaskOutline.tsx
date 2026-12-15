import { X } from 'lucide-react'
import type { AreaAction, Brush } from '../domain/mask'
import type { Point } from '../domain/maskView'

export function MaskOutline({
  path,
  width,
  height,
  zoom,
}: {
  path: Point[]
  width: number
  height: number
  zoom: number
}) {
  const points = path.map(({ x, y }) => `${x},${y}`).join(' ')
  const radius = (Math.min(width, height) * 0.014) / zoom
  return (
    <svg className="trace" aria-hidden="true" viewBox={`0 0 ${width} ${height}`}>
      <polygon
        points={points}
        fillRule="evenodd"
        fill="rgba(255,255,255,0.17)"
        stroke="#151515"
        strokeWidth={3}
        vectorEffect="non-scaling-stroke"
      />
      <polygon
        points={points}
        fill="none"
        stroke="white"
        strokeWidth={1.5}
        strokeDasharray="5 3"
        vectorEffect="non-scaling-stroke"
      />
      {path.map(({ x, y }) => (
        <circle
          key={`${x}:${y}`}
          cx={x}
          cy={y}
          r={radius}
          stroke="#151515"
          strokeWidth={1.4}
          fill="white"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  )
}

export function OutlineActions({
  brush,
  disabled,
  ready,
  cancel,
  apply,
}: {
  brush: Brush
  disabled: boolean
  ready: boolean
  cancel: () => void
  apply: (action: AreaAction) => void
}) {
  return (
    <div className="outline-actions">
      <button type="button" aria-label="Cancel outline" disabled={disabled} onClick={cancel}>
        <X size={15} /> Cancel
      </button>
      {brush === 'erase' && (
        <button type="button" disabled={disabled || !ready} onClick={() => apply('keep')}>
          Keep inside
        </button>
      )}
      <button type="button" disabled={disabled || !ready} onClick={() => apply(brush)}>
        {brush === 'erase' ? 'Erase inside' : 'Restore inside'}
      </button>
    </div>
  )
}

export function outlineHint(count: number, brush: Brush) {
  if (count < 3)
    return `Tap around the area to outline it. Add at least ${3 - count} ${count === 0 ? 'points' : count === 2 ? 'more point' : 'more points'}.`
  return brush === 'erase'
    ? `${count} points. Erase inside removes the outlined area. Keep inside removes the rest.`
    : `${count} points. Restore inside brings back the original photo within the outline.`
}
