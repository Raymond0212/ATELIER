import { wearStats } from './calendar'
import { isEarlierLook } from './collection'
import { dayOffset, validDay } from './dates'
import { samePiece, uniqueId } from './identity'
import { eligiblePieces, match } from './matching'
import { canSave, emptyOutfit, optionalRow } from './outfit'
import { reconcileTrips } from './packing'
import { planOutfits } from './plan'
import type { CalendarEntry, Category, Look, Piece, Wardrobe } from './types'
import { currentPieces } from './wardrobe'

export type WeekSource = 'closet' | 'saved'
export type WeekLook = Pick<Look, 'name' | 'pieces' | 'preferences'>
export interface WeekDay {
  date: string
  existing?: CalendarEntry
  options: WeekLook[]
}

export function weekLookKey({ pieces }: WeekLook) {
  return JSON.stringify(pieces.map((p) => p.id).sort())
}
function focus({ pieces }: WeekLook) {
  return (pieces.find((p) => p.category === 'top' || p.category === 'dress') ?? pieces[0]).id
}
function readyFor(state: Wardrobe) {
  const active = new Map(state.closet.map((p) => [p.id, p]))
  return ({ pieces }: WeekLook) =>
    pieces.every((piece) => {
      const current = active.get(piece.id)
      return current && samePiece(current, piece)
    }) && state.locks.every((c) => pieces.some((piece) => piece.id === state.outfit[c]))
}

// Bound the work on a phone. Rotate in less recently worn pieces before
// matching the accessories for each dress or top and bottom combination.
function closetIdeas(state: Wardrobe, today: string, bookmarks: Map<string, WeekLook>) {
  const { closet, preferences, locks } = state
  const history = wearStats(state, today)
  function pool(category: Category, limit = 7) {
    const selected = state.outfit[category]
    if (optionalRow(category) && !selected) return []
    const all = closet.filter((p) => p.category === category)
    if (locks.includes(category)) return all.filter((p) => p.id === selected)
    const eligible = eligiblePieces(all, preferences)
    const preferred = eligible.filter((p) => p.style === preferences.style)
    const options = preferred.length ? preferred : eligible
    return options
      .sort((a, b) => (history.get(a.id)?.last ?? '').localeCompare(history.get(b.id)?.last ?? ''))
      .slice(0, limit)
  }
  const bases: Piece[][] = []
  if (!locks.includes('dress')) {
    const bottoms = pool('bottom')
    for (const top of pool('top')) for (const bottom of bottoms) bases.push([top, bottom])
  }
  if (!locks.includes('top') && !locks.includes('bottom')) {
    for (const dress of pool('dress')) bases.push([dress])
  }
  const companions = [...pool('hat', 4), ...pool('outerwear', 4), ...pool('shoes', 4)]
  const ideas = new Map<string, WeekLook>()
  for (const base of bases) {
    const outfit = emptyOutfit()
    for (const p of [...base, ...companions]) {
      if (!outfit[p.category] || p.id === state.outfit[p.category]) outfit[p.category] = p.id
    }
    const pinned = [...new Set([...locks, ...base.map((p) => p.category)])]
    const source = { ...state, outfit, closet: [...base, ...companions], locks: pinned }
    for (const proposal of planOutfits(source, preferences)) {
      const look: WeekLook = { pieces: currentPieces(proposal), name: '', preferences }
      const key = weekLookKey(look)
      look.name = bookmarks.get(key)?.name ?? ''
      ideas.set(key, look)
    }
  }
  return ideas
}

export function planWeek(
  state: Wardrobe,
  start: string,
  today: string,
  source: WeekSource,
): WeekDay[] {
  if (!validDay(start) || !validDay(today)) return []
  const first = start < today ? today : start
  const dates = [...new Set(Array.from({ length: 7 }, (_, i) => dayOffset(first, i)))]
  const existing = new Map(state.calendar?.map((entry) => [entry.date, entry]))
  if (dates.every((date) => existing.has(date)))
    return dates.map((date) => ({ date, existing: existing.get(date), options: [] }))
  const available = readyFor(state)
  const saved = new Map<string, WeekLook>()
  for (const look of state.saved) {
    if (isEarlierLook(look) || !available(look)) continue
    const key = weekLookKey(look)
    if (!saved.has(key)) saved.set(key, look)
  }
  const ideas = source === 'saved' ? saved : closetIdeas(state, today, saved)
  const choices = Array.from(ideas, ([key, look]) => ({
    key,
    look,
    lead: focus(look),
    score: match(look.pieces, look.preferences, state.profile)?.total ?? 100,
  }))
  // Reserve every existing date before filling gaps, including later bookings.
  const scheduled = new Map<string, WeekLook>()
  const repeats = new Map<string, number>()
  const uses = new Map<string, number>()
  function reserve(date: string, look: WeekLook) {
    scheduled.set(date, look)
    const key = weekLookKey(look)
    repeats.set(key, (repeats.get(key) ?? 0) + 1)
    for (const { id } of look.pieces) uses.set(id, (uses.get(id) ?? 0) + 1)
  }
  for (const date of dates) {
    const day = existing.get(date)
    if (day) reserve(date, day.look)
  }
  return dates.map((date) => {
    const entry = existing.get(date)
    if (entry) return { date, existing: entry, options: [] }
    const nearby = new Set<string>()
    const adjacentLooks = new Set<string>()
    for (const step of [-1, 1]) {
      const neighbor = dayOffset(date, step)
      const look = scheduled.get(neighbor) ?? existing.get(neighbor)?.look
      if (look) {
        nearby.add(focus(look))
        adjacentLooks.add(weekLookKey(look))
      }
    }
    // Prefer a distinct outfit, then a different lead on neighboring days.
    // Rotate the remaining items before breaking ties with the existing score.
    const ranked = choices
      .map((item) => ({
        ...item,
        repeat: repeats.get(item.key) ?? 0,
        sameLook: Number(adjacentLooks.has(item.key)),
        adjacent: Number(nearby.has(item.lead)),
        frequency: uses.get(item.lead) ?? 0,
        overlap:
          item.look.pieces.reduce((count, p) => count + (uses.get(p.id) ?? 0), 0) /
          item.look.pieces.length,
      }))
      .sort(
        (a, b) =>
          a.repeat - b.repeat ||
          a.sameLook - b.sameLook ||
          a.adjacent - b.adjacent ||
          a.frequency - b.frequency ||
          a.overlap - b.overlap ||
          b.score - a.score,
      )
    if (ranked.length) reserve(date, ranked[0].look)
    return { date, options: ranked.map((item) => item.look) }
  })
}

// Validate the whole review before creating any entries. The session writes
// this wardrobe in one revision so the entire selection shares one Undo.
export function addWeek(
  state: Wardrobe,
  today: string,
  changes: { date: string; look: WeekLook }[],
): Wardrobe {
  if (!changes.length || changes.length > 7 || !validDay(today)) return state
  const occupied = new Set(state.calendar?.map((day) => day.date))
  const available = readyFor(state)
  const dates = changes.map((d) => d.date).sort()
  for (const { date, look } of changes) {
    if (
      !validDay(date) ||
      date < today ||
      occupied.has(date) ||
      !canSave(look.pieces) ||
      !available(look)
    )
      return state
    occupied.add(date)
  }
  if (dates[dates.length - 1] > dayOffset(dates[0], 6)) return state
  const created = Date.now()
  const planned = changes.map(({ date, look }) => ({
    date,
    status: 'planned' as const,
    look: { ...look, created, id: uniqueId() },
  }))
  return reconcileTrips({ ...state, calendar: [...(state.calendar ?? []), ...planned] })
}
