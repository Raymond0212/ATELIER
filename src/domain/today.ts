import { changeDay, currentLook } from './calendar'
import { canSave } from './outfit'
import type { Wardrobe } from './types'
import { currentPieces } from './wardrobe'

export function todayAction(state: Wardrobe, today: string) {
  const pieces = currentPieces(state)
  if (!canSave(pieces)) return 'unavailable'
  const entry = state.calendar?.find((day) => day.date === today)
  if (!entry) return 'record'
  const same =
    pieces.length === entry.look.pieces.length &&
    entry.look.pieces.every((piece) => state.outfit[piece.category] === piece.id)
  if (!same) return 'review'
  return entry.status === 'planned' ? 'confirm' : 'logged'
}

export type TodayChoice = 'planned' | 'current'

// A single tap can only fill an empty day or confirm the exact planned outfit.
// Keep the plan's name and preferences even if the bookmark has since changed.
export function recordToday(state: Wardrobe, today: string, choice?: TodayChoice) {
  const action = todayAction(state, today)
  if (action === 'unavailable' || action === 'logged' || (action === 'review' && !choice))
    return state
  const entry = state.calendar?.find((day) => day.date === today)
  if (choice === 'planned' && entry?.status !== 'planned') return state
  const look = action === 'confirm' || choice === 'planned' ? entry?.look : currentLook(state)
  return look ? changeDay(state, today, today, { look, status: 'worn' }) : state
}
