import { ChevronDown } from 'lucide-react'
import { labelFor, type Term } from '../domain/labels'
import type { TagSet as Tags } from '../domain/organize'
import { occasions, seasons } from '../domain/types'
import { t } from '../i18n'

export function TagOptions<T extends Term>({
  title,
  values,
  active,
  toggle,
}: {
  title: string
  values: readonly T[]
  active?: T[]
  toggle: (value: T) => void
}) {
  return (
    <fieldset className="tag-options">
      <legend className="eyebrow">{title}</legend>
      <div className="tag-row">
        {values.map((value) => (
          <button
            type="button"
            key={value}
            aria-pressed={!!active?.includes(value)}
            onClick={() => toggle(value)}
          >
            {labelFor(value)}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

function toggled<T>(values: readonly T[], current: T[] | undefined, value: T) {
  const result = values.filter((tag) =>
    tag === value ? !current?.includes(tag) : current?.includes(tag),
  )
  return result.length ? result : undefined
}

export function TagFields({ tags, change }: { tags: Tags; change: (tags: Tags) => void }) {
  return (
    <>
      <TagOptions
        title={t('tags.season')}
        values={seasons}
        active={tags.seasons}
        toggle={(value) => change({ seasons: toggled(seasons, tags.seasons, value) })}
      />
      <TagOptions
        title={t('tags.occasion')}
        values={occasions}
        active={tags.occasions}
        toggle={(value) => change({ occasions: toggled(occasions, tags.occasions, value) })}
      />
    </>
  )
}

export function PieceTags({ tags, change }: { tags: Tags; change: (tags: Tags) => void }) {
  const selected = [...(tags.seasons ?? []), ...(tags.occasions ?? [])].map(labelFor)
  return (
    <details className="piece-tags full">
      <summary>
        <span>{t('tags.title')}</span>
        <ChevronDown size={18} />
        {selected.length > 0 && <span className="hint">{selected.join(' · ')}</span>}
      </summary>
      <TagFields tags={tags} change={change} />
    </details>
  )
}
