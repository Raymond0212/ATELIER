import { t } from '../i18n'
import { emptyOutfit, optionalRow, rowsFor } from './outfit'
import { pairColorScore } from './palette'
import { faceScore, personalColor } from './personal'
import type {
  Climate,
  ColorProfile,
  Outfit,
  Piece,
  Preferences,
  Selection,
  Style,
  Tone,
} from './types'

type Affinity<K extends string> = Record<K, Record<K, number>>
const styleScores: Affinity<Style> = {
  casual: { casual: 100, smart: 82, street: 84 },
  smart: { casual: 82, smart: 100, street: 34 },
  street: { casual: 84, smart: 34, street: 100 },
}
// A casual piece can complement a smart one. It is less useful than a smart
// piece when the wearer has explicitly requested a smart outfit.
const styleTarget: Affinity<Style> = {
  casual: { casual: 100, smart: 54, street: 58 },
  smart: { casual: 54, smart: 100, street: 14 },
  street: { casual: 58, smart: 14, street: 100 },
}
const colorScores: Affinity<Tone> = {
  neutral: { neutral: 96, earth: 100, cool: 100, warm: 100 },
  earth: { neutral: 100, earth: 96, cool: 92, warm: 92 },
  cool: { neutral: 100, earth: 92, cool: 96, warm: 58 },
  warm: { neutral: 100, earth: 92, cool: 58, warm: 96 },
}
const weatherScores: Affinity<Climate> = {
  mild: { mild: 100, warm: 88, cool: 88 },
  warm: { mild: 88, warm: 100, cool: 44 },
  cool: { mild: 88, warm: 44, cool: 100 },
}
const weatherTarget: Affinity<Climate> = {
  mild: { mild: 100, warm: 68, cool: 68 },
  warm: { mild: 68, warm: 100, cool: 14 },
  cool: { mild: 68, warm: 14, cool: 100 },
}

export interface Factors {
  style: number
  color: number
  weather: number
}
export interface Match extends Factors {
  total: number
  reason: string
}
export const weights = { style: 40, color: 35, weather: 25 }

function compare(
  a: Piece,
  b: Piece,
  { style, weather, palette }: Preferences,
  profile?: ColorProfile,
): Factors {
  const base =
    pairColorScore(a, b, palette) ??
    (a.colors || b.colors
      ? Math.round(colorScores[a.tone][b.tone] * 0.65 + 23)
      : colorScores[a.tone][b.tone])
  return {
    style:
      style === 'all'
        ? styleScores[a.style][b.style]
        : (styleTarget[style][a.style] + styleTarget[style][b.style]) / 2,
    color: profile ? personalColor(base, a, b, profile) : base,
    weather:
      weather === 'all'
        ? weatherScores[a.weather][b.weather]
        : (weatherTarget[weather][a.weather] + weatherTarget[weather][b.weather]) / 2,
  }
}

function weighted(factors: Factors) {
  return (
    factors.style * weights.style +
    factors.color * weights.color +
    factors.weather * weights.weather
  )
}

export function match(
  pieces: Piece[],
  preferences: Preferences,
  profile?: ColorProfile,
): Match | null {
  if (pieces.length < 2) return null
  const scores = { style: 0, color: 0, weather: 0 }
  let pairs = 0
  for (let i = 0; i < pieces.length; i++) {
    for (let j = 0; j < i; j++) {
      const pair = compare(pieces[i], pieces[j], preferences, profile)
      scores.style += pair.style
      scores.color += pair.color
      scores.weather += pair.weather
      pairs++
    }
  }
  const style = Math.round(scores.style / pairs)
  const color = Math.round(scores.color / pairs)
  const weather = Math.round(scores.weather / pairs)
  const total = Math.round(weighted(scores) / (100 * pairs))
  let reason = t('score.mixed')
  if (weather < 70) reason = t('score.seasons')
  else if (style < 70) reason = t('score.style')
  else if (color < 86) reason = t('score.color')
  else if (style === 100) {
    const shared = { smart: t('score.smart'), casual: t('score.casual'), street: t('score.street') }
    reason = shared[pieces[0].style]
  } else if (color >= 96) reason = t('score.tonal')
  else if (style >= 90) reason = t('score.cohesive')
  else if (weather >= 95) reason = t('score.balance')
  return { style, color, weather, total, reason }
}

function activeCategories(selection: Selection) {
  return rowsFor(selection.outfit).filter(
    (category) => !optionalRow(category) || selection.outfit[category] !== null,
  )
}

// Honor the requested temperature first. Within the wearable pool,
// prefer matching tags. Missing tags rank above contradictory ones.
// One explicit match outweighs the absence of a second tag.
export function tagRank(piece: Piece, { season, occasion }: Preferences) {
  function rank<T>(tags: T[] | undefined, requested: T | undefined) {
    return !requested || !tags?.length ? 0 : tags.includes(requested) ? 2 : -1
  }
  return rank(piece.occasions, occasion) + rank(piece.seasons, season)
}

export function eligiblePieces(pool: Piece[], preferences: Preferences) {
  const { weather, occasion, season } = preferences
  let options = pool
  if (weather === 'cool' || weather === 'warm') {
    const allowed = pool.filter((p) => p.weather === weather || p.weather === 'mild')
    if (allowed.length) options = allowed
  }
  if ((!occasion && !season) || options.length < 2) return options
  let best = -Infinity
  for (const piece of options) best = Math.max(best, tagRank(piece, preferences))
  return options.filter((piece) => tagRank(piece, preferences) === best)
}

// Keep the current piece first. Two colors in the same family can differ
// enough in lightness to change the result, so deduplicate exact swatches only.
function candidates(closet: Piece[], selection: Selection) {
  return activeCategories(selection)
    .map((category) => {
      const pool = closet.filter((p) => p.category === category)
      const current = pool.find((p) => p.id === selection.outfit[category])
      if (selection.locks.includes(category)) return current ? [current] : []
      const profiles = new Map<string, Piece>()
      for (const piece of eligiblePieces(
        current ? [current, ...pool] : pool,
        selection.preferences,
      )) {
        const key = [piece.style, piece.tone, piece.weather, ...(piece.colors ?? [])].join('/')
        if (!profiles.has(key)) profiles.set(key, piece)
      }
      return Array.from(profiles.values())
    })
    .filter((pool) => pool.length > 0)
    .sort((a, b) => a.length - b.length)
}

function outfitFor(look: Piece[]): Outfit {
  const result = emptyOutfit()
  for (const p of look) result[p.category] = p.id
  return result
}

// Exact enumeration is cheap for a normal closet. With hundreds of distinct
// colors, minimize loss one row at a time from several deterministic starts.
// The first starts at the current look. Every pass considers every garment.
function refineLarge(pools: Piece[][], { preferences, profile }: Selection) {
  let best: Piece[] = []
  let bestLoss = Infinity
  const pairLoss = (a: Piece, b: Piece) => 10_000 - weighted(compare(a, b, preferences, profile))
  const starts = 6
  for (let seed = 0; seed < starts; seed++) {
    const look = pools.map((pool) => pool[Math.floor((pool.length * seed) / starts)])
    function loss(candidate: Piece) {
      let sum = 0
      for (const other of look)
        if (other.category !== candidate.category) sum += pairLoss(candidate, other)
      return sum
    }
    for (let pass = 0; pass < 5; pass++) {
      let changed = false
      for (const [row, options] of pools.entries()) {
        let minimum = loss(look[row])
        for (const candidate of options) {
          const cost = loss(candidate)
          if (cost >= minimum) continue
          minimum = cost
          look[row] = candidate
          changed = true
        }
      }
      if (!changed) break
    }
    const total = look.reduce((sum, piece) => sum + loss(piece), 0)
    if (total < bestLoss) {
      best = look
      bestLoss = total
    }
  }
  return outfitFor(best)
}

export function bestFit(closet: Piece[], selection: Selection): Outfit {
  const pools = candidates(closet, selection)
  if (pools.reduce((size, options) => size * options.length, 1) > 400_000)
    return refineLarge(pools, selection)
  let result = outfitFor([])
  if (pools.length === 1) {
    const rank = (piece: Piece) =>
      weighted({
        ...compare(piece, piece, selection.preferences),
        color: faceScore(piece, selection.profile) ?? 0,
      })
    const best = pools[0].reduce((a, b) => (rank(b) > rank(a) ? b : a))
    result[best.category] = best.id
    return result
  }
  const trial: Piece[] = []
  let bestLoss = Number.POSITIVE_INFINITY
  // Each pair contributes a non-negative loss. A partial look that has already
  // lost more than our best complete one cannot improve it by adding a piece.
  function search(depth: number, loss: number) {
    if (depth === pools.length) {
      bestLoss = loss
      result = outfitFor(trial)
      return
    }
    for (const piece of pools[depth]) {
      let nextLoss = loss
      for (const other of trial) {
        nextLoss +=
          10_000 - weighted(compare(other, piece, selection.preferences, selection.profile))
        if (nextLoss >= bestLoss) break
      }
      if (nextLoss >= bestLoss) continue
      trial.push(piece)
      search(depth + 1, nextLoss)
      trial.pop()
    }
  }
  search(0, 0)
  return result
}

export function shuffle(closet: Piece[], selection: Selection, random = Math.random): Outfit {
  const result = { ...selection.outfit }
  const choices = activeCategories(selection)
    .filter((category) => !selection.locks.includes(category))
    .map((category) =>
      eligiblePieces(
        closet.filter((piece) => piece.category === category),
        selection.preferences,
      ).filter((piece) => result[category] !== piece.id),
    )
    .filter((pool) => pool.length)
  const guaranteed = Math.floor(random() * choices.length)
  choices.forEach((pool, i) => {
    if (i !== guaranteed && random() < 0.35) return
    const piece = pool[Math.floor(random() * pool.length)]
    result[piece.category] = piece.id
  })
  return result
}
