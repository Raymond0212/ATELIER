import { colorInfo } from './color'
import type { Piece } from './types'

// Twelve illustrative sRGB paints in traditional artist-wheel order.
// These anchors are an editorial convention, not a pigment conversion.
// Measurements of lightness and chroma always use the original Oklab data.
export const wheel = [
  { name: 'wheel.red', hex: '#c9332c' },
  { name: 'wheel.redOrange', hex: '#e0622a' },
  { name: 'wheel.orange', hex: '#df8020' },
  { name: 'wheel.yellowOrange', hex: '#d99819' },
  { name: 'wheel.yellow', hex: '#e5d134' },
  { name: 'wheel.yellowGreen', hex: '#86ac44' },
  { name: 'wheel.green', hex: '#37844b' },
  { name: 'wheel.blueGreen', hex: '#1e8581' },
  { name: 'wheel.blue', hex: '#2d60a6' },
  { name: 'wheel.blueViolet', hex: '#5d51aa' },
  { name: 'wheel.violet', hex: '#874da1' },
  { name: 'wheel.redViolet', hex: '#b13d83' },
] as const
const anchors = wheel.map((stop) => colorInfo(stop.hex).h)
anchors.push(anchors[0] + 360)

export const wrap = (degrees: number) => ((degrees % 360) + 360) % 360
export function angularDistance(a: number, b: number) {
  const diff = wrap(a - b)
  return Math.min(diff, 360 - diff)
}

export function artistAngle(hue: number) {
  const h = wrap(hue)
  const value = h < anchors[0] ? h + 360 : h
  let index = 0
  while (anchors[index + 1] <= value) index++
  const offset = (value - anchors[index]) / (anchors[index + 1] - anchors[index])
  return (index + offset) * 30
}

export function shadeOf(hex: string) {
  const info = colorInfo(hex)
  // A camera's small color cast should not turn charcoal into a bold hue.
  const neutral = info.family === 'gray' || info.family === 'black' || info.family === 'white'
  const strength = neutral ? 0 : Math.min(1, Math.max(0, (info.c - 0.026) / 0.05))
  const angle = strength === 0 ? null : artistAngle(info.h)
  return { ...info, hex, angle, strength }
}

export type Shade = ReturnType<typeof shadeOf>
export interface Sample {
  piece: Piece
  shade: Shade
  accent: boolean
}

const shades = new WeakMap<string[], Shade[]>()
export function swatches(piece: Piece): Shade[] {
  const colors = piece.colors
  if (!colors) return []
  let result = shades.get(colors)
  if (!result) {
    result = colors.map(shadeOf)
    shades.set(colors, result)
  }
  return result
}

export function samples(pieces: Piece[]): Sample[] {
  return pieces.flatMap((piece) =>
    swatches(piece).map((shade, i) => ({ piece, shade, accent: i === 1 })),
  )
}

export function hueGap(a: Shade, b: Shade) {
  return a.angle === null || b.angle === null ? null : angularDistance(a.angle, b.angle)
}
