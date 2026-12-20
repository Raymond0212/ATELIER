import { isEarlierLook, studioPhotos } from './collection'
import { samePiece, uniqueId } from './identity'
import { bestFit, eligiblePieces } from './matching'
import { canSave, compatible, conflicts, emptyOutfit, optionalRow, rowsFor } from './outfit'
import { movePackingExtras, reconcileTrips } from './packing'
import { laundryInLook, updateLinks } from './references'
import {
  type Category,
  categories,
  type Look,
  type Outfit,
  type Piece,
  type Wardrobe,
} from './types'

export function currentPieces({ outfit, closet }: Wardrobe): Piece[] {
  return rowsFor(outfit).flatMap((category) => {
    const piece = closet.find((p) => p.id === outfit[category] && p.category === category)
    return piece ? [piece] : []
  })
}

// Switching between a dress and separates keeps outerwear and accessories as
// chosen. Pin them temporarily so the matcher can fill the other half of a
// newly chosen separate, without changing the user's actual locks.
export function changeBase(
  state: Wardrobe,
  dress: boolean,
  piece?: Piece,
  previous?: Outfit,
): Wardrobe {
  const { outfit, closet, locks, preferences } = state
  if (locks.some((slot) => conflicts(slot, dress ? 'dress' : 'top'))) return state
  if (!piece && (dress ? outfit.dress : outfit.top || outfit.bottom)) return state
  const next: Outfit = { ...outfit, top: null, bottom: null, dress: null }
  const keep: Category[] = ['hat', 'outerwear', 'shoes']
  for (const slot of dress ? (['dress'] as const) : (['top', 'bottom'] as const)) {
    if (piece?.category === slot) {
      next[slot] = piece.id
      keep.push(slot)
    } else {
      const pool = eligiblePieces(
        closet.filter((p) => p.category === slot),
        preferences,
      )
      const remembered = pool.find((p) => p.id === previous?.[slot])
      next[slot] = remembered?.id ?? pool[0]?.id ?? null
      if (remembered) keep.push(slot)
    }
  }
  if (!next.dress && !next.top && !next.bottom) return state
  return { ...state, outfit: bestFit(closet, { ...state, outfit: next, locks: keep }) }
}

// A direct swap can release its own lock after a warning. Replacing an
// entire base always needs an explicit unlock first.
export function wearPiece(state: Wardrobe, category: Category, id: string | null): Wardrobe {
  if (state.outfit[category] === id) return state
  const piece = state.closet.find((p) => p.id === id && p.category === category)
  if (!piece && (id !== null || !optionalRow(category))) return state
  if (piece && !compatible(state.outfit, category))
    return changeBase(state, category === 'dress', piece)
  return {
    ...state,
    outfit: { ...state.outfit, [category]: id },
    locks: state.locks.filter((lock) => lock !== category),
  }
}

export function replaceMissingBase(state: Wardrobe, previous: Outfit) {
  const { outfit } = state
  if (outfit.top || outfit.bottom || outfit.dress) return state
  if (previous.dress) return changeBase(state, false)
  if (previous.top || previous.bottom) return changeBase(state, true)
  return state
}

export function shift(state: Wardrobe, category: Category, move: 1 | -1): Wardrobe {
  if (state.locks.includes(category) || !compatible(state.outfit, category)) return state
  const pool = state.closet.filter((p) => p.category === category)
  if (!pool.length) return state
  let index = pool.findIndex((p) => p.id === state.outfit[category])
  if (index === -1 && move === -1) index = 0
  const next = pool[(index + move + pool.length) % pool.length]
  return { ...state, outfit: { ...state.outfit, [category]: next.id } }
}

export function putPiece(state: Wardrobe, piece: Piece): Wardrobe {
  const current = state.closet.find((p) => p.id === piece.id)
  if (!current) {
    const added = { ...state, closet: [piece, ...state.closet] }
    return state.locks.includes(piece.category) ? added : wearPiece(added, piece.category, piece.id)
  }
  // A change of category must not put two pieces of one kind in a saved look.
  // Keep the original in the archive, with a distinct identity for the moved item.
  if (current.category !== piece.category) {
    const id = uniqueId()
    const moved = putPiece(removePiece(state, piece.id), { ...piece, id })
    return state.trips?.length ? { ...moved, trips: movePackingExtras(state, piece.id, id) } : moved
  }
  if (samePiece(current, piece)) return state
  // Keep a personal edit distinct from any references to a version-one starter.
  const edited = studioPhotos.has(current.id) ? { ...piece, id: uniqueId() } : piece
  const update = (item: Piece) => (item.id === piece.id ? edited : item)
  const outfit =
    state.outfit[piece.category] === piece.id
      ? { ...state.outfit, [piece.category]: edited.id }
      : state.outfit
  return {
    ...state,
    outfit,
    closet: state.closet.map(update),
    ...updateLinks(state, update),
  }
}

export function removePiece(state: Wardrobe, id: string): Wardrobe {
  const closet = state.closet.filter((p) => p.id !== id)
  const category = categories.find((slot) => state.outfit[slot] === id)
  if (!category) return reconcileTrips({ ...state, closet })
  const replacement = eligiblePieces(
    closet.filter((p) => p.category === category),
    state.preferences,
  )[0]
  return reconcileTrips(
    replaceMissingBase(
      {
        ...state,
        closet,
        locks: state.locks.filter((slot) => slot !== category),
        outfit: { ...state.outfit, [category]: replacement?.id ?? null },
      },
      state.outfit,
    ),
  )
}

export function savedLook({ outfit, saved }: Wardrobe): Look | undefined {
  const count = categories.filter((c) => outfit[c] !== null).length
  return saved.find(
    (look) => look.pieces.length === count && look.pieces.every((p) => outfit[p.category] === p.id),
  )
}

export function saveLook(state: Wardrobe, name = ''): Wardrobe {
  const pieces = currentPieces(state)
  if (!canSave(pieces) || savedLook(state)) return state
  const look: Look = {
    id: uniqueId(),
    name,
    pieces,
    preferences: state.preferences,
    created: Date.now(),
  }
  return { ...state, saved: [look, ...state.saved] }
}

export function restoreBookmark(state: Wardrobe, look: Look): Wardrobe | null {
  const duplicate = state.saved.some(
    (item) =>
      item.id === look.id ||
      (item.pieces.length === look.pieces.length &&
        item.pieces.every((p) => look.pieces.some((piece) => p.id === piece.id))),
  )
  const known = [...state.closet, ...(state.archived ?? []), ...(state.laundry ?? [])]
  if (duplicate || !look.pieces.every((p) => known.some((item) => samePiece(item, p)))) return null
  return { ...state, saved: [look, ...state.saved] }
}

export function wearLook(state: Wardrobe, look: Look): Wardrobe {
  if (isEarlierLook(look) || laundryInLook(state, look).length) return state
  const outfit = emptyOutfit()
  for (const piece of look.pieces) outfit[piece.category] = piece.id
  const restored = look.pieces.filter((piece) => !state.closet.some((p) => p.id === piece.id))
  return {
    ...state,
    archived: state.archived?.filter((item) => !restored.some((p) => p.id === item.id)),
    outfit,
    closet: [...restored, ...state.closet],
    preferences: look.preferences,
    locks: [],
  }
}
