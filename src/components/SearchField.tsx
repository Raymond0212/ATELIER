import { Search, X } from 'lucide-react'
import { useRef } from 'react'
import { t } from '../i18n'

export function SearchField({
  label,
  query,
  change,
}: {
  label: string
  query: string
  change: (query: string) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="search">
      <Search aria-hidden="true" size={17} />
      <input
        ref={input}
        type="search"
        aria-label={label}
        placeholder={label}
        value={query}
        onChange={(e) => change(e.target.value)}
      />
      {query && (
        <button
          type="button"
          className="icon-button"
          aria-label={t('saved.clear')}
          onClick={() => {
            change('')
            input.current?.focus()
          }}
        >
          <X size={16} />
        </button>
      )}
    </div>
  )
}
