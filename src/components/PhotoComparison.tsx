import type { ReactNode } from 'react'
import { t } from '../i18n'

interface Props {
  original: boolean
  toggle: (show: boolean) => void
  label?: string
  children?: ReactNode
  disabled?: boolean
}

export function PhotoComparison({
  original,
  toggle,
  label = t('common.preview'),
  children,
  disabled,
}: Props) {
  return (
    <div className="review-comparison">
      <button
        type="button"
        className="eyebrow"
        disabled={disabled}
        aria-pressed={original}
        onClick={() => toggle(true)}
      >
        {t('photo.original')}
      </button>
      <button
        type="button"
        className="eyebrow"
        disabled={disabled}
        aria-pressed={!original}
        onClick={() => toggle(false)}
      >
        {label}
      </button>
      {children}
    </div>
  )
}
