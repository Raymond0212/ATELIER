import { locale, t } from '../i18n'
import { term, weatherName } from './labels'
import { match, tagRank, weights } from './matching'
import { explainPalette } from './palette'
import { faceScore, frameNote } from './personal'
import type { Category, Piece, Preferences, Wardrobe } from './types'
import { currentPieces } from './wardrobe'

function list(items: string[]) {
  return new Intl.ListFormat(locale(), { style: 'long', type: 'conjunction' }).format(items)
}

function palette(pieces: Piece[]) {
  const tones = new Set(pieces.map((p) => p.tone))
  if (tones.has('cool') && tones.has('warm')) {
    return t('advice.warmCool')
  }
  if (tones.size === 1) return t('advice.palette', { tone: term(pieces[0].tone) })
  const accent = [...tones].filter((tone) => tone !== 'neutral')
  if (tones.has('neutral')) return t('advice.neutral', { tones: list(accent.map(term)) })
  return t('advice.earth', { tone: term(tones.has('warm') ? 'warm' : 'cool') })
}

export function matchNotes(pieces: Piece[], preferences: Preferences) {
  const styles = new Set(pieces.map((p) => p.style))
  const seasons = [...new Set(pieces.map((p) => p.weather))]
  let style = t('advice.smartCasual')
  if (styles.size === 1) style = t('advice.style', { style: term(pieces[0].style) })
  else if (styles.has('street')) {
    style = styles.has('smart') ? t('advice.smartStreet') : t('advice.casualStreet')
  }
  let weather =
    seasons.length === 1
      ? t('advice.weather', { weather: weatherName(seasons[0]) })
      : t('advice.mixedWeather', { weather: list(seasons.map(weatherName)) })
  if (preferences.style !== 'all') {
    const count = pieces.filter((p) => p.style === preferences.style).length
    style = count
      ? t('advice.styleCount', { count, total: pieces.length, style: term(preferences.style) })
      : t('advice.noStyle', { style: term(preferences.style) })
  }
  if (preferences.weather !== 'all') {
    const count = pieces.filter((p) => p.weather === preferences.weather).length
    weather = count
      ? t('advice.weatherCount', {
          count,
          total: pieces.length,
          weather: weatherName(preferences.weather),
        })
      : t('advice.noWeather', { weather: weatherName(preferences.weather) })
  }
  const finding = explainPalette(pieces, preferences)
  return { style, weather, color: finding?.detail ?? palette(pieces) }
}

// Keep the look's silhouette, pins and any explicit weather preference.
export function canSuggest(state: Wardrobe, current: Piece | undefined, piece: Piece) {
  if (!current || piece.category !== current.category) return false
  if (piece.id === current.id) return true
  if (state.locks.includes(piece.category)) return false
  if (tagRank(piece, state.preferences) < tagRank(current, state.preferences)) return false
  const weather = state.preferences.weather
  if (weather === 'all' || piece.weather === weather) return true
  if (current.weather === weather) return false
  return weather === 'mild' || piece.weather === 'mild'
}

function* swaps(state: Wardrobe, row?: Category) {
  const pieces = currentPieces(state)
  for (const piece of state.closet) {
    const { category, id } = piece
    const current = pieces.find((p) => p.category === category)
    if (!current || id === current.id) continue
    if (row ? category !== row : !canSuggest(state, current, piece)) continue
    const look = pieces.map((p) => (p.category === category ? piece : p))
    yield { piece, total: match(look, state.preferences, state.profile)?.total ?? null }
  }
}

// An explicit comparison can inspect a locked row. Automatic suggestions
// always honor locks and only offer an improvement in the displayed score.
export function rankSwaps(state: Wardrobe, row: Category) {
  return [...swaps(state, row)].sort((a, b) => (b.total ?? 0) - (a.total ?? 0))
}

export function suggestSwap(state: Wardrobe) {
  const score = match(currentPieces(state), state.preferences, state.profile)
  if (!score) return null
  let best: { piece: Piece; total: number } | null = null
  for (const { piece, total } of swaps(state)) {
    if (total !== null && total > (best?.total ?? score.total)) best = { piece, total }
  }
  return best
}

// Explain the change a person would actually see. The candidate can only
// benefit from pairs that include it, so isolate those pairs for the copy.
export function swapReason(state: Wardrobe, candidate: Piece) {
  const current = currentPieces(state)
  const previous = current.find((p) => p.category === candidate.category)
  if (!previous) return ''
  const future = current.map((p) => (p === previous ? candidate : p))
  const before = match(current, state.preferences, state.profile)
  const after = match(future, state.preferences, state.profile)
  if (!before || !after) return ''
  const gains = {
    style: (after.style - before.style) * weights.style,
    color: (after.color - before.color) * weights.color,
    weather: (after.weather - before.weather) * weights.weather,
  }
  if (gains.color >= Math.max(gains.style, gains.weather)) {
    if (state.profile) {
      const projected = faceScore(candidate, state.profile)
      const prior = faceScore(previous, state.profile)
      if (projected !== null && projected > (prior ?? 65) + 10)
        return frameNote(candidate, state.profile)
    }
    const finding = current
      .filter((piece) => piece !== previous)
      .map((other) => explainPalette([candidate, other], state.preferences))
      .filter((finding) => finding !== null)
      .sort((a, b) => b.rank - a.rank)[0]
    if (finding) {
      const other = finding.second.piece.name
      switch (finding.kind) {
        case 'echo':
          return finding.detail
        case 'contrast':
          return t('advice.contrast', { name: other })
        case 'tonal':
          return t('advice.echo', {
            color: term(finding.first.shade.name),
            other: term(finding.second.shade.name),
            name: other,
          })
        case 'complementary':
          return t('advice.complement', {
            color: term(finding.first.shade.name),
            other: term(finding.second.shade.name),
            name: other,
          })
        case 'analogous':
          return t('advice.analogous', {
            color: term(finding.first.shade.name),
            other: term(finding.second.shade.name),
            name: other,
          })
        case 'neutral':
          return finding.detail
        case 'mixed':
          return t('advice.balance', { color: term(finding.first.shade.name), name: other })
      }
    }
    return t('advice.tone', { tone: term(candidate.tone) })
  }
  if (gains.weather > gains.style)
    return t('advice.suits', { weather: weatherName(candidate.weather) })
  return candidate.style === state.preferences.style
    ? t('advice.preference', { style: term(candidate.style) })
    : t('advice.works', { style: term(candidate.style) })
}
