import { ChevronDown } from 'lucide-react'
import { titleCase } from '../domain/labels'
import type { TagSet as Tags } from '../domain/organize'
import { occasions, seasons } from '../domain/types'

export function TagOptions<T extends string>({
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
            {titleCase(value)}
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
        title="Season"
        values={seasons}
        active={tags.seasons}
        toggle={(value) => change({ seasons: toggled(seasons, tags.seasons, value) })}
      />
      <TagOptions
        title="Occasion"
        values={occasions}
        active={tags.occasions}
        toggle={(value) => change({ occasions: toggled(occasions, tags.occasions, value) })}
      />
    </>
  )
}

export function PieceTags({ tags, change }: { tags: Tags; change: (tags: Tags) => void }) {
  const selected = [...(tags.seasons ?? []), ...(tags.occasions ?? [])].map(titleCase)
  return (
    <details className="piece-tags full">
      <summary>
        <span>Season &amp; occasion</span>
        <ChevronDown size={18} />
        {selected.length > 0 && <span className="hint">{selected.join(' · ')}</span>}
      </summary>
      <TagFields tags={tags} change={change} />
    </details>
  )
}
