import { t } from '../i18n'
import { validColor } from './color'
import { availableFabrics } from './colorCard'
import {
  colorRelation,
  describe as describePair,
  type PaletteChoice,
  relationshipNames,
} from './harmony'
import { conflicts, optionalRow, rowsFor } from './outfit'
import { fabricScore } from './palette'
import type { Category, Wardrobe } from './types'
import { samples, shadeOf, swatches } from './wheel'

const roles = ['top', 'dress', 'outerwear', 'hat'] as const
export type SampleSlot = (typeof roles)[number]

export function sampleSlots({ locks }: Wardrobe) {
  return roles.filter((role) => !locks.some((slot) => slot === role || conflicts(role, slot)))
}

// Preview one wearable companion at a time. No style or season is assumed
// for an unowned swatch, so this compares color and never scores an outfit.
function companions(state: Wardrobe, role: SampleSlot) {
  const { outfit } = state
  const slots: readonly Category[] =
    role === 'hat' || role === 'outerwear'
      ? rowsFor(outfit)
      : role === 'dress'
        ? ['hat', 'outerwear', 'shoes']
        : ['hat', 'outerwear', 'bottom', 'shoes']
  return slots
    .filter((slot) => slot !== role && (!optionalRow(slot) || outfit[slot]))
    .flatMap((slot) => availableFabrics(state, slot))
}

export function pairingRoles(state: Wardrobe) {
  return sampleSlots(state).filter((role) => companions(state, role).length > 0)
}

export function fabricPairs(state: Wardrobe, hex: string, role: SampleSlot, mode: PaletteChoice) {
  if (!validColor(hex) || !sampleSlots(state).includes(role)) return []
  const first = { shade: shadeOf(hex), accent: false }
  return companions(state, role)
    .map((piece) => {
      const ranked = samples([piece])
        .map((second) => {
          const relation = colorRelation(first, second, mode)
          return { second, kind: relation?.kind ?? 'mixed', rank: relation?.rank ?? 0 }
        })
        .sort((a, b) => b.rank - a.rank)
      const { second, kind } = ranked[0]
      return {
        piece,
        kind,
        accent: second.accent,
        // Rankings can be reused while switching languages. Translate only
        // the pairing being displayed, when it is read.
        get title() {
          return t(relationshipNames[kind])
        },
        get detail() {
          return describePair({ kind, first, second })
        },
        score: fabricScore([first.shade], swatches(piece), mode),
      }
    })
    .sort((a, b) => b.score - a.score)
}
