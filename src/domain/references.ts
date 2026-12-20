import type { Look, Piece, Wardrobe } from './types'

// These are the two ways an outfit can outlive the active closet.
export function retainedLooks(state: Wardrobe) {
  if (!state.calendar?.length) return state.saved
  return [...state.saved, ...state.calendar.map((day) => day.look)]
}

// Keep active records first for legacy ID migration. Include every stored
// copy when validating, retaining photos and determining backup compatibility.
export function* pieceRecords(state: Wardrobe) {
  yield* state.closet
  yield* state.archived ?? []
  yield* state.laundry ?? []
  for (const look of retainedLooks(state)) yield* look.pieces
}

export function laundryInLook(state: Wardrobe, look: Look) {
  return state.laundry?.filter((item) => look.pieces.some((p) => p.id === item.id)) ?? []
}

// Washing temporarily changes availability, not ownership or wear history.
export function everydayPieces(state: Wardrobe) {
  return state.laundry?.length ? [...state.closet, ...state.laundry] : state.closet
}

export function updateLinks(state: Wardrobe, update: (piece: Piece) => Piece) {
  const linked = (look: Look) => ({ ...look, pieces: look.pieces.map(update) })
  return {
    saved: state.saved.map(linked),
    calendar: state.calendar?.map((day) => ({ ...day, look: linked(day.look) })),
  }
}
