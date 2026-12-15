import { squaredDistance } from './color'
import type { Preferences } from './types'
import { hueGap, type Sample, wrap } from './wheel'

export type PaletteChoice = NonNullable<Preferences['palette']>
export const relationshipNames = {
  tonal: 'Tonal dressing',
  analogous: 'Analogous colors',
  complementary: 'Complementary colors',
  split: 'Split-complementary',
  triadic: 'Triadic color',
  echo: 'A repeated accent',
  contrast: 'Light and dark',
  neutral: 'A neutral base',
  mixed: 'Color balance',
} as const
export type Relationship = keyof typeof relationshipNames
export type Lesson = Exclude<Relationship, 'mixed'>
export interface Finding {
  kind: Relationship
  first: Sample
  second: Sample
  third?: Sample
  rank: number
}

// One pair can be both tonal and high contrast. Preserve both readings when
// browsing guides. Rank only determines which to explain first in a look.
export function pairFinding(
  first: Sample,
  second: Sample,
  mode: PaletteChoice,
  requested?: Relationship,
): Finding | null {
  if (first.piece.category === second.piece.category || (first.accent && second.accent)) return null
  const relation = colorRelation(first, second, mode, requested)
  return relation ? { ...relation, first, second } : null
}

// A fabric can be compared before it belongs to a garment. Keeping that
// shape separate prevents a transient sample acquiring a wardrobe ID.
type Fabric = Pick<Sample, 'shade' | 'accent'> & Partial<Pick<Sample, 'piece'>>
type Relation = Pick<Finding, 'kind' | 'rank'>

export function colorRelation(
  first: Fabric,
  second: Fabric,
  mode: PaletteChoice,
  requested?: Relationship,
): Relation | null {
  const a = first.shade,
    b = second.shade
  const distance = hueGap(a, b)
  const light = Math.abs(a.l - b.l)
  const detail = first.accent || second.accent
  const quiet = mode === 'quiet'
  let best: Relation | null = null
  function consider(kind: Relationship, score: number) {
    if (requested && requested !== kind) return
    const rank = score - (detail && kind !== 'complementary' && kind !== 'echo' ? 1.5 : 0)
    if (!best || best.rank < rank) best = { kind, rank }
  }
  if (
    detail &&
    ((distance !== null && distance <= 18 && light <= 0.23 && Math.abs(a.c - b.c) < 0.1) ||
      squaredDistance(a, b) < 0.075 ** 2)
  )
    consider('echo', (quiet ? 9 : 6) - light)
  if (distance === null) {
    consider('neutral', 1 + Math.max(0, 0.3 - light))
  } else {
    if (distance <= 20) consider('tonal', (quiet ? 7 : 3) + Math.min(0.32, light))
    else if (distance <= 65) consider('analogous', (quiet ? 6 : 3) - Math.abs(distance - 40) / 100)
    else if (distance >= 154)
      consider('complementary', (quiet ? 4 : 8) + distance / 200 + (detail ? 0.4 : 0))
  }
  if (light >= 0.3) consider('contrast', (quiet ? 3 : 7) + light)
  consider('mixed', 0)
  return best
}

// Read clockwise from the base hue. The two other colors must occupy both
// separate branches, with enough distance from each other to read as a trio.
export function trioFinding(a: Sample, b: Sample, c: Sample): Finding | null {
  if (
    a.piece.category === b.piece.category ||
    b.piece.category === c.piece.category ||
    a.piece.category === c.piece.category
  )
    return null
  if (Number(a.accent) + Number(b.accent) + Number(c.accent) > 1) return null
  const trio = [a, b, c]
  if (trio.some((item) => item.shade.strength < 0.2)) return null
  for (let i = 0; i < 3; i++) {
    const first = trio[i]
    let second = trio[(i + 1) % 3],
      third = trio[(i + 2) % 3]
    const angle = first.shade.angle as number
    let u = wrap((second.shade.angle as number) - angle)
    let v = wrap((third.shade.angle as number) - angle)
    if (u > v) {
      ;[u, v] = [v, u]
      ;[second, third] = [third, second]
    }
    const triadError = Math.max(Math.abs(u - 120), Math.abs(v - 240), Math.abs(v - u - 120))
    const splitError = Math.max(Math.abs(u - 150), Math.abs(v - 210), Math.abs(v - u - 60))
    const kind = triadError <= 24 ? 'triadic' : splitError <= 22 ? 'split' : null
    if (!kind) continue
    const rank =
      11 - Math.min(triadError, splitError) / 30 - (trio.some((item) => item.accent) ? 0.5 : 0)
    return { kind, first, second, third, rank }
  }
  return null
}

export function findingSamples({ first, second, third }: Finding) {
  return third ? [first, second, third] : [first, second]
}

export function reference(sample: Fabric) {
  if (!sample.piece) return `this ${sample.shade.name} shade`
  // Auto-named pieces already contain the shade in their title.
  if (!sample.accent && sample.piece.name.toLowerCase().startsWith(`${sample.shade.name} `))
    return `“${sample.piece.name}”`
  return `the ${sample.shade.name}${sample.accent ? ' accent' : ''} in “${sample.piece.name}”`
}
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export function describe({
  kind,
  first,
  second,
  third,
}: {
  kind: Relationship
  first: Fabric
  second: Fabric
  third?: Sample
}) {
  const a = reference(first),
    b = reference(second)
  const pair = sentence(`${a} and ${b}`)
  switch (kind) {
    case 'tonal':
      return `${pair} are close in hue. Try different textures to give each piece definition.`
    case 'analogous':
      return `${pair} are neighbors on the color wheel. Let one color cover more of the outfit for a softer transition.`
    case 'complementary':
      return `${pair} sit roughly opposite on the color wheel. Each makes the other stand out.`
    case 'echo': {
      const gap = hueGap(first.shade, second.shade)
      if (first.shade.family !== second.shade.family && (gap === null || gap > 18))
        return `${pair} are similar in lightness. That shared depth ties the pieces together.`
      const [small, large] = first.accent ? [a, b] : [b, a]
      return `${sentence(large)} picks up ${small}. The repeated color ties the pieces together.`
    }
    case 'contrast': {
      const [bright, dark] = first.shade.l > second.shade.l ? [a, b] : [b, a]
      return `Notice how ${bright} stands out against ${dark}. That light–dark contrast gives each piece a clear outline.`
    }
    case 'neutral': {
      if (first.shade.angle === null && second.shade.angle === null)
        return `${pair} are both muted. Vary their lightness or texture to keep the shapes distinct.`
      const [base, color] = first.shade.angle === null ? [a, b] : [b, a]
      return `${sentence(base)} gives ${color} a neutral backdrop. Pick up that color in a smaller detail for a quiet finish.`
    }
    case 'mixed':
      return `${pair} have distinct hues. Repeat one in a small detail to tie the colors together.`
    case 'triadic':
      return third
        ? `${sentence(a)}, ${b} and ${reference(third)} are evenly spaced around the wheel. Let one lead and use the others in smaller doses.`
        : ''
    case 'split':
      return third
        ? `${sentence(b)} and ${reference(third)} flank the color opposite ${a}. They add contrast while sharing part of their hue.`
        : ''
  }
}

export function explain(finding: Finding) {
  return { ...finding, title: relationshipNames[finding.kind], detail: describe(finding) }
}
