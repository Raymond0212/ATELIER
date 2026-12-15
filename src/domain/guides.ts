import { hexColor } from './color'
import type { Lesson } from './harmony'
import { wheel } from './wheel'

export const guides = [
  {
    kind: 'tonal',
    title: 'Tonal dressing',
    text: 'Stay in one color family. Change the depth or texture from top to bottom so the shapes stay distinct.',
  },
  {
    kind: 'analogous',
    title: 'Analogous colors',
    text: 'Pick neighbors on the wheel. Let one color lead, then add a little of the next for a softer transition.',
  },
  {
    kind: 'complementary',
    title: 'Complementary accents',
    text: 'Look across the wheel for an opposite. Use one color in a small detail to bring the other into focus.',
  },
  {
    kind: 'contrast',
    title: 'Light and dark',
    text: 'Squint at the outfit. If shapes merge, pair a light piece with a darker one. Their outlines will read more clearly.',
  },
  {
    kind: 'split',
    title: 'Split-complementary',
    text: 'Find the color across the wheel, then use the two colors on either side of it. Keep one accent small.',
  },
  {
    kind: 'triadic',
    title: 'Triadic color',
    text: 'Choose three colors a third of a turn apart. Give one the most space and let the other two play smaller roles.',
  },
  {
    kind: 'echo',
    title: 'Repeat an accent',
    text: 'Look for a small color in a print, trim or stitch. Repeat it in a second piece to connect the outfit.',
  },
  {
    kind: 'neutral',
    title: 'Neutral foundations',
    text: 'Use black, gray or white to frame a color. For all neutrals, mix textures or shades for a little definition.',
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
