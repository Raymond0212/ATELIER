import { t } from '../i18n'
import { colorInfo, squaredDistance } from './color'
import { term } from './labels'
import type { ColorProfile, Piece } from './types'
import { type Shade, shadeOf, swatches } from './wheel'

export function nearFace(piece: Piece) {
  return (
    (piece.category === 'top' ||
      piece.category === 'dress' ||
      piece.category === 'outerwear' ||
      piece.category === 'hat') &&
    !!piece.colors?.length
  )
}

// A shade in the comparison tray is an example. Only offer an actual
// garment when its main fabric is reasonably close in Oklab.
export function closestFabric(pieces: Piece[], hex: string) {
  const target = colorInfo(hex)
  let best: Piece | undefined
  let distance = 0.125 ** 2
  for (const piece of pieces) {
    if (!nearFace(piece)) continue
    const next = squaredDistance(target, swatches(piece)[0])
    if (next < distance) {
      best = piece
      distance = next
    }
  }
  return best
}

// The swatch is a display reference chosen by the wearer. Distance describes
// visual separation, never health, identity, skin type, or attractiveness.
function separation(reference: ReturnType<typeof colorInfo>, shade: Shade) {
  const light = shade.l - reference.l
  const chromatic = Math.hypot(shade.a - reference.a, shade.b - reference.b)
  return { light, difference: Math.hypot(light, 1.28 * chromatic) }
}

export function warmthOf(shade: Shade) {
  if (shade.angle === null) return null
  if (shade.angle <= 124 || shade.angle >= 352) return 'warm'
  if (shade.angle >= 168 && shade.angle <= 303) return 'cool'
  return null
}

function affinity(shade: Shade, profile: ColorProfile) {
  const { difference } = separation(colorInfo(profile.swatch), shade)
  // Product targets for a gentle, medium or pronounced transition. Similar
  // effects share a range, so a single camera value cannot dictate the look.
  const delta =
    profile.effect === 'bold'
      ? Math.max(0, 0.45 - difference)
      : Math.abs(difference - (profile.effect === 'soft' ? 0.105 : 0.26))
  const fit = 100 - Math.min(85, Math.max(0, delta - 0.035) * 245)
  const preference = profile.warmth
  const temperature = warmthOf(shade)
  const warmth = temperature === null ? 65 : temperature === preference ? 100 : 20
  const tonalFit = preference === 'any' ? fit : 0.72 * fit + 0.28 * warmth
  if (!profile.intensity) return tonalFit
  // Keep warmth, value and clarity independent. A dark fabric can be vivid.
  const clarity = Math.min(1, Math.max(0, (shade.c - 0.035) / 0.09))
  const intensity = profile.intensity === 'clear' ? clarity : 1 - clarity
  return 0.8 * tonalFit + 20 * intensity
}

const scored = new WeakMap<ColorProfile, WeakMap<Piece, number>>()
export function faceScore(piece: Piece, profile?: ColorProfile): number | null {
  if (!profile || !nearFace(piece)) return null
  let byPiece = scored.get(profile)
  if (!byPiece) {
    byPiece = new WeakMap()
    scored.set(profile, byPiece)
  }
  const cached = byPiece.get(piece)
  if (cached !== undefined) return cached
  const result = affinity(swatches(piece)[0], profile)
  byPiece.set(piece, result)
  return result
}

export function personalColor(base: number, a: Piece, b: Piece, profile: ColorProfile) {
  let total = base,
    weight = 1
  for (const piece of [a, b]) {
    const personal = faceScore(piece, profile)
    if (personal === null) continue
    const influence = piece.category === 'hat' ? 0.38 : 0.8
    total += personal * influence
    weight += influence
  }
  return Math.round(total / weight)
}

function contrastLabel(difference: number) {
  return difference < 0.18 ? 'soft' : difference < 0.35 ? 'moderate' : 'bold'
}
export function contrastWithSkin(hex: string, profile: ColorProfile) {
  return contrastLabel(separation(colorInfo(profile.swatch), shadeOf(hex)).difference)
}

export function targetContrast(profile: ColorProfile) {
  return profile.effect === 'balanced' ? 'moderate' : profile.effect
}

export function contrastExample(profile: ColorProfile, paints: string[]) {
  return paints
    .filter((hex) => contrastWithSkin(hex, profile) === targetContrast(profile))
    .map((hex) => ({ hex, fit: affinity(shadeOf(hex), profile) }))
    .sort((a, b) => b.fit - a.fit)[0]?.hex
}

export function frameNote(piece: Piece, profile: ColorProfile) {
  if (!nearFace(piece)) return ''
  const shade = swatches(piece)[0]
  const { light, difference } = separation(colorInfo(profile.swatch), shade)
  const intensity = contrastLabel(difference)
  const change =
    Math.abs(light) < 0.075
      ? t('depth.similar')
      : light > 0
        ? t('depth.lighter')
        : t('depth.darker')
  const warmth = warmthOf(shade)
  const extra =
    warmth && profile.warmth === warmth ? t('personal.warmth', { warmth: term(warmth) }) : ''
  return t('personal.frame', {
    color: term(shade.name),
    name: piece.name,
    comparison: change,
    level: term(intensity),
    extra,
  })
}

// Each row offers several depths of one color family. Choose at most one
// from each for a diverse, clearly labeled set of examples.
const references = [
  ['#35181e', '#74323c', '#b13243', '#da6262', '#efafa3', '#ffe9e4'],
  ['#36241c', '#7d3a20', '#c36239', '#e49667', '#f6be8c', '#fee4ca'],
  ['#3a2c19', '#8c6531', '#c29141', '#edc54e', '#f0df86', '#fcf2c9'],
  ['#292e1b', '#4d5c31', '#848b4b', '#acb275', '#d5dbab', '#f1f1da'],
  ['#102f28', '#255548', '#3e8860', '#83ad89', '#b1daba', '#e2f2de'],
  ['#0b272e', '#144d59', '#26817e', '#74b7ac', '#a1d4d3', '#e0f0ef'],
  ['#14233a', '#27456c', '#356fa8', '#669bc4', '#afcfec', '#e6f1fd'],
  ['#251e3a', '#473d83', '#6456a0', '#9b95d5', '#c2bceb', '#ece9fa'],
  ['#331932', '#663361', '#93487c', '#c580a6', '#e2b2cc', '#f8e2ed'],
  ['#1d1916', '#5c4234', '#82634c', '#b18f70', '#d4bd9e', '#f7eedd'],
  ['#151719', '#323437', '#585854', '#91918d', '#c1c1c1', '#faf9f6'],
].map((row) => row.map(shadeOf))
export function referenceColors(profile: ColorProfile) {
  const candidates = references.map(
    (row) =>
      row
        .map((shade) => ({ shade, score: affinity(shade, profile) }))
        .sort((a, b) => b.score - a.score)[0],
  )
  // Many colors meet the bold target equally well. Break ties by choosing
  // the most distinct swatch so the order of our paint rows can't bias the tray.
  const selected: Shade[] = []
  function spread(shade: Shade) {
    if (!selected.length) return shade.c
    return Math.min(...selected.map((other) => squaredDistance(shade, other)))
  }
  while (selected.length < 6 && candidates.length) {
    candidates.sort((a, b) => b.score - a.score || spread(b.shade) - spread(a.shade))
    selected.push(candidates[0].shade)
    candidates.shift()
  }
  return selected.sort((a, b) => a.l - b.l).map((shade) => shade.hex)
}
