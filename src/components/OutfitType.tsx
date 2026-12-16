import { LockKeyhole } from 'lucide-react'
import { term } from '../domain/labels'
import { conflicts } from '../domain/outfit'
import type { Selection } from '../domain/types'
import { t } from '../i18n'

export function OutfitType({
  selection: { outfit, locks },
  change,
  notify,
}: {
  selection: Pick<Selection, 'outfit' | 'locks'>
  change: (dress: boolean) => void
  notify?: (explanation: () => string) => void
}) {
  return (
    <fieldset className="silhouette" aria-label={t('look.type')}>
      {[false, true].map((dress) => {
        const active = Boolean(outfit.dress) === dress
        const blocking = locks.find((slot) => conflicts(slot, dress ? 'dress' : 'top'))
        const explanation = blocking
          ? () => t('look.blocked', { category: term(blocking) })
          : undefined
        const description = explanation?.()
        return (
          <button
            className="eyebrow"
            type="button"
            key={String(dress)}
            aria-pressed={active}
            aria-disabled={!!blocking}
            aria-description={description}
            title={description}
            onClick={() => (explanation ? notify?.(explanation) : !active && change(dress))}
          >
            {blocking && <LockKeyhole aria-hidden="true" size={12} />}
            {dress ? t('category.dress') : t('look.separates')}
          </button>
        )
      })}
    </fieldset>
  )
}
