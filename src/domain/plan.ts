import { canSuggest } from './advice'
import type { Wear } from './calendar'
import { samePiece } from './identity'
import { titleCase } from './labels'
import { bestFit, eligiblePieces, match } from './matching'
import { conflicts } from './outfit'
import type { Piece, Preferences, Wardrobe } from './types'
import { changeBase, currentPieces, wearPiece } from './wardrobe'

export function planConflict(state: Wardrobe, anchor?: Piece) {
  if (!anchor) return null
  if (!state.closet.some((p) => samePiece(p, anchor)))
    return 'This piece has changed. Choose it again in your closet.'
  const slot = state.locks.find(
    (c) =>
      conflicts(c, anchor.category) || (c === anchor.category && state.outfit[c] !== anchor.id),
  )
  return slot ? `Unlock your ${slot} in Lookbook to build around this piece.` : null
}

export function planLabel({ occasion, season }: Preferences) {
  return [occasion, season]
    .filter((s): s is NonNullable<typeof s> => !!s)
    .map(titleCase)
    .join(' · ')
}

export function coverage(pieces: Piece[], { occasion, season }: Preferences) {
  function count<T>(tag: T, read: (piece: Piece) => T[] | undefined) {
    let matches = 0,
      untagged = 0,
      other = 0
    for (const piece of pieces) {
      const tags = read(piece)
      if (!tags?.length) untagged++
      else if (tags.includes(tag)) matches++
      else other++
    }
    return { tag, matches, untagged, other }
  }
  return [
    ...(occasion ? [count(occasion, (p) => p.occasions)] : []),
    ...(season ? [count(season, (p) => p.seasons)] : []),
  ]
}

// A plan can compare complete silhouettes without changing today's look.
// A pinned or chosen top, bottom or dress fixes the silhouette.
export function canCompareBases({ closet, locks }: Wardrobe, anchor?: Piece) {
  const base = ['top', 'bottom', 'dress'] as const
  return base.every(
    (slot) =>
      anchor?.category !== slot &&
      !locks.includes(slot) &&
      closet.some((piece) => piece.category === slot),
  )
}

// The first look comes from Best Fit. Each alternative changes exactly one
// piece so the wearer can see the effect of a swap. A chosen piece acts as a
// temporary lock during planning and never alters the wearer's own pins.
export function planOutfits(
  state: Wardrobe,
  preferences: Preferences,
  anchor?: Piece,
  dress?: boolean,
): Wardrobe[] {
  if (planConflict(state, anchor)) return []
  const source = { ...state, preferences }
  const chosen = anchor ? wearPiece(source, anchor.category, anchor.id) : source
  const base =
    dress !== undefined && canCompareBases(state, anchor) ? changeBase(chosen, dress) : chosen
  const locks = anchor ? [...new Set([...state.locks, anchor.category])] : state.locks
  const outfit = bestFit(state.closet, { ...base, locks })
  const first = { ...source, outfit }
  const pieces = currentPieces(first)
  const options: { piece: Piece; score: number }[] = []
  for (const current of pieces) {
    const slot = current.category
    if (locks.includes(slot)) continue
    const pool = eligiblePieces(
      state.closet.filter((piece) => piece.category === slot),
      preferences,
    )
    for (const piece of pool) {
      if (piece.id === current.id) continue
      const look = pieces.map((p) => (p === current ? piece : p))
      const score = match(look, preferences, state.profile)?.total ?? 0
      options.push({ piece, score })
    }
  }
  options.sort((a, b) => b.score - a.score)
  const slots = new Set<string>()
  const distinct = options.filter(({ piece }) => {
    if (slots.has(piece.category)) return false
    slots.add(piece.category)
    return true
  })
  const swaps = [...new Set([...distinct, ...options])].slice(0, 4)
  return [
    first,
    ...swaps.map(({ piece }) => ({ ...source, outfit: { ...outfit, [piece.category]: piece.id } })),
  ]
}

// Offer a rotation within the planner's ranked choices. The first look
// remains Best Fit and an anchor or pin cannot appear among these swaps.
export function lessWornOption(looks: Wardrobe[], history?: ReadonlyMap<string, Wear>) {
  if (!history?.size || looks.length < 2) return
  const [base] = looks
  const original = currentPieces(base)
  const { style } = base.preferences
  const choices = looks.flatMap((look, index) => {
    if (!index) return []
    const piece = currentPieces(look).find((p) => p.id !== base.outfit[p.category])
    if (!piece || (style !== 'all' && piece.style !== style)) return []
    const previous = original.find((p) => p.category === piece.category)
    if (!previous || !canSuggest(base, previous, piece)) return []
    const wear = history.get(piece.id)
    const count = wear?.count ?? 0
    if (count >= (history.get(previous.id)?.count ?? 0)) return []
    return [{ index, piece, previous, wear, count }]
  })
  return choices.sort(
    (a, b) => a.count - b.count || (a.wear?.last ?? '').localeCompare(b.wear?.last ?? ''),
  )[0]
}
