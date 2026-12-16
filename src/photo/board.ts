import { type Box, boardSize, compose, type Layout } from '../domain/board'
import { categoryLabel, pieceCount } from '../domain/labels'
import { fitToMask } from '../domain/maskView'
import type { Piece, Tone } from '../domain/types'
import { t } from '../i18n'
import { loadPhoto } from '../storage/photo'

export const papers = {
  Linen: { base: '#f4f0e8', ink: '#211e19', tile: '#fdfbf7', rule: '#c8c0b3' },
  White: { base: '#ffffff', ink: '#1b1a17', tile: '#f5f5f3', rule: '#d4d2cc' },
  Ink: { base: '#202320', ink: '#fffdf7', tile: '#313532', rule: '#60645c' },
}
export type Paper = keyof typeof papers
const cloth: Record<Tone, string> = {
  neutral: '#e5dfd4',
  cool: '#bac9d5',
  earth: '#bdaf94',
  warm: '#e4b691',
}
const heading = '500 49px Bodoni'
const small = '550 25px "Instrument Sans"'
const caption = '64px "Instrument Serif"'

export async function boardFonts() {
  await Promise.allSettled([heading, small, caption].map((font) => document.fonts.load(font)))
}

// Crop only fully transparent margins. The saved photo is never rewritten.
export async function boardPhoto(file: Blob) {
  const image = await loadPhoto(file)
  const { width, height } = image
  const pixels = image.getContext('2d')?.getImageData(0, 0, width, height)
  if (!pixels) throw new Error(t('board.unreadable'))
  const crop = fitToMask(pixels.data, width, height, 4)
  return {
    image,
    x: crop.x * width,
    y: crop.y * height,
    width: crop.w * width,
    height: crop.h * height,
  }
}
export type BoardPhoto = Awaited<ReturnType<typeof boardPhoto>>

type Ctx = CanvasRenderingContext2D
function rectangle(ctx: Ctx, box: Box, color: string) {
  ctx.fillStyle = color
  ctx.fillRect(box.x, box.y, box.w, box.h)
}
function fabric(ctx: Ctx, piece: Piece, rect: Box, language: string) {
  ctx.save()
  const { x, y, w, h } = rect
  const [main, accent] = piece.colors ?? [cloth[piece.tone]]
  rectangle(ctx, rect, main)
  ctx.shadowColor = 'transparent'
  if (accent) rectangle(ctx, { x: x + w * 0.78, y, w: w * 0.22, h }, accent)
  ctx.lineWidth = 1
  ctx.strokeStyle = '#ffffff24'
  ctx.beginPath()
  for (let dx = 2; dx < w; dx += 6) {
    ctx.moveTo(x + dx, y)
    ctx.lineTo(x + dx, y + h)
  }
  ctx.stroke()
  ctx.strokeStyle = '#00000014'
  ctx.beginPath()
  for (let dy = 2; dy < h; dy += 6) {
    ctx.moveTo(x, y + dy)
    ctx.lineTo(x + w, y + dy)
  }
  ctx.stroke()
  ctx.strokeStyle = '#ffffff80'
  ctx.setLineDash([8, 6])
  ctx.strokeRect(x + 15, y + 15, w - 30, h - 30)
  const sw = w * 0.58,
    sh = sw * 0.34
  rectangle(ctx, { x: x + (w - sw) / 2, y: y + (h - sh) / 2, w: sw, h: sh }, '#fffdf6')
  ctx.font = `550 ${Math.max(12, sw * 0.11)}px "Instrument Sans"`
  ctx.letterSpacing = '3px'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#1c1b17'
  ctx.fillText(
    categoryLabel(piece.category).toLocaleUpperCase(language),
    x + w / 2,
    y + h / 2,
    sw * 0.84,
  )
  ctx.restore()
}

export function paintBoard(
  canvas: HTMLCanvasElement,
  pieces: Piece[],
  photos: Map<string, BoardPhoto>,
  options: { paper: Paper; layout: Layout; title: string; language: string },
) {
  const { paper, layout, title, language } = options
  const { ink, base, tile, rule } = papers[paper]
  const { width, height } = boardSize
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error(t('board.cannotDraw'))
  const frames = pieces.map((piece) => {
    const source = piece.photo && photos.get(piece.photo)
    return {
      category: piece.category,
      width: source ? source.width : 360,
      height: source ? source.height : 440,
    }
  })
  const cells = compose(frames, layout)
  ctx.imageSmoothingQuality = 'high'
  rectangle(ctx, { x: 0, y: 0, w: width, h: height }, base)
  ctx.fillStyle = ink
  ctx.font = heading
  ctx.letterSpacing = '8px'
  ctx.fillText('ATELIER', 56, 94)
  ctx.textAlign = 'right'
  ctx.font = small
  ctx.letterSpacing = '4px'
  ctx.fillText(pieceCount(pieces.length).toLocaleUpperCase(language), 1025, 90)
  rectangle(ctx, { x: 56, y: 124, w: 968, h: 2 }, rule)
  for (const { category, cell, photo } of cells) {
    const item = pieces.find((piece) => piece.category === category)
    if (!item) throw new Error(t('board.incomplete'))
    const src = item.photo && photos.get(item.photo)
    if (layout === 'grid') rectangle(ctx, cell, tile)
    ctx.save()
    if (layout === 'spread') {
      ctx.shadowColor = '#15110425'
      ctx.shadowOffsetY = 9
      ctx.shadowBlur = 22
    }
    if (src)
      ctx.drawImage(
        src.image,
        src.x,
        src.y,
        src.width,
        src.height,
        photo.x,
        photo.y,
        photo.w,
        photo.h,
      )
    else fabric(ctx, item, photo, language)
    ctx.restore()
  }
  ctx.textAlign = 'left'
  ctx.fillStyle = ink
  ctx.letterSpacing = '0px'
  ctx.font = caption
  const line = title.replace(/\s+/g, ' ').trim()
  const size = Math.max(
    36,
    Math.min(64, Math.floor((64 * 968) / Math.max(1, ctx.measureText(line).width))),
  )
  ctx.font = `${size}px "Instrument Serif"`
  let label = line
  if (ctx.measureText(label).width > 968) {
    const parts = Array.from(label)
    while (parts.length && ctx.measureText(`${parts.join('')}…`).width > 968) parts.pop()
    label = `${parts.join('')}…`
  }
  ctx.fillText(label, 56, 1226)
  const swatches = pieces.flatMap((piece) => piece.colors ?? [])
  if (!swatches.length) rectangle(ctx, { x: 56, y: 1274, w: 968, h: 2 }, rule)
  for (const [i, color] of swatches.entries()) {
    const span = 968 / swatches.length
    const x = Math.round(56 + i * span)
    const w = Math.round(56 + (i + 1) * span) - x
    rectangle(ctx, { x, y: 1265, w, h: 31 }, color)
    ctx.strokeStyle = '#88888857'
    ctx.strokeRect(x + 0.5, 1265.5, w - 1, 30)
  }
  return cells
}

export async function downloadBoard(canvas: HTMLCanvasElement, filename = 'atelier-look.png') {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((data) => (data ? resolve(data) : reject(new Error())), 'image/png')
  })
  const link = document.createElement('a')
  link.download = filename
  link.href = URL.createObjectURL(blob)
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
