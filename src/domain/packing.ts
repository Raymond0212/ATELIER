import { dayCount, dayOffset, validDay } from './dates'
import { uniqueId } from './identity'
import { categories, type Piece, type Trip, type Wardrobe } from './types'

export type TripFields = Pick<Trip, 'name' | 'start' | 'end'>

export function validTripDates(start: string, end: string) {
  return validDay(start) && validDay(end) && end >= start
}

export function createTrip({ name, start, end }: TripFields): Trip {
  return { id: uniqueId(), name: name.trim(), start, end, manual: [], packed: [], essentials: [] }
}

// Calendar looks are the source of truth. Manual additions are IDs rather
// than extra copies of garments or photographs.
function ownedPieces(state: Wardrobe) {
  return [...state.closet, ...(state.laundry ?? []), ...(state.archived ?? [])]
}

interface PackingPiece {
  piece: Piece
  dates: string[]
  manual: boolean
  packed: boolean
  laundry: boolean
  unavailable: boolean
}

export function packingList(state: Wardrobe, trip: Trip) {
  const { start, end } = trip
  const days = (state.calendar ?? [])
    .filter((day) => day.date >= start && day.date <= end)
    .sort((a, b) => a.date.localeCompare(b.date))
  const duration = dayCount(start, end)
  let gap: string | undefined = start
  const checked = new Set(trip.packed)
  const ready = new Set(state.closet.map((p) => p.id))
  const washing = new Set(state.laundry?.map((p) => p.id))
  const rows = new Map<string, PackingPiece>()
  function add(piece: Piece, date?: string) {
    const { id } = piece
    let row = rows.get(id)
    if (!row) {
      const laundry = washing.has(id)
      row = {
        piece,
        dates: [],
        manual: false,
        packed: checked.has(id) && !laundry,
        laundry,
        unavailable: !ready.has(id) && !laundry,
      }
      rows.set(id, row)
    }
    if (date) row.dates.push(date)
    else row.manual = true
  }
  for (const day of days) {
    if (gap === day.date) gap = day.date === end ? undefined : dayOffset(day.date, 1)
    for (const piece of day.look.pieces) add(piece, day.date)
  }
  if (trip.manual.length) {
    const pieces = new Map(ownedPieces(state).map((piece) => [piece.id, piece]))
    for (const id of trip.manual) {
      const item = pieces.get(id)
      if (item) add(item)
    }
  }
  const garments = [...rows.values()].sort(
    (a, b) => categories.indexOf(a.piece.category) - categories.indexOf(b.piece.category),
  )
  const total = garments.length + trip.essentials.length
  const packed =
    garments.filter((row) => row.packed).length +
    trip.essentials.filter((item) => item.packed).length
  return { days, gap, duration, garments, total, packed }
}

// Reuse the actual clothes that are still owned, not the original trip's
// calendar entries. New dates can contribute their own outfits.
export function tripDraft(state: Wardrobe, original: Trip, start: string): Trip {
  const { duration, garments } = packingList(state, original)
  const owned = new Set(ownedPieces(state).map((p) => p.id))
  return {
    ...createTrip({ name: original.name, start, end: dayOffset(start, duration - 1) }),
    manual: garments.filter((row) => owned.has(row.piece.id)).map((row) => row.piece.id),
    essentials: original.essentials.map((item) => ({ ...item, id: uniqueId(), packed: false })),
  }
}

function inRange(dates: string[] | undefined, trip: Trip) {
  if (!dates) return false
  let left = 0,
    right = dates.length
  while (left < right) {
    const mid = Math.floor((left + right) / 2)
    if (dates[mid] < trip.start) left = mid + 1
    else right = mid
  }
  return left < dates.length && dates[left] <= trip.end
}

// Index each recorded appearance once. Validating a backup must not walk
// an entire calendar for every list or enumerate years of empty days.
function links(state: Wardrobe) {
  const owned = new Set(ownedPieces(state).map((p) => p.id))
  const laundry = new Set(state.laundry?.map((p) => p.id))
  const dates = new Map<string, string[]>()
  for (const entry of state.calendar ?? []) {
    for (const { id } of entry.look.pieces) {
      const earlier = dates.get(id)
      if (earlier) earlier.push(entry.date)
      else dates.set(id, [entry.date])
    }
  }
  for (const days of dates.values()) days.sort()
  return (trip: Trip) => {
    const manual = trip.manual.filter((id) => owned.has(id))
    const pinned = new Set(manual)
    const packed = trip.packed.filter(
      (id) => !laundry.has(id) && (pinned.has(id) || inRange(dates.get(id), trip)),
    )
    return manual.length === trip.manual.length && packed.length === trip.packed.length
      ? trip
      : { ...trip, manual, packed }
  }
}

export function reconcileTrips(state: Wardrobe): Wardrobe {
  if (!state.trips?.length) return state
  const trips = state.trips.map(links(state))
  if (trips.every((trip, i) => state.trips?.[i] === trip)) return state
  return { ...state, trips }
}

// A category correction creates a new garment ID. Extras follow the
// corrected garment. Dated outfits retain their original snapshot.
export function movePackingExtras(state: Wardrobe, from: string, to: string) {
  const move = (id: string) => (id === from ? to : id)
  return state.trips?.map((trip) =>
    trip.manual.includes(from)
      ? { ...trip, manual: trip.manual.map(move), packed: trip.packed.map(move) }
      : trip,
  )
}

function unique(ids: string[]) {
  return new Set(ids).size === ids.length
}
function validFields(trip: Trip) {
  return (
    !!trip.name.trim() &&
    trip.name.length <= 80 &&
    validTripDates(trip.start, trip.end) &&
    unique(trip.manual) &&
    unique(trip.packed) &&
    unique(trip.essentials.map((item) => item.id)) &&
    trip.essentials.every(
      (item) =>
        item.name.trim() &&
        item.name.length <= 80 &&
        Number.isInteger(item.quantity) &&
        item.quantity >= 1 &&
        item.quantity <= 99,
    )
  )
}

export function validTripReferences(state: Wardrobe) {
  const trips = state.trips ?? []
  return (
    unique(trips.map((t) => t.id)) && trips.every(validFields) && reconcileTrips(state) === state
  )
}

// Editing a stored list requires the exact record the form was opened on.
export function saveTrip(state: Wardrobe, trip: Trip, original?: Trip): Wardrobe {
  const trips = state.trips ?? []
  if (!validFields(trip) || trips.find((t) => t.id === trip.id) !== original) return state
  const next = links(state)(trip)
  return {
    ...state,
    trips: original ? trips.map((t) => (t === original ? next : t)) : [next, ...trips],
  }
}

export function deleteTrip(state: Wardrobe, trip: Trip): Wardrobe {
  if (!state.trips?.includes(trip)) return state
  const trips = state.trips.filter((t) => t !== trip)
  return { ...state, trips: trips.length ? trips : undefined }
}
