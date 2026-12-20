import { languageCodes, languages, locale } from '../i18n'
import { en, type MessageKey } from '../i18n/en'
import type { Wear } from './calendar'
import { colorInfo, type Family, families, squaredDistance } from './color'
import { dateLabel } from './dates'
import type { Term } from './labels'
import { faceScore } from './personal'
import type { CalendarEntry, Category, ColorProfile, Look, Occasion, Piece, Season } from './types'
import { swatches } from './wheel'

function normalize(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

// Build the small vocabulary once. An existing search keeps its meaning
// across a language change, including for pieces with a custom name.
type Keyword = Extract<MessageKey, `${'term' | 'weather' | 'categories' | 'category'}.${string}`>
const aliases = new Map<Keyword, string>()
const hanWords = new Set<string>()
for (const key of Object.keys(en) as MessageKey[]) {
  if (!/^(term|weather|categories|category)\./.test(key)) continue
  const keyword = key as Keyword
  const labels = languageCodes.map((code) => languages[code].messages[keyword])
  aliases.set(keyword, labels.join(' '))
  for (const label of labels) if (/^\p{Script=Han}{2,}$/u.test(label)) hanWords.add(label)
}
// Split only known terms, longest first (藏蓝色 before 蓝色). Do not break
// arbitrary names into individual characters, even on older mobile browsers.
const hanTerms = new RegExp(
  `(${[...hanWords].sort((a, b) => b.length - a.length).join('|')})`,
  'gu',
)
const termsFor = (value: Term) => aliases.get(`term.${value}`)

function pieceWords(piece: Piece) {
  const colors = swatches(piece).flatMap(({ hex, family, name }) => [
    hex,
    termsFor(family),
    termsFor(name),
    family === 'gray' ? 'grey' : '',
  ])
  return [
    piece.name,
    aliases.get(`category.${piece.category}`),
    aliases.get(`categories.${piece.category}`),
    termsFor(piece.style),
    termsFor(piece.tone),
    aliases.get(`weather.${piece.weather}`),
    ...(piece.seasons ?? []).map(termsFor),
    ...(piece.occasions ?? []).map(termsFor),
    ...colors,
  ].join(' ')
}

// Parse once per search. A saved look can match across its name, plan and
// garments, so “winter red boots” needn't all describe the same piece.
function search<T>(query: string, read: (item: T) => string) {
  const terms = normalize(query)
    .split(/[\s\p{Pd}·、，]+/u)
    .flatMap((word) => word.split(hanTerms))
    .filter(Boolean)
  return (item: T) => {
    if (!terms.length) return true
    const words = normalize(read(item))
    return terms.every((term) => words.includes(term))
  }
}

export function pieceSearch(query: string) {
  return search(query, pieceWords)
}

function lookWords({ name, pieces, preferences }: Look) {
  return [
    name,
    preferences.occasion && termsFor(preferences.occasion),
    preferences.season && termsFor(preferences.season),
    ...pieces.map(pieceWords),
  ].join(' ')
}

export function lookSearch(query: string) {
  return search(query, lookWords)
}

// Date labels and piece words are stable for an immutable calendar record.
// Repeated keystrokes share the vocabulary while the record is still in use.
const dayWords = new WeakMap<CalendarEntry, { language: string; text: string }>()
export function daySearch(query: string) {
  const language = locale()
  return search<CalendarEntry>(query, (day) => {
    const cached = dayWords.get(day)
    if (cached?.language === language) return cached.text
    const text = [dateLabel(day.date, 'full'), day.date, lookWords(day.look)].join(' ')
    dayWords.set(day, { language, text })
    return text
  })
}

export const sortNames = {
  newest: 'sort.newest',
  oldest: 'sort.oldest',
  name: 'sort.name',
  color: 'sort.color',
  personal: 'sort.personal',
  least: 'sort.least',
  most: 'sort.most',
} as const
export interface ClosetOrder {
  profile?: ColorProfile
  wears?: ReadonlyMap<string, Wear>
  language?: string
}
export interface ClosetFilter {
  category: Category | 'all'
  query: string
  sort: keyof typeof sortNames
  color?: Family
  near?: string
  season?: Season
  occasion?: Occasion
}
export const defaultFilter: ClosetFilter = { category: 'all', query: '', sort: 'newest' }
const hasColor = (p: Piece, family: Family) => swatches(p).some((shade) => shade.family === family)
// A photographed shade can straddle a family boundary. Compare the actual
// lightness and chroma of both swatches, even on a patterned garment.
export function nearShade(hex: string) {
  const target = colorInfo(hex)
  return (piece: Piece) =>
    swatches(piece).some((shade) => squaredDistance(shade, target) <= 0.09 ** 2)
}
const colorOrder = (p: Piece) =>
  p.colors?.[0] ? families.indexOf(swatches(p)[0].family) : families.length

export function closetPalette(pieces: Piece[]) {
  const colors = new Map<Family, string>()
  for (const piece of pieces)
    for (const { family, hex } of swatches(piece)) {
      if (!colors.has(family)) colors.set(family, hex)
    }
  return colors
}

export function closetResults(
  pieces: Piece[],
  { category, query, color, near, season, occasion, sort }: ClosetFilter,
  { profile, wears, language = locale() }: ClosetOrder = {},
) {
  const matches = pieceSearch(query)
  const similar = near && nearShade(near)
  const results = pieces.filter(
    (p) =>
      (category === 'all' || p.category === category) &&
      (!color || hasColor(p, color)) &&
      (!similar || similar(p)) &&
      (!season || p.seasons?.includes(season)) &&
      (!occasion || p.occasions?.includes(occasion)) &&
      matches(p),
  )
  // Sorting changes order only. Leave unmeasured garments together and
  // preserve the source order for equal colors or identical wear histories.
  if (sort === 'personal' && profile)
    return results.sort((a, b) => (faceScore(b, profile) ?? -1) - (faceScore(a, profile) ?? -1))
  if ((sort === 'most' || sort === 'least') && wears) {
    const direction = sort === 'most' ? -1 : 1
    return results.sort((a, b) => {
      const left = wears.get(a.id),
        right = wears.get(b.id)
      const count = (left?.count ?? 0) - (right?.count ?? 0)
      if (count !== 0) return direction * count
      if (!left || !right || left.last === right.last) return 0
      return direction * (left.last < right.last ? -1 : 1)
    })
  }
  if (sort === 'oldest') return results.reverse()
  if (sort === 'name') {
    const byName = new Intl.Collator(language, { sensitivity: 'base', numeric: true })
    return results.sort((a, b) => byName.compare(a.name, b.name))
  }
  if (sort === 'color') return results.sort((a, b) => colorOrder(a) - colorOrder(b))
  return results
}

export function reveal(filter: ClosetFilter, piece: Piece): ClosetFilter {
  const { query, category, color, near, season, occasion } = filter
  if (closetResults([piece], filter).length) return filter
  return {
    ...filter,
    category: category === 'all' ? category : piece.category,
    query: pieceSearch(query)(piece) ? query : '',
    color: color && hasColor(piece, color) ? color : undefined,
    near: near && nearShade(near)(piece) ? near : undefined,
    season: season && piece.seasons?.includes(season) ? season : undefined,
    occasion: occasion && piece.occasions?.includes(occasion) ? occasion : undefined,
  }
}
