import { match, tagRank, weights } from './matching'
import { explainPalette } from './palette'
import { faceScore, frameNote } from './personal'
import type { Category, Piece, Preferences, Wardrobe } from './types'
import { currentPieces } from './wardrobe'

const list = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' })

function palette(pieces: Piece[]) {
  const tones = new Set(pieces.map((p) => p.tone))
  if (tones.has('cool') && tones.has('warm')) {
    return 'Warm and cool tones add contrast. A neutral piece can soften the mix.'
  }
  if (tones.size === 1) return `The pieces share a palette of ${pieces[0].tone} tones.`
  const accent = [...tones].filter((tone) => tone !== 'neutral')
  if (tones.has('neutral')) return `Neutrals bring out the ${list.format(accent)} tones.`
  return `Earth tones pair well with the ${tones.has('warm') ? 'warm' : 'cool'} accents.`
}

export function matchNotes(pieces: Piece[], preferences: Preferences) {
  const styles = new Set(pieces.map((p) => p.style))
  const seasons = [...new Set(pieces.map((p) => p.weather))]
  let style = 'The smart pieces dress up the casual ones.'
  if (styles.size === 1) style = `Every piece shares a ${pieces[0].style} style.`
  else if (styles.has('street')) {
    style = styles.has('smart')
      ? 'Streetwear adds contrast to the smart pieces.'
      : 'The casual pieces pair easily with streetwear.'
  }
  let weather =
    seasons.length === 1
      ? `Every piece suits ${seasons[0]} weather.`
      : `This look mixes pieces for ${list.format(seasons)} days.`
  if (preferences.style !== 'all') {
    const count = pieces.filter((p) => p.style === preferences.style).length
    style = count
      ? `${count} of ${pieces.length} pieces ${count === 1 ? 'fits' : 'fit'} your ${preferences.style} style.`
      : `None of these pieces are tagged ${preferences.style}.`
  }
  if (preferences.weather !== 'all') {
    const count = pieces.filter((p) => p.weather === preferences.weather).length
    weather = count
      ? `${count} of ${pieces.length} pieces ${count === 1 ? 'suits' : 'suit'} ${preferences.weather} weather.`
      : `None of these pieces are tagged for ${preferences.weather} days.`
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
          return `This creates a clearer light–dark contrast with “${other}”.`
        case 'tonal':
          return `Its ${finding.first.shade.name} echoes the ${finding.second.shade.name} in “${other}”.`
        case 'complementary':
          return `Its ${finding.first.shade.name} brings out the complementary ${finding.second.shade.name} in “${other}”.`
        case 'analogous':
          return `Its ${finding.first.shade.name} sits next to the ${finding.second.shade.name} of “${other}” on the color wheel.`
        case 'neutral':
          return finding.detail
        case 'mixed':
          return `Its ${finding.first.shade.name} changes the balance with “${other}”.`
      }
    }
    return `Its ${candidate.tone} tone works with more of the tones in this look.`
  }
  if (gains.weather > gains.style)
    return `It suits ${candidate.weather} days and brings the weather tags closer together.`
  return candidate.style === state.preferences.style
    ? `It matches your ${candidate.style} preference.`
    : `Its ${candidate.style} style works with more of the pieces in this look.`
}
