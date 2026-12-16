import { locale, t } from '../i18n'
import type { MessageKey } from '../i18n/en'
import type { Category, Preferences } from './types'

export type Term = Extract<MessageKey, `term.${string}`> extends `term.${infer T}` ? T : never

export function term(value: Term) {
  return t(`term.${value}`)
}

export function capitalize(text: string) {
  return text.charAt(0).toLocaleUpperCase(locale()) + text.slice(1)
}

export function labelFor(value: Term) {
  return capitalize(term(value))
}

export function categoryLabel(category: Category) {
  return t(`category.${category}`)
}
export function categoryPlural(category: Category) {
  return t(`categories.${category}`)
}

export function weatherName(weather: Preferences['weather']) {
  return t(`weather.${weather}`)
}
export function weatherLabel(weather: Preferences['weather']) {
  return capitalize(weatherName(weather))
}

export function numberTag(n: number) {
  return String(n).padStart(2, '0')
}

export function pieceCount(count: number) {
  return t('count.pieces', { count })
}
