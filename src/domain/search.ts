import type { Wear } from './calendar'
import { colorInfo, type Family, families, squaredDistance } from './color'
import { plurals } from './labels'
import { faceScore } from './personal'
import type { Category, ColorProfile, Look, Occasion, Piece, Season } from './types'
import { swatches } from './wheel'

function normalize(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

function pieceWords(piece: Piece) {
  const colors = swatches(piece).flatMap(({ hex, family, name }) => {
    return [hex, family, name, ...(family === 'gray' ? ['grey'] : [])]
  })
  return [
    piece.name,
    plurals[piece.category],
    piece.style,
    piece.tone,
    piece.weather,
    ...colors,
    ...(piece.seasons ?? []),
    ...(piece.occasions ?? []),
  ].join(' ')
}

// Parse once per search. A saved look can match across its name, plan and
// garments, so “winter red boots” needn't all describe the same piece.
function search<T>(query: string, read: (item: T) => string) {
  const terms = normalize(query)
    .split(/[\s\p{Pd}·]+/u)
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

export function lookSearch(query: string) {
  return search<Look>(query, ({ name, pieces, preferences }) =>
    [name, preferences.occasion, preferences.season, ...pieces.map(pieceWords)].join(' '),
  )
}

export const sortNames = {
  newest: 'Newest first',
  oldest: 'Oldest first',
  name: 'Name (A–Z)',
  color: 'Main color',
  personal: 'My colors first',
  least: 'Least worn',
  most: 'Most worn',
}
export interface ClosetOrder {
  profile?: ColorProfile
  wears?: ReadonlyMap<string, Wear>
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
const byName = new Intl.Collator('en', { sensitivity: 'base', numeric: true })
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
  { profile, wears }: ClosetOrder = {},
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
  if (sort === 'name') return results.sort((a, b) => byName.compare(a.name, b.name))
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
