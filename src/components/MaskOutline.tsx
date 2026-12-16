import { X } from 'lucide-react'
import type { AreaAction, Brush } from '../domain/mask'
import type { Point } from '../domain/maskView'
import { t } from '../i18n'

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
      <button type="button" aria-label={t('outline.cancel')} disabled={disabled} onClick={cancel}>
        <X size={15} /> {t('common.cancel')}
      </button>
      {brush === 'erase' && (
        <button type="button" disabled={disabled || !ready} onClick={() => apply('keep')}>
          {t('outline.keep')}
        </button>
      )}
      <button type="button" disabled={disabled || !ready} onClick={() => apply(brush)}>
        {brush === 'erase' ? t('outline.erase') : t('outline.restore')}
      </button>
    </div>
  )
}

export function outlineHint(count: number, brush: Brush) {
  if (count < 3) return count === 0 ? t('outline.start') : t('outline.add', { count: 3 - count })
  return brush === 'erase' ? t('outline.eraseHint', { count }) : t('outline.restoreHint', { count })
}
