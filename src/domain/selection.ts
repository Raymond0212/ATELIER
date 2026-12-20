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
  return selectionContents({
    closet: archive ? [] : records,
    archived: archive ? records : undefined,
    saved: state.saved,
  })
}

// Use the same allowlist for the preview and for the ZIP writer. Garment
// data also appears inside each saved combination.
export function selectionContents(
  state: Pick<Wardrobe, 'closet' | 'archived' | 'saved'>,
): Wardrobe {
  const withoutPrice = ({ price: _price, ...piece }: Piece): Piece => piece
  const closet = state.closet.map(withoutPrice)
  const archived = state.archived?.map(withoutPrice)
  const selected = new Set([...closet, ...(archived ?? [])].map((item) => item.id))
  const outfit = emptyOutfit()
  for (const { category, id } of closet) {
    if (compatible(outfit, category)) outfit[category] ??= id
  }
  return {
    closet,
    archived,
    saved: state.saved
      .filter((look) => look.pieces.every((piece) => selected.has(piece.id)))
      .map((look) => ({ ...look, pieces: look.pieces.map(withoutPrice) })),
    preferences: { style: 'all', weather: 'all' },
    locks: [],
    outfit,
  }
}
