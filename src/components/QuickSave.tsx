import { Pencil } from 'lucide-react'
import { colorInfo } from '../domain/color'
import { categoryLabel, labelFor } from '../domain/labels'
import type { Category } from '../domain/types'
import { t } from '../i18n'
import { PieceSwatches } from './PieceSwatches'

// Small line drawings for the categories. Keep the garment names
// visible because silhouettes alone cannot distinguish every category.
const outlines: Record<Category, string> = {
  top: 'M9 4Q12 9 15 4L19 5L23 10L19 13L17.5 11V21H6.5V11L5 13L1 10L5 5Z',
  bottom: 'M6.5 3H17.5L20 21H14L12 10L10 21H4ZM6.3 5.5H17.7M12 5.5V8',
  dress: 'M8 3H10Q12 8 14 3H16L15 10Q19 15 20 20Q12 23 4 20Q5 15 9 10ZM9 10H15',
  shoes: 'M2 9L5 10Q8 11 10 6L15 12L20 13Q23 14 22 18H2ZM2 15.5H22M10 11L12 9M12.5 13L14 11',
  outerwear:
    'M9 3H15L20 6L22 17L18 18L17 11V21H7V11L6 18L2 17L4 6ZM9 3L12 10L15 3M12 10V21M9 4L7 8L12 12L17 8L15 4',
  hat: 'M5 14L7 6Q8 4 12 6Q16 4 17 6L19 14M5.5 12Q12 14 18.5 12M5 14Q-2 16 4 18Q12 20 20 18Q26 16 19 14Q12 16 5 14Z',
}
const order = ['top', 'bottom', 'dress', 'outerwear', 'shoes', 'hat'] as const

export function QuickSave({
  colors,
  original,
  edit,
  busy,
  save,
}: {
  colors: string[]
  original: boolean
  edit: () => void
  busy: boolean
  save: (category: Category) => void
}) {
  return (
    <fieldset className="quick-save" aria-label={t('quick.title')} disabled={busy}>
      <div className="between">
        <span className="eyebrow">{t('quick.as')}</span>
        <PhotoColorButton original={original} colors={colors} edit={edit} />
      </div>
      <div className="quick-categories">
        {order.map((category) => (
          <button
            key={category}
            type="button"
            disabled={original}
            aria-label={t('quick.save', { category: categoryLabel(category) })}
            onClick={() => save(category)}
          >
            <svg
              width="23"
              height="23"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.3"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d={outlines[category]} />
            </svg>
            {categoryLabel(category)}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

export function PhotoColorButton({
  disabled,
  colors,
  original,
  edit,
}: {
  colors: string[]
  original: boolean
  edit: () => void
  disabled?: boolean
}) {
  const [main, accent] = colors.map((hex) => labelFor(colorInfo(hex).name))
  const label = !accent
    ? main
    : main === accent
      ? t('quick.tones', { color: main })
      : `${main} · ${accent}`
  return (
    <button
      type="button"
      className="suggested-shades"
      data-return={original}
      disabled={disabled}
      aria-label={original ? t('quick.preview') : t('quick.edit', { label })}
      onClick={edit}
    >
      {original ? (
        t('quick.preview')
      ) : (
        <>
          <PieceSwatches colors={colors} />
          {label}
          <Pencil size={13} />
        </>
      )}
    </button>
  )
}
