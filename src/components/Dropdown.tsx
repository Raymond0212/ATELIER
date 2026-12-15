import { ChevronDown } from 'lucide-react'
import { titleCase } from '../domain/labels'

export function Dropdown<T extends string>({
  title,
  options,
  value,
  name,
  change,
}: {
  title: string
  options: readonly T[]
  value: T
  name: string
  change: (value: T) => void
}) {
  return (
    <label className="field">
      <span className="eyebrow">{title}</span>
      <span className="select-wrap">
        <select name={name} value={value} onChange={(event) => change(event.target.value as T)}>
          {options.map((option) => (
            <option key={option} value={option}>
              {titleCase(option)}
            </option>
          ))}
        </select>
        <ChevronDown size={16} />
      </span>
    </label>
  )
}
