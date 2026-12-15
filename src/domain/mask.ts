import { colorArea, coversBackground } from './colorArea'

// U²-Net-P expects NCHW planes and ImageNet channel normalization.
// These numbers are model inputs only. Displayed photo pixels are never recolored.
export function modelInput(rgba: Uint8ClampedArray) {
  const area = rgba.length / 4
  const values = new Float32Array(area * 3)
  let max = 1
  for (let i = 0; i < rgba.length; i += 4) max = Math.max(max, rgba[i], rgba[i + 1], rgba[i + 2])
  for (let i = 0; i < area; i++) {
    values[i] = (rgba[i * 4] / max - 0.485) / 0.229
    values[area + i] = (rgba[i * 4 + 1] / max - 0.456) / 0.224
    values[2 * area + i] = (rgba[i * 4 + 2] / max - 0.406) / 0.225
  }
  return values
}

const clamp = (x: number) => Math.min(1, Math.max(0, x))

// Remove only tiny detached islands. Keeping just the biggest component
// would lose the second shoe in a pair. Include soft edges in each island
// but only count its opaque area when deciding whether to keep it.
function cleanIslands(alpha: Uint8ClampedArray, visible: number) {
  const side = Math.sqrt(alpha.length)
  const minArea = visible * 0.007
  if (!Number.isInteger(side) || minArea < 2) return 1
  let kept = 0
  const visited = new Uint8Array(alpha.length)
  const queue = new Uint32Array(alpha.length)
  for (let start = 0; start < alpha.length; start++) {
    if (visited[start] || !alpha[start]) continue
    queue[0] = start
    visited[start] = 1
    let size = 1,
      opaque = 0
    for (let i = 0; i < size; i++) {
      const point = queue[i]
      if (alpha[point] >= 128) opaque++
      const x = point % side,
        y = Math.floor(point / side)
      for (let v = Math.max(y - 1, 0); v <= Math.min(y + 1, side - 1); v++)
        for (let u = Math.max(x - 1, 0); u <= Math.min(x + 1, side - 1); u++) {
          const index = v * side + u
          if (visited[index] || !alpha[index]) continue
          visited[index] = 1
          queue[size++] = index
        }
    }
    if (opaque < minArea) {
      for (let i = 0; i < size; i++) alpha[queue[i]] = 0
    } else kept++
  }
  return kept
}

export function toMask(scores: Float32Array) {
  const unclear = new Error(
    'No clear outline found. Try cropping closer or use the photo as it is.',
  )
  let low = Infinity,
    high = -Infinity
  for (const v of scores) {
    if (!Number.isFinite(v)) throw unclear
    low = Math.min(low, v)
    high = Math.max(high, v)
  }
  if (high - low < 0.14) throw unclear
  const alpha = new Uint8ClampedArray(scores.length)
  let visible = 0,
    edge = 0
  for (let i = 0; i < scores.length; i++) {
    const p = (scores[i] - low) / (high - low)
    // A saliency value describes confidence, not physical transparency.
    // Keep fabric opaque, feathering only the uncertain transition region.
    const t = clamp((p - 0.27) / 0.31)
    alpha[i] = 255 * t * t * (3 - 2 * t)
    if (alpha[i] >= 128) visible++
    if (alpha[i] > 0 && alpha[i] < 255) edge++
  }
  const fraction = visible / scores.length
  if (fraction < 0.025 || fraction > 0.98) throw unclear
  const islands = cleanIslands(alpha, visible)
  if (!islands) throw unclear
  // Thin gaps and detached areas are common when stripes blend into bedding.
  // This only asks for a closer look. Never fill the gaps automatically.
  const side = Math.sqrt(alpha.length)
  let boundary = 0
  for (let i = 0; i < alpha.length; i++) {
    const kept = alpha[i] >= 128
    if (i >= side && kept !== alpha[i - side] >= 128) boundary++
    if (i % side && kept !== alpha[i - 1] >= 128) boundary++
  }
  const intricate = boundary > Math.sqrt(visible) * 7.25 && edge > scores.length * 0.018
  return {
    alpha,
    uncertain:
      islands > 2 ||
      intricate ||
      edge > scores.length * 0.12 ||
      fraction < 0.075 ||
      fraction > 0.92,
  }
}

export type Brush = 'erase' | 'restore'
export type AreaAction = Brush | 'keep'
interface Stroke {
  x: number
  y: number
  radius: number
  target: number
  previous: Uint8ClampedArray
}

// Keep one alpha plane per gesture. A fixed history budget avoids retaining
// dozens of full RGBA canvases while the user is correcting the silhouette.
export class MaskHistory {
  readonly width: number
  readonly height: number
  readonly alpha: Uint8ClampedArray
  private previous: Uint8ClampedArray[] = []
  private stroke: Stroke | null = null
  private readonly limit: number
  constructor(width: number, height: number, initial?: Uint8ClampedArray) {
    this.width = width
    this.height = height
    this.alpha = initial?.slice() ?? new Uint8ClampedArray(width * height).fill(255)
    this.limit = Math.min(20, Math.max(1, Math.floor((10 * 1024 * 1024) / (width * height))))
  }
  get canUndo() {
    return this.previous.length > 0
  }
  byColor(brush: Brush, x: number, y: number, range: number, rgba: Uint8ClampedArray) {
    this.cancel()
    const area = colorArea(rgba, this.width, this.height, x, y, range)
    const value = brush === 'erase' ? 0 : 255
    if (!area.some((i) => this.alpha[i] !== value)) return 'unchanged'
    if (brush === 'restore' && coversBackground(area, this.width, this.height)) return 'background'
    if (brush === 'erase') {
      let visible = 0,
        removed = 0
      for (let i = 0; i < this.alpha.length; i++)
        if (this.alpha[i] >= 128 && rgba[4 * i + 3] >= 32) visible++
      for (let i = 0; i < area.length; i++) if (this.alpha[area[i]] >= 128) removed++
      if (removed >= visible * 0.975) return 'too much'
    }
    this.remember(this.alpha.slice())
    for (let i = 0; i < area.length; i++) this.alpha[area[i]] = value
    return 'changed'
  }
  // Mix only the alpha plane. Keeping a shape clips the current mask,
  // restoring reveals the original photo inside it. No RGB pixels change.
  correctArea(action: AreaAction, coverage: Uint8ClampedArray) {
    this.cancel()
    if (coverage.length !== this.alpha.length || !coverage.some((a) => a > 0)) return false
    const next = new Uint8ClampedArray(coverage.length)
    let changed = false
    for (let i = 0; i < coverage.length; i++) {
      const old = this.alpha[i]
      const strength = coverage[i] / 255
      const amount = action === 'keep' ? 1 - strength : strength
      next[i] = old + ((action === 'restore' ? 255 : 0) - old) * amount
      if (next[i] !== old) changed = true
    }
    if (!changed || !next.some((a) => a >= 128)) return false
    this.remember(this.alpha.slice())
    this.alpha.set(next)
    return true
  }
  begin(brush: Brush, x: number, y: number, radius: number) {
    this.cancel()
    this.stroke = {
      x,
      y,
      radius,
      target: brush === 'erase' ? 0 : 255,
      previous: this.alpha.slice(),
    }
    this.extend(x, y)
  }
  extend(x: number, y: number) {
    if (!this.stroke) return
    const { x: u, y: v, radius, target } = this.stroke
    const dx = x - u,
      dy = y - v
    const length = dx * dx + dy * dy
    const top = Math.max(0, Math.floor(Math.min(v, y) - radius))
    const bottom = Math.min(this.height, Math.ceil(Math.max(v, y) + radius + 1))
    const left = Math.max(0, Math.floor(Math.min(u, x) - radius))
    const right = Math.min(this.width, Math.ceil(Math.max(u, x) + radius + 1))
    // Distance to the segment gives continuous lines even when touch events
    // are coalesced, and a tap still paints a single circle.
    for (let row = top; row < bottom; row++)
      for (let col = left; col < right; col++) {
        const t = length ? clamp(((col - u) * dx + (row - v) * dy) / length) : 0
        const distance = Math.sqrt((col - u - t * dx) ** 2 + (row - v - t * dy) ** 2)
        const coverage = clamp(radius + 0.5 - distance)
        const i = row * this.width + col
        this.alpha[i] += (target - this.alpha[i]) * coverage
      }
    this.stroke.x = x
    this.stroke.y = y
  }
  private remember(previous: Uint8ClampedArray) {
    this.previous.push(previous)
    if (this.previous.length > this.limit) this.previous.shift()
  }
  finish() {
    if (!this.stroke) return
    this.remember(this.stroke.previous)
    this.stroke = null
  }
  cancel() {
    if (this.stroke) this.alpha.set(this.stroke.previous)
    this.stroke = null
  }
  undo() {
    this.cancel()
    const previous = this.previous.pop()
    if (previous) this.alpha.set(previous)
  }
}
