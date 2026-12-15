import { colorInfo, hexColor } from './color'
import { contrastWithSkin, warmthOf } from './personal'
import { closestReference } from './skinSample'
import type { ColorProfile } from './types'
import { hueGap, shadeOf } from './wheel'

const depths = ['Very light', 'Light', 'Medium', 'Medium deep', 'Deep', 'Very deep']

export function skinLabel(hex: string) {
  const near = closestReference(hex)
  return near ? `${depths[near.index]} · ${near.title}` : 'Custom swatch'
}

// Convert an illustrative OKLCh fabric to sRGB using the inverse of lab()
// in color.ts. Stay on the same hue ray and reduce chroma only enough to
// fit the display. These paints never touch the user's photo or stored color.
function paint(l: number, chroma: number, hue: number) {
  const radians = (hue * Math.PI) / 180
  const x = Math.cos(radians),
    y = Math.sin(radians)
  const channel = (v: number) =>
    Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055))
  for (let c = chroma; c > 0; c -= 0.002) {
    const a = c * x,
      b = c * y
    const p = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
    const q = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
    const s = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
    const r = 4.0767416621 * p - 3.3077115913 * q + 0.2309699292 * s
    const g = -1.2684380046 * p + 2.6097574011 * q - 0.3413193965 * s
    const blue = -0.0041960863 * p - 0.7034186147 * q + 1.707614701 * s
    if (Math.min(r, g, blue) >= 0 && Math.max(r, g, blue) <= 1)
      return hexColor(channel(r), channel(g), channel(blue))
  }
  const v = channel(l ** 3)
  return hexColor(v, v, v)
}

// Compare one variable at a time. Lightness and chroma are matched across
// temperatures, and a low-chroma fabric keeps contrast about light and dark.
export function drapes(profile: ColorProfile) {
  const skin = colorInfo(profile.swatch)
  const sign = skin.l < 0.5 ? 1 : -1
  const level = Math.max(0.54, Math.min(0.69, skin.l + sign * 0.13))
  const tint = closestReference(profile.swatch)?.title
  const [warm, cool] = tint === 'Rosy' ? [29, 198] : tint === 'Golden' ? [76, 259] : [46, 235]
  const hue = profile.warmth === 'cool' ? cool : warm
  const value = (gap: number) => paint(skin.l + sign * gap, Math.min(skin.c, 0.032), skin.h)
  return {
    warm: paint(level, 0.081, warm),
    cool: paint(level, 0.081, cool),
    soft: value(0.074),
    balanced: value(0.245),
    bold: value(0.435),
    muted: paint(0.64, 0.039, hue),
    clear: paint(0.64, 0.165, hue),
  }
}

function hueStory(skin: ReturnType<typeof shadeOf>, cloth: ReturnType<typeof shadeOf>) {
  const gap = hueGap(skin, cloth)
  const temperature = warmthOf(cloth)
  if (cloth.angle === null)
    return {
      relation: 'Neutral fabric',
      reason: 'With very little hue in the fabric, light and dark do most of the work.',
    }
  if (gap === null || skin.c < 0.032)
    return {
      relation: temperature
        ? temperature === 'warm'
          ? 'Warm fabric'
          : 'Cool fabric'
        : 'Color and depth',
      reason: 'Your swatch has little visible tint. Compare the depth of the fabric first.',
    }
  if (gap <= 25)
    return {
      relation: 'Color echo',
      reason: 'The fabric repeats the tint in your swatch, giving the neckline a tonal effect.',
    }
  if (gap <= 65)
    return {
      relation: 'Neighboring hues',
      reason:
        'These hues are neighbors on the color wheel. They blend gently even when one is deeper.',
    }
  if (gap >= 154)
    return {
      relation: 'Opposite hues',
      reason:
        'These hues sit opposite each other on the color wheel. Each makes the other stand out.',
    }
  if (warmthOf(skin) === 'warm' && temperature === 'cool')
    return {
      relation: 'Cool contrast',
      reason: 'A cool fabric sets off the warmer tint in your swatch, even at a similar depth.',
    }
  if (warmthOf(skin) === 'cool' && temperature === 'warm')
    return {
      relation: 'Warm contrast',
      reason: 'A warm fabric stands out against the cooler tint in your swatch.',
    }
  return {
    relation: 'Distinct hues',
    reason: 'These hues are far enough apart to draw attention to the edge of the fabric.',
  }
}

export function fabricStory(hex: string, profile: ColorProfile) {
  const skin = shadeOf(profile.swatch)
  const cloth = shadeOf(hex)
  const difference = cloth.l - skin.l
  const direction = Math.abs(difference) < 0.075 ? 'similar' : difference < 0 ? 'darker' : 'lighter'
  const intensity = cloth.c < 0.055 ? 'muted' : cloth.c >= 0.115 ? 'clear' : 'moderate'
  const contrast = contrastWithSkin(hex, profile)
  return {
    ...hueStory(skin, cloth),
    direction,
    intensity,
    contrast,
    name: cloth.name,
    temperature: warmthOf(cloth),
  }
}
