import { squaredDistance } from './color'
import { eligiblePieces } from './matching'
import { conflicts } from './outfit'
import { faceScore } from './personal'
import type { Category, ColorProfile, Piece, Wardrobe } from './types'
import { swatches } from './wheel'

export function availableFabrics(
  { closet, locks, outfit, preferences }: Wardrobe,
  category: Category,
) {
  if (locks.some((slot) => conflicts(category, slot))) return []
  const pool = closet.filter((p) => p.category === category && p.colors?.length)
  if (locks.includes(category)) return pool.filter((p) => p.id === outfit[category])
  const fitting = pool.filter(
    (p) =>
      preferences.weather === 'all' ||
      p.weather === preferences.weather ||
      p.weather === 'mild' ||
      preferences.weather === 'mild',
  )
  return eligiblePieces(fitting, preferences)
}

// A card represents the fabric by the neckline, one piece per shade. Allow
// both silhouettes when no lock prevents changing between them. The card
// never plans a top and a dress in the same outfit.
export function cardFabrics(state: Wardrobe, profile: ColorProfile) {
  const candidates = (['top', 'dress', 'outerwear', 'hat'] as const).flatMap((category) =>
    availableFabrics(state, category),
  )
  candidates.sort(
    (a, b) =>
      Number(a.category === 'hat') - Number(b.category === 'hat') ||
      (faceScore(b, profile) ?? 0) - (faceScore(a, profile) ?? 0),
  )
  const choices: Piece[] = []
  for (const piece of candidates) {
    const shade = swatches(piece)[0]
    if (choices.some((other) => squaredDistance(shade, swatches(other)[0]) < 0.075 ** 2)) continue
    choices.push(piece)
    if (choices.length === 6) break
  }
  return choices
}
