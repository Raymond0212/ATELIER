import { hexColor } from './color'
import type { Lesson } from './harmony'
import { wheel } from './wheel'

export const guides = [
  {
    kind: 'tonal',
    title: 'guide.tonal',
    text: 'guide.tonalHint',
  },
  {
    kind: 'analogous',
    title: 'guide.analogous',
    text: 'guide.analogousHint',
  },
  {
    kind: 'complementary',
    title: 'guide.complement',
    text: 'guide.complementHint',
  },
  {
    kind: 'contrast',
    title: 'guide.contrast',
    text: 'guide.contrastHint',
  },
  {
    kind: 'split',
    title: 'guide.split',
    text: 'guide.splitHint',
  },
  {
    kind: 'triadic',
    title: 'guide.triadic',
    text: 'guide.triadicHint',
  },
  {
    kind: 'echo',
    title: 'guide.echo',
    text: 'guide.echoHint',
  },
  {
    kind: 'neutral',
    title: 'guide.neutral',
    text: 'guide.neutralHint',
  },
] as const satisfies readonly { kind: Lesson; title: string; text: string }[]

export function guideIndex(kind: Lesson) {
  return guides.findIndex((guide) => guide.kind === kind)
}

// Illustrations only. No photograph or saved garment color is altered.
function tint(hex: string, fraction: number) {
  const rgb = Number.parseInt(hex.slice(1), 16)
  const turn = (n: number) =>
    Math.round(fraction < 0 ? n * (1 + fraction) : n + (255 - n) * fraction)
  return hexColor(turn(rgb >> 16), turn((rgb >> 8) & 255), turn(rgb & 255))
}

export function exampleColors(kind: Lesson, index: number) {
  const color = (delta: number) => wheel[(index + delta + 12) % 12].hex
  switch (kind) {
    case 'tonal':
      return [tint(color(0), 0.6), color(0), tint(color(0), -0.5)]
    case 'analogous':
      return [color(-1), color(0), color(1)]
    case 'complementary':
      return [color(0), color(6)]
    case 'contrast':
      return [tint(color(0), -0.62), tint(color(0), 0.78)]
    case 'triadic':
      return [color(0), color(4), color(8)]
    case 'split':
      return [color(0), color(5), color(7)]
    case 'echo':
      return [color(0), tint(color(0), 0.12)]
    case 'neutral':
      return ['#272623', '#e8e6e1', color(0)]
  }
}
