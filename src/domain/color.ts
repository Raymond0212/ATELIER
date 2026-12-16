import type { Tone } from './types'

export const families = [
  'black',
  'gray',
  'white',
  'beige',
  'brown',
  'red',
  'orange',
  'yellow',
  'green',
  'blue',
  'purple',
  'pink',
] as const
export type Family = (typeof families)[number]
export const validColor = (hex: string) => /^#[a-f\d]{6}$/i.test(hex)
export const hexColor = (r: number, g: number, b: number) =>
  `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`

export interface Lab {
  l: number
  a: number
  b: number
}

// sRGB transfer curve and Björn Ottosson's D65 Oklab conversion.
// The lookup table avoids three exponentiations per sampled pixel.
const linear = Array.from({ length: 256 }, (_, n) => {
  const v = n / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
})
export function lab(red: number, green: number, blue: number): Lab {
  const r = linear[red],
    g = linear[green],
    b = linear[blue]
  const x = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const y = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const z = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return {
    l: 0.2104542553 * x + 0.793617785 * y - 0.0040720468 * z,
    a: 1.9779984951 * x - 2.428592205 * y + 0.4505937099 * z,
    b: 0.0259040371 * x + 0.7827717662 * y - 0.808675766 * z,
  }
}
export const squaredDistance = (x: Lab, y: Lab) =>
  (x.l - y.l) ** 2 + (x.a - y.a) ** 2 + (x.b - y.b) ** 2

// Friendly filter labels are approximate boundaries. The exact chosen hex
// remains the source of truth, including for near-neutral or very dark colors.
function family(l: number, c: number, h: number): Family {
  if (l < 0.255 && c < 0.032) return 'black'
  if (l > 0.88 && c < 0.017) return 'white'
  if (h >= 48 && h < 101 && c >= 0.013 && c < 0.104 && l > 0.72) return 'beige'
  if (c < 0.018 || (c < 0.029 && (h < 54 || h > 105))) return 'gray'
  // Dull, low-value yellows are the olive and khaki fabrics people
  // look for under green. A sunlit gold stays with yellow.
  if (h >= 94 && h < 113 && l < 0.7 && c >= 0.025 && c < 0.14) return 'green'
  if (h >= 30 && h < 94 && l < 0.7 && c < 0.132) return 'brown'
  // Pink spans the seam at 0°. A deep red-violet print can be vivid
  // even in shadow. Keep dark wine reds distinct from medium magentas.
  if (h >= 340 || h < 33) {
    if (l > 0.69 || (h >= 340 && h <= 356 && l >= 0.45)) return 'pink'
    if ((h >= 356 || h < 6) && (l > 0.56 || (l >= 0.45 && c > 0.15))) return 'pink'
    return 'red'
  }
  if (h < 71) return 'orange'
  if (h < 113) return 'yellow'
  if (h < 201) return 'green'
  if (h < 284) return 'blue'
  if (h >= 325 && c > 0.18 && l > 0.5) return 'pink'
  if (h < 329 || (h < 338 && c < 0.1)) return 'purple'
  return 'pink'
}
export function colorInfo(hex: string) {
  const rgb = Number.parseInt(hex.slice(1), 16)
  const { l, a, b } = lab(rgb >> 16, (rgb >> 8) & 255, rgb & 255)
  const h = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360
  const c = Math.hypot(a, b)
  const group = family(l, c, h)
  let tone: Tone = 'warm'
  if (group === 'black' || group === 'white' || group === 'gray') tone = 'neutral'
  else if (group === 'brown' || group === 'beige' || (group === 'green' && h < 150)) tone = 'earth'
  else if (group === 'blue' || group === 'green' || group === 'purple') tone = 'cool'
  let name: Family | 'navy' | 'olive' | 'teal' | 'charcoal' | 'cream' | 'burgundy' | 'magenta' =
    group
  if (group === 'blue' && l < 0.43) name = 'navy'
  if (group === 'green' && h < 138 && l < 0.72) name = 'olive'
  if (group === 'green' && h >= 179) name = 'teal'
  if (group === 'gray' && l < 0.42) name = 'charcoal'
  if (group === 'beige' && l > 0.89) name = 'cream'
  if (group === 'red' && l < 0.44) name = 'burgundy'
  if (group === 'pink' && (h >= 325 || h < 6) && c >= 0.15 && l < 0.72) name = 'magenta'
  return { l, a, b, c, h, family: group, tone, name }
}
