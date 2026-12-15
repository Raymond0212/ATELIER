export interface Crop {
  x: number
  y: number
  w: number
  h: number
}
export type Handle = 'move' | 'nw' | 'ne' | 'sw' | 'se'
export interface Frame {
  turns: number
  crop: Crop
}
export const fullFrame: Frame = { turns: 0, crop: { x: 0, y: 0, w: 1, h: 1 } }

export function rotateFrame({ turns, crop: { x, y, w, h } }: Frame): Frame {
  return { turns: (turns + 1) % 4, crop: { x: 1 - y - h, y: x, w: h, h: w } }
}

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))

export function adjustCrop({ x, y, w, h }: Crop, handle: Handle, dx: number, dy: number): Crop {
  if (handle === 'move') return { x: clamp(x + dx, 0, 1 - w), y: clamp(y + dy, 0, 1 - h), w, h }
  const right = x + w
  const bottom = y + h
  const min = 0.1
  const left = handle.includes('w') ? clamp(x + dx, 0, right - min) : x
  const top = handle.includes('n') ? clamp(y + dy, 0, bottom - min) : y
  return {
    x: left,
    y: top,
    w: (handle.includes('e') ? clamp(right + dx, x + min, 1) : right) - left,
    h: (handle.includes('s') ? clamp(bottom + dy, y + min, 1) : bottom) - top,
  }
}

// Keep the crop in normalized, oriented coordinates until the final raster.
export function dimensions(source: { width: number; height: number }, { turns, crop }: Frame) {
  const w = turns % 2 ? source.height : source.width
  const h = turns % 2 ? source.width : source.height
  const left = clamp(Math.round(crop.x * w), 0, w - 1)
  const top = clamp(Math.round(crop.y * h), 0, h - 1)
  return {
    left,
    top,
    width: clamp(Math.round(crop.w * w), 1, w - left),
    height: clamp(Math.round(crop.h * h), 1, h - top),
  }
}
