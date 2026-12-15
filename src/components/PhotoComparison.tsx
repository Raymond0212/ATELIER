interface Props {
  original: boolean
  toggle: (show: boolean) => void
  label?: string
}

export function PhotoComparison({ original, toggle, label = 'Preview' }: Props) {
  return (
    <div className="review-comparison">
      <button
        type="button"
        className="eyebrow"
        aria-pressed={original}
        onClick={() => toggle(true)}
      >
        Original
      </button>
      <button
        type="button"
        className="eyebrow"
        aria-pressed={!original}
        onClick={() => toggle(false)}
      >
        {label}
      </button>
    </div>
  )
}
