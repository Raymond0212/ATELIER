import { useEffect, useState } from 'react'
import { calendarDay, changeDay } from '../domain/calendar'
import type { CalendarEntry, Look, Wardrobe } from '../domain/types'
import { t } from '../i18n'
import type { Write } from '../storage/session'

function useToday() {
  const [today, setToday] = useState(() => calendarDay())
  useEffect(() => {
    let timer: number
    function update() {
      window.clearTimeout(timer)
      const now = new Date()
      setToday(calendarDay(now))
      const next = new Date(now)
      next.setHours(24, 0, 0, 0)
      timer = window.setTimeout(update, next.getTime() - now.getTime() + 100)
    }
    update()
    document.addEventListener('visibilitychange', update)
    window.addEventListener('focus', update)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('focus', update)
    }
  }, [])
  return today
}

export function useCalendar(active: boolean, wardrobe: Wardrobe, write: Write) {
  const today = useToday()
  const [picked, pick] = useState<string>()
  const [choice, choose] = useState<{ base: Wardrobe; look: Look }>()
  const [busy, setBusy] = useState(false)
  const date = picked ?? today
  const stale = !!choice && choice.base !== wardrobe
  useEffect(() => {
    if (!active) {
      choose(undefined)
    }
  }, [active])

  function select(date: string) {
    pick(date === today ? undefined : date)
  }
  function propose(look?: Look) {
    choose(look ? { base: wardrobe, look } : undefined)
  }
  async function commit(update: Omit<CalendarEntry, 'date'> | null) {
    if (busy || stale) return
    const next = changeDay(wardrobe, date, today, update)
    if (next === wardrobe) return
    setBusy(true)
    try {
      const undo = () =>
        !update
          ? t('calendar.removed')
          : update.status === 'worn'
            ? t('calendar.logged')
            : t('calendar.planned')
      if (await write(next, { undo })) choose(undefined)
    } finally {
      setBusy(false)
    }
  }
  return { today, date, select, propose, choice: choice?.look, stale, busy, commit }
}
export type CalendarState = ReturnType<typeof useCalendar>
