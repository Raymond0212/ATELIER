import {
  explain,
  type Finding,
  type PaletteChoice,
  pairFinding,
  type Relationship,
  trioFinding,
} from './harmony'
import type { Piece, Preferences } from './types'
import { hueGap, type Sample, type Shade, samples, swatches } from './wheel'

export type { PaletteChoice } from './harmony'
export { angularDistance as hueDistance } from './wheel'

// Guide weights describe a styling preference. Hue contributes less as the
// fabric becomes muted. Lightness still distinguishes black from white.
function affinity(a: Shade, b: Shade, mode: PaletteChoice) {
  const gap = hueGap(a, b)
  const light = Math.abs(a.l - b.l)
  const strength = Math.min(a.strength, b.strength)
  if (mode === 'quiet') {
    const separation = gap === null ? 4 : Math.max(0, gap - 12) * 0.225 * strength
    const intensity = 72 * Math.max(0, Math.max(a.c, b.c) - 0.095)
    return Math.max(35, 100 - separation - intensity - 34 * Math.max(0, light - 0.11))
  }
  const valueContrast = Math.min(1, light / 0.55)
  const colorContrast = gap === null ? 0 : Math.min(1, Math.max(0, (gap - 35) / 120)) * strength
  return (
    51 + 43 * Math.max(valueContrast, colorContrast) + 6 * Math.min(valueContrast, colorContrast)
  )
}

export function pairColorScore(piece: Piece, other: Piece, mode: PaletteChoice = 'quiet') {
  if (!piece.colors?.length || !other.colors?.length) return null
  return fabricScore(swatches(piece), swatches(other), mode)
}

export function fabricScore([a, accentA]: Shade[], [b, accentB]: Shade[], mode: PaletteChoice) {
  const main = affinity(a, b, mode)
  if (!accentA && !accentB) return Math.round(main)
  const detail = Math.max(
    accentA ? affinity(accentA, b, mode) : 0,
    accentB ? affinity(accentB, a, mode) : 0,
  )
  return Math.round(main * 0.8 + detail * 0.2)
}

// Bounded by the four slots and two swatches per garment. Keep this
// explanation separate from the additive pair scores used by Best Fit.
export function explainPalette(
  pieces: Piece[],
  preferences: Preferences,
  requested?: Relationship,
  focus?: Pick<Piece, 'id'> & { accent?: boolean },
) {
  const colors = samples(pieces)
  // Keep the chosen swatch (or both colors of a changed garment) first.
  // Every pair and trio examined below must include one of those colors.
  const selected = (color: Sample) =>
    !focus ||
    (color.piece.id === focus.id && (focus.accent === undefined || color.accent === focus.accent))
  if (focus) colors.sort((a, b) => Number(selected(b)) - Number(selected(a)))
  let best: Finding | undefined
  for (let i = 0; i < colors.length; i++) {
    if (!selected(colors[i])) break
    for (let j = i + 1; j < colors.length; j++) {
      const pair = pairFinding(colors[i], colors[j], preferences.palette ?? 'quiet', requested)
      if (pair && (!best || pair.rank > best.rank)) best = pair
      if (requested && requested !== 'split' && requested !== 'triadic') continue
      for (let k = j + 1; k < colors.length; k++) {
        const trio = trioFinding(colors[i], colors[j], colors[k])
        if (trio && (!requested || requested === trio.kind) && (!best || trio.rank > best.rank))
          best = trio
      }
    }
  }
  return best ? explain(best) : null
}
