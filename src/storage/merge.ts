import { samePiece } from '../domain/identity'
import { compatible } from '../domain/outfit'
import { reconcileTrips } from '../domain/packing'
import { pieceRecords } from '../domain/references'
import type { Look, Piece, Wardrobe } from '../domain/types'
import type { readBackup } from './backup'
import { userPhotos } from './database'

type Backup = Awaited<ReturnType<typeof readBackup>>
const combination = (look: Look) => JSON.stringify(look.pieces.map((p) => p.id).sort())

// Additions only. An archived piece or one kept solely by a saved look is
// still known. Never reintroduce it into the active closet or silently let
// an incoming photo ID change the image used by an existing garment.
export function mergeBackup(local: Wardrobe, backup: Backup) {
  const known = new Map([...pieceRecords(local)].map((piece) => [piece.id, piece]))
  const localPhotos = new Set(userPhotos(local))
  const incoming = backup.wardrobe
  const conflicts = new Set<string>()
  for (const item of pieceRecords(incoming)) {
    const existing = known.get(item.id)
    // Prices are personal and selections omit them. Keep local prices (including
    // a cleared price) on known garments and re-link any new looks below.
    if (
      existing
        ? !samePiece(existing, { ...item, price: existing.price })
        : item.photo && localPhotos.has(item.photo)
    ) {
      conflicts.add(item.id)
    }
  }
  const unseen = (item: Piece) => !known.has(item.id) && !conflicts.has(item.id)
  const active = incoming.closet.filter(unseen)
  const archived = incoming.archived?.filter(unseen) ?? []
  const laundry = incoming.laundry?.filter(unseen) ?? []
  const localLook = (look: Look) => ({
    ...look,
    pieces: look.pieces.map((p) => known.get(p.id) ?? p),
  })
  const ids = new Set(local.saved.map((item) => item.id))
  const keys = new Set(local.saved.map(combination))
  const looks = incoming.saved
    .filter((look) => {
      if (ids.has(look.id) || look.pieces.some((p) => conflicts.has(p.id))) return false
      const key = combination(look)
      if (keys.has(key)) return false
      keys.add(key)
      return true
    })
    .map(localLook)
  const occupied = new Set(local.calendar?.map((entry) => entry.date))
  const days =
    incoming.calendar
      ?.filter(
        (day) => !occupied.has(day.date) && !day.look.pieces.some((p) => conflicts.has(p.id)),
      )
      .map((day) => ({ ...day, look: localLook(day.look) })) ?? []
  let outfit = local.outfit
  if (!local.closet.length && active.length) {
    outfit = { ...outfit }
    for (const { category, id } of active) {
      if (compatible(outfit, category)) outfit[category] ??= id
    }
  }
  const merged: Wardrobe = {
    ...local,
    outfit,
    closet: [...active, ...local.closet],
    laundry: laundry.length ? [...laundry, ...(local.laundry ?? [])] : local.laundry,
    archived: archived.length ? [...archived, ...(local.archived ?? [])] : local.archived,
    saved: [...looks, ...local.saved],
    calendar: days.length ? [...(local.calendar ?? []), ...days] : local.calendar,
  }
  // The destination's calendar takes precedence. Recompute checkmarks
  // against the resulting dates and never attach a manually selected item
  // to a different local garment with a conflicting ID.
  const existingTrips = new Set(local.trips?.map((trip) => trip.id))
  const owned = new Set(
    [...merged.closet, ...(merged.laundry ?? []), ...(merged.archived ?? [])].map((p) => p.id),
  )
  const trips =
    incoming.trips
      ?.filter(
        (trip) =>
          !existingTrips.has(trip.id) &&
          !trip.manual.some((id) => conflicts.has(id) || !owned.has(id)),
      )
      .map((trip) => ({ ...trip, packed: trip.packed.filter((id) => !conflicts.has(id)) })) ?? []
  const wardrobe = trips.length
    ? reconcileTrips({ ...merged, trips: [...trips, ...(local.trips ?? [])] })
    : merged
  const needed = new Set(userPhotos(wardrobe))
  const photos = new Map(
    [...backup.photos].filter(([key]) => !localPhotos.has(key) && needed.has(key)),
  )
  return {
    wardrobe,
    photos,
    conflicts: conflicts.size,
    daysAdded: days.length,
    laundryAdded: laundry.length,
    tripsAdded: trips.length,
    tripsSkipped: (incoming.trips?.length ?? 0) - trips.length,
    daysSkipped: (incoming.calendar?.length ?? 0) - days.length,
    added: { active: active.length, archived: archived.length, looks: looks.length },
  }
}

export type Merge = ReturnType<typeof mergeBackup>
