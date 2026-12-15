import { selectionCurrent } from './organize'
import { compatible, emptyOutfit } from './outfit'
import type { Piece, Wardrobe } from './types'

// Construct a fresh record explicitly. A transfer should never disclose
// unselected pieces, personal preferences, locks or unrelated saved names.
export function selectWardrobe(
  state: Wardrobe,
  items: Piece[],
  archive: boolean,
): Wardrobe | undefined {
  const source = archive ? (state.archived ?? []) : state.closet
  if (!selectionCurrent(source, items)) return
  const selected = new Set(items.map((item) => item.id))
  const records = source.filter((item) => selected.has(item.id))
  const outfit = emptyOutfit()
  if (!archive) {
    for (const { category, id } of records) {
      if (compatible(outfit, category)) outfit[category] ??= id
    }
  }
  return {
    closet: archive ? [] : records,
    archived: archive ? records : undefined,
    saved: state.saved.filter((look) => look.pieces.every((piece) => selected.has(piece.id))),
    preferences: { style: 'all', weather: 'all' },
    locks: [],
    outfit,
  }
}
