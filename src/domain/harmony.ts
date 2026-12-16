import { t } from '../i18n'
import { squaredDistance } from './color'
import { labelFor, term } from './labels'
import type { Preferences } from './types'
import { hueGap, type Sample, wrap } from './wheel'

export type PaletteChoice = NonNullable<Preferences['palette']>
export const relationshipNames = {
  tonal: 'guide.tonal',
  analogous: 'guide.analogous',
  complementary: 'harmony.complement',
  split: 'guide.split',
  triadic: 'guide.triadic',
  echo: 'harmony.echo',
  contrast: 'guide.contrast',
  neutral: 'harmony.base',
  mixed: 'look.balance',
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
  if (!sample.piece) return t('harmony.shade', { color: term(sample.shade.name) })
  // Auto-named pieces already contain the shade in their title.
  const { name, category } = sample.piece
  const suggested = t('photo.name', {
    color: labelFor(sample.shade.name),
    category: term(category),
  })
  if (
    !sample.accent &&
    (name.toLowerCase().startsWith(`${sample.shade.name} `) ||
      name === suggested ||
      name.startsWith(`${suggested} `))
  )
    return `“${sample.piece.name}”`
  return t(sample.accent ? 'harmony.accent' : 'harmony.fabric', {
    color: term(sample.shade.name),
    name: sample.piece.name,
  })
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
  const pair = sentence(t('harmony.pair', { first: a, second: b }))
  switch (kind) {
    case 'tonal':
      return t('harmony.tonal', { pair })
    case 'analogous':
      return t('harmony.analogous', { pair })
    case 'complementary':
      return t('harmony.opposite', { pair })
    case 'echo': {
      const gap = hueGap(first.shade, second.shade)
      if (first.shade.family !== second.shade.family && (gap === null || gap > 18))
        return t('harmony.similar', { pair })
      const [small, large] = first.accent ? [a, b] : [b, a]
      return t('harmony.repeat', { large: sentence(large), small })
    }
    case 'contrast': {
      const [bright, dark] = first.shade.l > second.shade.l ? [a, b] : [b, a]
      return t('harmony.contrast', { bright, dark })
    }
    case 'neutral': {
      if (first.shade.angle === null && second.shade.angle === null)
        return t('harmony.muted', { pair })
      const [base, color] = first.shade.angle === null ? [a, b] : [b, a]
      return t('harmony.neutral', { base: sentence(base), color })
    }
    case 'mixed':
      return t('harmony.mixed', { pair })
    case 'triadic':
      return third
        ? t('harmony.triadic', { first: sentence(a), second: b, third: reference(third) })
        : ''
    case 'split':
      return third
        ? t('harmony.split', { second: sentence(b), third: reference(third), base: a })
        : ''
  }
}

export function explain(finding: Finding) {
  return { ...finding, title: t(relationshipNames[finding.kind]), detail: describe(finding) }
}
