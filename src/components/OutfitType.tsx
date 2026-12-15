import { LockKeyhole } from 'lucide-react'
import { conflicts } from '../domain/outfit'
import type { Selection } from '../domain/types'

export function OutfitType({
  selection: { outfit, locks },
  change,
  notify,
}: {
  selection: Pick<Selection, 'outfit' | 'locks'>
  change: (dress: boolean) => void
  notify?: (explanation: string) => void
}) {
  return (
    <fieldset className="silhouette" aria-label="Outfit type">
      {[false, true].map((dress) => {
        const active = Boolean(outfit.dress) === dress
        const blocking = locks.find((slot) => conflicts(slot, dress ? 'dress' : 'top'))
        const explanation = blocking ? `Unlock your ${blocking} to switch looks` : undefined
        return (
          <button
            className="eyebrow"
            type="button"
            key={String(dress)}
            aria-pressed={active}
            aria-disabled={!!blocking}
            aria-description={explanation}
            title={explanation}
            onClick={() => (explanation ? notify?.(explanation) : !active && change(dress))}
          >
            {blocking && <LockKeyhole aria-hidden="true" size={12} />}
            {dress ? 'Dress' : 'Top + Bottom'}
          </button>
        )
      })}
    </fieldset>
  )
}
