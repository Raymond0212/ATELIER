import { colorInfo } from './color'
import { selectionCurrent } from './organize'
import { updateLinks } from './references'
import type { Piece, Wardrobe } from './types'

export interface PhotoEdit {
  piece: Piece
  key?: string
  colors?: string[]
}

// Build a single transaction. The caller must confirm each edited piece. Keep
// the original order, tags, locks, history and outfit identity across edits.
export function applyPhotoEdits(state: Wardrobe, edits: PhotoEdit[]): Wardrobe {
  if (
    !selectionCurrent(
      state.closet,
      edits.map(({ piece }) => piece),
    )
  )
    return state
  const changes = new Map<string, Piece>()
  for (const { piece, key, colors } of edits) {
    const photo = key ?? piece.photo
    const resampled = colors?.length && colors.join() !== piece.colors?.join()
    if (!resampled && photo === piece.photo) continue
    changes.set(piece.id, {
      ...piece,
      photo,
      ...(resampled && colors ? { colors, tone: colorInfo(colors[0]).tone } : {}),
    })
  }
  if (!changes.size) return state
  const update = (p: Piece) => changes.get(p.id) ?? p
  return { ...state, closet: state.closet.map(update), ...updateLinks(state, update) }
}
