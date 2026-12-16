import { type Catalog, en, type MessageKey } from './en.ts'
import { zhCN } from './zhCN.ts'

// Keep complete catalogs in the core bundle, including when switching offline.
export const languages = {
  en: { name: 'English', locale: 'en-GB', messages: en },
  'zh-CN': { name: '简体中文', locale: 'zh-CN', messages: zhCN },
} as const
export type Language = keyof typeof languages
export const languageCodes = Object.keys(languages) as Language[]
export const preferenceKey = 'atelier:language'

export function manifestFile(code: Language) {
  return code === 'en' ? 'manifest.webmanifest' : `manifest.${code}.webmanifest`
}

export function isLanguage(value: string | null): value is Language {
  return value !== null && Object.hasOwn(languages, value)
}

export function resolveLanguage(preference: string | null, preferred: readonly string[]): Language {
  if (isLanguage(preference)) return preference
  for (const tag of preferred) {
    const code = tag.toLowerCase()
    const base = code.split('-')[0]
    const match =
      languageCodes.find((key) => key.toLowerCase() === code) ??
      languageCodes.find((key) => key.split('-')[0] === base)
    if (match) return match
  }
  return 'en'
}

let active: Language = 'en'

export function setLanguage(language: Language) {
  active = language
}

export function locale() {
  return languages[active].locale
}

type Template<K extends MessageKey> = (typeof en)[K] extends { other: infer S } ? S : (typeof en)[K]
type Variables<S> = S extends `${string}{${infer Name}}${infer Tail}`
  ? Name | Variables<Tail>
  : never
type Values<K extends MessageKey> = {
  [Name in Variables<Template<K>>]: Name extends 'count' ? number : string | number
}
type Args<K extends MessageKey> = keyof Values<K> extends never ? [] : [values: Values<K>]

const rules = new Map<Language, Intl.PluralRules>()

// English defines the keys and named arguments. Interpolate once, as text,
// so a garment named "{count}" or containing markup always remains literal.
export function t<K extends MessageKey>(key: K, ...args: Args<K>): string {
  const catalog: Catalog = languages[active].messages
  const values: Record<string, string | number> | undefined = args[0]
  let message = catalog[key] ?? en[key]
  if (typeof message !== 'string') {
    let rule = rules.get(active)
    if (!rule) {
      rule = new Intl.PluralRules(locale())
      rules.set(active, rule)
    }
    message = message[rule.select(Number(values?.count))] ?? message.other
  }
  return values ? message.replace(/\{(\w+)\}/g, (_, name) => String(values[name])) : message
}

export type PlainKey = { [K in MessageKey]: Args<K> extends [] ? K : never }[MessageKey]

// An import error can remain on screen while the language is changed.
// Keep its key for the UI, with a readable message for ordinary Error users.
export class LocalizedError extends Error {
  readonly key: PlainKey
  constructor(key: PlainKey) {
    super(t(key))
    this.key = key
  }
}
