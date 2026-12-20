import { isEarlierLook } from './collection'
import { validDay } from './dates'
import { uniqueId } from './identity'
import { canSave } from './outfit'
import { reconcileTrips } from './packing'
import type { CalendarEntry, Look, Wardrobe } from './types'
import { currentPieces, savedLook } from './wardrobe'

export { calendarDay, chooseWeek, dateLabel, dayOffset, firstOpenDay, validDay } from './dates'

// Give a dated outfit its own title and preferences. Removing a bookmark
// cannot erase the calendar. Garment edits still follow their shared IDs.
export function currentLook(state: Wardrobe): Look | undefined {
  const pieces = currentPieces(state)
  if (!canSave(pieces)) return
  return {
    id: uniqueId(),
    created: Date.now(),
    name: savedLook(state)?.name ?? '',
    pieces,
    preferences: state.preferences,
  }
}

export function changeDay(
  state: Wardrobe,
  date: string,
  today: string,
  update: Omit<CalendarEntry, 'date'> | null,
) {
  if (!validDay(date) || (update?.status === 'worn' && date > today)) return state
  if (update && (!canSave(update.look.pieces) || isEarlierLook(update.look))) return state
  const calendar = (state.calendar ?? []).filter((entry) => entry.date !== date)
  if (!update && calendar.length === (state.calendar?.length ?? 0)) return state
  if (update) calendar.push({ ...update, date })
  return reconcileTrips({ ...state, calendar: calendar.length ? calendar : undefined })
}
export interface Wear {
  count: number
  last: string
}
export function wearStats(state: Pick<Wardrobe, 'calendar'>, today: string) {
  const stats = new Map<string, Wear>()
  for (const entry of state.calendar ?? []) {
    if (entry.status !== 'worn' || entry.date > today) continue
    for (const { id } of entry.look.pieces) {
      const before = stats.get(id)
      stats.set(id, {
        count: (before?.count ?? 0) + 1,
        last: before && before.last > entry.date ? before.last : entry.date,
      })
    }
  }
  return stats
}
