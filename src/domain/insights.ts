import { dayOffset, type Wear, wearStats } from './calendar'
import { everydayPieces } from './references'
import { categories, type Piece, type Wardrobe } from './types'

export const periods = [30, 90, 'all'] as const
export type Period = (typeof periods)[number]

// Logged days belong to the calendar, even if a garment has since left the
// closet. The coverage denominator and both lists refer to the closet including laundry.
export function wardrobeInsights(
  state: Wardrobe,
  today: string,
  period: Period,
  history: ReadonlyMap<string, Wear>,
) {
  const start = period === 'all' ? undefined : dayOffset(today, 1 - period)
  const calendar = (state.calendar ?? []).filter(
    (entry) => entry.status === 'worn' && entry.date <= today && (!start || entry.date >= start),
  )
  let latest: string | undefined
  for (const { date } of calendar) {
    if (!latest || date > latest) latest = date
  }
  const wears = start ? wearStats({ calendar }, today) : history
  const worn: Piece[] = []
  const unworn: Piece[] = []
  const counts = new Map(categories.map((category) => [category, { category, used: 0, total: 0 }]))
  for (const piece of everydayPieces(state)) {
    const entry = counts.get(piece.category)
    if (!entry) continue
    entry.total++
    if (wears.has(piece.id)) {
      worn.push(piece)
      entry.used++
    } else unworn.push(piece)
  }

  // Ties retain closet order. Offer pieces with no history first, then
  // pieces that have waited longest since their last confirmed wear.
  worn.sort((a, b) => {
    const left = wears.get(a.id)
    const right = wears.get(b.id)
    if (!left || !right) return 0
    return right.count - left.count || right.last.localeCompare(left.last)
  })
  unworn.sort((a, b) =>
    (history.get(a.id)?.last ?? '').localeCompare(history.get(b.id)?.last ?? ''),
  )
  const byCategory = [...counts.values()].filter((item) => item.total > 0)
  return { start, days: calendar.length, latest, wears, worn, unworn, byCategory }
}
