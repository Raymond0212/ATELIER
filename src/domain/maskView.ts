import { type Crop, type Frame, fullFrame } from './framing'

export interface Point {
  x: number
  y: number
}
export interface View extends Point {
  zoom: number
}
export const fullView: View = { x: 0, y: 0, zoom: 1 }
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

// Store the top-left corner in normalized garment coordinates. Zoom changes
// the view only. This also maps brush and keyboard points to the same mask.
export function projectPoint(view: View, point: Point): Point {
  return { x: view.x + point.x / view.zoom, y: view.y + point.y / view.zoom }
}

export function reposition(view: View, from: Point, to: Point, scale = view.zoom): View {
  const zoom = clamp(scale, 1, 5)
  const fixed = projectPoint(view, from)
  return {
    zoom,
    x: clamp(fixed.x - to.x / zoom, 0, 1 - 1 / zoom),
    y: clamp(fixed.y - to.y / zoom, 0, 1 - 1 / zoom),
  }
}

// Touch points rarely land exactly on the outside of the canvas. Snap
// nearby outline vertices to the actual boundary to avoid a fringe.
export function outlinePoint(
  x: number,
  y: number,
  width: number,
  height: number,
  zoom: number,
): Point {
  const snap = (value: number, size: number) => {
    const edge = Math.max(1, (0.012 * size) / zoom)
    return value <= edge ? 0 : value >= size - edge ? size : value
  }
  return { x: snap(x, width), y: snap(y, height) }
}

export function selectedArea(crop: Crop, area: Crop): Crop {
  return {
    x: crop.x + area.x * crop.w,
    y: crop.y + area.y * crop.h,
    w: crop.w * area.w,
    h: crop.h * area.h,
  }
}

// Trim fully transparent margins only. Include even a faint strap, lace or
// shoe edge. Leave breathing room on every side that allows it.
export function fitToMask(
  alpha: Uint8ClampedArray,
  width: number,
  height: number,
  stride: 1 | 4 = 1,
): Crop {
  let left = width,
    right = 0,
    top = height,
    bottom = 0
  for (let y = 0; y < height; y++) {
    const start = y * width
    for (let x = 0; x < width; x++) {
      if (!alpha[(start + x + 1) * stride - 1]) continue
      if (x < left) left = x
      if (x >= right) right = x + 1
      if (y < top) top = y
      if (y >= bottom) bottom = y + 1
    }
  }
  if (right === 0) return fullFrame.crop
  const pad = Math.ceil(Math.max(right - left, bottom - top) * 0.04)
  function range(min: number, max: number, size: number) {
    const origin = clamp(min - pad, 0, Math.floor(0.9 * size))
    return [
      origin / size,
      Math.min(size - origin, Math.max(max + pad - origin, Math.ceil(size * 0.1))) / size,
    ]
  }
  const [x, w] = range(left, right, width)
  const [y, h] = range(top, bottom, height)
  return { x, y, w, h }
}

export function fittedFrame(
  frame: Frame,
  mask: { alpha: Uint8ClampedArray; width: number; height: number },
) {
  const area = fitToMask(mask.alpha, mask.width, mask.height)
  if (area.w !== 1 || area.h !== 1) return { ...frame, crop: selectedArea(frame.crop, area) }
}
