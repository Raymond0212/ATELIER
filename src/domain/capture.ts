import { t } from '../i18n'
import { colorInfo, validColor } from './color'
import { labelFor, term } from './labels'
import type { Category } from './types'

// Suggestions only exist for accepted photos and can be freely overwritten.
export function nameForPhoto(category: Category, hex: string | undefined, existing: string[]) {
  if (!hex || !validColor(hex)) return ''
  const base = t('photo.name', { color: labelFor(colorInfo(hex).name), category: term(category) })
  const used = new Set(existing.map((name) => name.trim().toLowerCase()))
  let result = base
  let index = 2
  while (used.has(result.toLowerCase())) result = `${base} ${index++}`
  return result
}

export function bringForward<T>(pending: T[], index: number) {
  if (index < 1 || index >= pending.length) return pending
  return [pending[index], ...pending.slice(0, index), ...pending.slice(index + 1)]
}
