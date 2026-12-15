import type { Look, Piece, Wardrobe } from './types'

// These are the two ways an outfit can outlive the active closet.
export function retainedLooks(state: Wardrobe) {
  if (!state.calendar?.length) return state.saved
  return [...state.saved, ...state.calendar.map((day) => day.look)]
}

export function updateLinks(state: Wardrobe, update: (piece: Piece) => Piece) {
  const linked = (look: Look) => ({ ...look, pieces: look.pieces.map(update) })
  return {
    saved: state.saved.map(linked),
    calendar: state.calendar?.map((day) => ({ ...day, look: linked(day.look) })),
  }
}
