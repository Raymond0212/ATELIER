import { t } from '../i18n'
import { colorInfo, hexColor, lab, squaredDistance, validColor } from './color'

// Starting points only. The custom swatch can hold any six-digit sRGB color.
export const skinGrid = [
  { title: 'Rosy', colors: ['#f9dfd6', '#e4b3a2', '#c08675', '#9f675a', '#6e413b', '#3b2121'] },
  { title: 'Neutral', colors: ['#f2d9c5', '#d8ab90', '#b37e60', '#905e42', '#653f2f', '#35231d'] },
  { title: 'Golden', colors: ['#f4ddae', '#e4b780', '#bf8852', '#925e31', '#694424', '#402b18'] },
] as const

const references = skinGrid.flatMap(({ title, colors }) =>
  colors.map((hex, index) => ({
    hex,
    get label() {
      return `${t(`tint.${title}`)} ${index + 1}`
    },
    title,
    index,
    lab: colorInfo(hex),
  })),
)

// Name the nearest paint on the manual grid, without assigning a person
// an undertone or snapping the color used for matching to that grid.
export function closestReference(hex: string) {
  if (!validColor(hex)) return null
  const target = colorInfo(hex)
  let best: (typeof references)[number] | null = null
  let distance = 0.072 ** 2
  for (const entry of references) {
    const next = squaredDistance(target, entry.lab)
    if (next < distance) {
      best = entry
      distance = next
    }
  }
  return best
}

export interface Patch {
  hex: string
  quality: 'clear' | 'uneven' | 'clipped' | 'surroundings'
}

function median(values: number[]) {
  values.sort((a, b) => a - b)
  const middle = Math.floor(values.length / 2)
  return values.length % 2 ? values[middle] : Math.round((values[middle - 1] + values[middle]) / 2)
}
function representative(colors: number[][]) {
  const channel = (index: number) => median(colors.map((color) => color[index]))
  return hexColor(channel(0), channel(1), channel(2))
}

// Check for light falling off across the surrounding area without feeding
// those pixels to the color estimate. Edges can also trigger this prompt.
function varies(pixels: Uint8ClampedArray, center: number) {
  let different = 0,
    visible = 0
  // Bound work on the wider patch to roughly 1,000 samples.
  const stride = 4 * Math.max(1, Math.floor(pixels.length / 4096))
  for (let i = 0; i < pixels.length; i += stride) {
    if (pixels[i + 3] < 192) continue
    visible++
    const { l } = lab(pixels[i], pixels[i + 1], pixels[i + 2])
    if (Math.abs(l - center) > 0.135) different++
  }
  return different > visible * 0.2
}

// Sample only the area chosen by touch or keyboard. A per-channel median
// suppresses small specular highlights without any color or skin-type rule.
export function readPatch(
  pixels: Uint8ClampedArray,
  surroundings?: Uint8ClampedArray,
): Patch | null {
  const colors: number[][] = []
  let clipped = 0
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 192) continue
    const r = pixels[i],
      g = pixels[i + 1],
      b = pixels[i + 2]
    colors.push([r, g, b])
    if (Math.max(r, g, b) >= 254 || Math.max(r, g, b) <= 3) clipped++
  }
  if (!colors.length || colors.length < pixels.length / 8) return null
  const hex = representative(colors)
  const middle = colorInfo(hex)
  const outliers = colors.filter(
    ([r, g, b]) => squaredDistance(middle, lab(r, g, b)) > 0.085 ** 2,
  ).length
  return {
    hex,
    quality:
      clipped > colors.length * 0.35
        ? 'clipped'
        : outliers > colors.length * 0.25
          ? 'uneven'
          : surroundings && varies(surroundings, middle.l)
            ? 'surroundings'
            : 'clear',
  }
}

export function combinePatches(patches: Patch[]): Patch {
  if (patches.length === 1) return patches[0]
  const colors = patches.map(({ hex }) => {
    const rgb = Number.parseInt(hex.slice(1), 16)
    return [rgb >> 16, (rgb >> 8) & 255, rgb & 255]
  })
  const hex = representative(colors)
  const middle = colorInfo(hex)
  const uneven = patches.some(
    (p) => p.quality === 'uneven' || squaredDistance(middle, colorInfo(p.hex)) > 0.072 ** 2,
  )
  return {
    hex,
    quality: patches.some((p) => p.quality === 'clipped') ? 'clipped' : uneven ? 'uneven' : 'clear',
  }
}
