import { samePiece } from './identity'
import { eligiblePieces } from './matching'
import { compatible, optionalRow } from './outfit'
import { reconcileTrips } from './packing'
import { updateLinks } from './references'
import { categories, occasions, type Piece, seasons, type Wardrobe } from './types'
import { replaceMissingBase } from './wardrobe'

export type TagSet = Pick<Piece, 'seasons' | 'occasions'>
export type Organize =
  { kind: 'archive' } | { kind: 'restore' } | ({ kind: 'tags'; mode: 'add' | 'remove' } & TagSet)

// Validate the exact selection from when the review panel opened. A concurrent
// edit must never silently change the scope of a batch.
export function selectionCurrent(pieces: Piece[], selected: Piece[]) {
  if (!selected.length || new Set(selected.map((p) => p.id)).size !== selected.length) return false
  const current = new Map(pieces.map((p) => [p.id, p]))
  return selected.every((p) => {
    const item = current.get(p.id)
    return item && samePiece(item, p)
  })
}

function applyTags(state: Wardrobe, items: Piece[], action: Extract<Organize, { kind: 'tags' }>) {
  function merge<T>(order: readonly T[], current: T[] | undefined, selected: T[] | undefined) {
    if (!selected?.length) return current
    const result = order.filter((value) =>
      selected.includes(value) ? action.mode === 'add' : current?.includes(value),
    )
    return result.length ? result : undefined
  }
  const changes = new Map<string, Piece>()
  for (const p of items) {
    const next = {
      ...p,
      seasons: merge(seasons, p.seasons, action.seasons),
      occasions: merge(occasions, p.occasions, action.occasions),
    }
    if (!samePiece(p, next)) changes.set(p.id, next)
  }
  if (!changes.size) return state
  const update = (p: Piece) => changes.get(p.id) ?? p
  return {
    ...state,
    closet: state.closet.map(update),
    ...updateLinks(state, update),
  }
}

export type LaundryOperation = 'wash' | 'clean'
export function organize(
  state: Wardrobe,
  items: Piece[],
  action: Organize | { kind: LaundryOperation },
): Wardrobe {
  const archived = state.archived ?? []
  const laundry = state.laundry ?? []
  const source =
    action.kind === 'restore' ? archived : action.kind === 'clean' ? laundry : state.closet
  if (!selectionCurrent(source, items)) return state
  if (action.kind === 'tags') return applyTags(state, items, action)
  const ids = new Set(items.map((item) => item.id))
  const moving = source.filter((p) => ids.has(p.id))
  const remaining = source.filter((p) => !ids.has(p.id))
  const outfit = { ...state.outfit }
  if (action.kind === 'restore' || action.kind === 'clean') {
    // Returning a piece must not replace an outfit the wearer has chosen.
    for (const slot of categories) {
      if (
        compatible(outfit, slot) &&
        (action.kind !== 'clean' || !state.closet.length || !optionalRow(slot)) &&
        !outfit[slot] &&
        !state.closet.some((p) => p.category === slot)
      ) {
        const options = moving.filter((p) => p.category === slot)
        outfit[slot] = eligiblePieces(options, state.preferences)[0]?.id ?? null
      }
    }
    const returned =
      action.kind === 'restore'
        ? { archived: remaining }
        : { laundry: remaining.length ? remaining : undefined }
    return { ...state, ...returned, closet: [...moving, ...state.closet], outfit }
  }
  for (const slot of categories) {
    const id = outfit[slot]
    if (id && ids.has(id)) {
      const options = remaining.filter((p) => p.category === slot)
      outfit[slot] = eligiblePieces(options, state.preferences)[0]?.id ?? null
    }
  }
  const locks = state.locks.filter((slot) => outfit[slot] === state.outfit[slot])
  const destination =
    action.kind === 'wash'
      ? { laundry: [...moving, ...laundry] }
      : { archived: [...moving, ...archived] }
  const moved = replaceMissingBase(
    { ...state, closet: remaining, ...destination, outfit, locks },
    state.outfit,
  )
  return action.kind === 'wash' ? reconcileTrips(moved) : moved
}
