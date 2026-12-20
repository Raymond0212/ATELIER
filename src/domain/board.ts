import { eligiblePieces } from './matching'
import type { Category, Piece, Wardrobe } from './types'

export interface Box {
  x: number
  y: number
  w: number
  h: number
}
export interface FrameSize {
  category: Category
  width: number
  height: number
}
export type Layout = 'spread' | 'grid'
export interface BoardSlot {
  category: Category
  cell: Box
  photo: Box
}

export const boardSize = { width: 1080, height: 1350 }
const stage: Box = { x: 56, y: 156, w: 968, h: 960 }

// Derive both the rendered image and the hit target from the same cell.
// Opaque photographs keep every pixel even at extreme aspect ratios.
function slot(item: FrameSize, cell: Box, inset = 0): BoardSlot {
  const scale = Math.min((cell.w - 2 * inset) / item.width, (cell.h - 2 * inset) / item.height)
  const w = item.width * scale,
    h = item.height * scale
  return {
    category: item.category,
    cell,
    photo: { w, h, x: cell.x + (cell.w - w) / 2, y: cell.y + (cell.h - h) / 2 },
  }
}

function divide(area: Box, axis: 'x' | 'y', fraction: number, gap = 26): [Box, Box] {
  const dimension = axis === 'x' ? 'w' : 'h'
  const usable = area[dimension] - gap
  const first = Math.round(usable * fraction)
  return [
    { ...area, [dimension]: first },
    { ...area, [axis]: area[axis] + first + gap, [dimension]: usable - first },
  ]
}

function grid(photos: FrameSize[]) {
  const columns = photos.length > 1 ? 2 : 1
  const rows = Math.ceil(photos.length / columns)
  const gap = 16
  const w = (stage.w - gap * (columns - 1)) / columns
  const h = (stage.h - gap * (rows - 1)) / rows
  return photos.map((item, index) => {
    const last = photos.length % columns === 1 && index === photos.length - 1
    const x = stage.x + (index % columns) * (w + gap)
    const y = stage.y + Math.floor(index / columns) * (h + gap)
    return slot(item, { x, y, w: last ? stage.w : w, h }, 22)
  })
}

function paired(photos: FrameSize[], area: Box, axis: 'x' | 'y' = 'y') {
  if (photos.length === 1) return [slot(photos[0], area)]
  const [a, b] = photos
  const span = (p: FrameSize) => (axis === 'x' ? p.width / p.height : p.height / p.width)
  const ratio = span(a) / (span(a) + span(b))
  const [first, second] = divide(area, axis, Math.max(0.32, Math.min(0.68, ratio)))
  return [slot(a, first), slot(b, second)]
}

// Keep the jacket and shirt together. A dress or long bottom shares
// the other column with the smaller accessories.
export function spreadColumns<T extends { category: Category }>(pieces: T[]) {
  const order: Category[] = ['outerwear', 'top', 'shoes']
  const left = order
    .flatMap((category) => pieces.filter((p) => p.category === category))
    .slice(0, 2)
  const right = pieces.filter((piece) => !left.includes(piece))
  return [left, right]
}

export function compose(photos: FrameSize[], layout: Layout): BoardSlot[] {
  if (!photos.length) return []
  if (layout === 'grid') return grid(photos)
  if (photos.length <= 2) {
    const stack = photos.every((p) => p.width >= p.height)
    return paired(photos, stage, stack ? 'y' : 'x')
  }
  if (photos.length === 3) {
    // A long piece gets the full drop of the page. Keep a dress on the left
    // and place separates in reading order, with shoes below the top.
    const tall =
      photos.find((p) => p.category === 'dress' || p.category === 'bottom') ??
      photos.find((p) => p.category === 'top') ??
      photos[0]
    const onLeft = tall.category !== 'bottom'
    const width = Math.max(0.39, Math.min(0.6, tall.width / tall.height))
    const [left, right] = divide(stage, 'x', onLeft ? width : 1 - width)
    return [
      slot(tall, onLeft ? left : right),
      ...paired(
        photos.filter((p) => p !== tall),
        onLeft ? right : left,
      ),
    ]
  }
  const [left, right] = divide(stage, 'x', 0.53)
  const [first, second] = spreadColumns(photos)
  if (second.length === 3) {
    const [cap, rest] = divide(right, 'y', 0.22)
    const [trousers, feet] = divide(rest, 'y', 0.7)
    return [
      ...paired(first, left),
      ...second.map((p) =>
        slot(p, p.category === 'hat' ? cap : p.category === 'bottom' ? trousers : feet),
      ),
    ]
  }
  return [...paired(first, left), ...paired(second, right)]
}

export function boardChoices(state: Wardrobe, piece: Piece): Piece[] {
  if (state.locks.includes(piece.category)) return [piece]
  const pool = state.closet.filter((p) => p.category === piece.category)
  return [piece, ...eligiblePieces(pool, state.preferences).filter((p) => p.id !== piece.id)]
}
