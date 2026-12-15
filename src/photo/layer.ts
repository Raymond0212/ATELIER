import { dimensions, type Frame } from '../domain/framing'
import { type AreaAction, MaskHistory } from '../domain/mask'
import type { Point } from '../domain/maskView'
import { frameTransform } from '../storage/photo'

function layer(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('The brush is unavailable. You can still use your photo.')
  return ctx
}

function write(ctx: CanvasRenderingContext2D, pixels: ImageData, alpha: Uint8ClampedArray) {
  for (let i = 0; i < alpha.length; i++) pixels.data[4 * i + 3] = alpha[i]
  ctx.putImageData(pixels, 0, 0)
}

export function modelLayer(alpha: Uint8ClampedArray) {
  const ctx = layer(320, 320)
  write(ctx, ctx.createImageData(320, 320), alpha)
  return ctx.canvas
}

// Limit brush memory independently of the photo. Only the mask is resampled.
export function editableLayer(photo: HTMLCanvasElement, initial?: HTMLCanvasElement) {
  const scale = Math.min(1, 768 / Math.max(photo.width, photo.height))
  const width = Math.max(1, Math.round(photo.width * scale))
  const height = Math.max(1, Math.round(photo.height * scale))
  const ctx = layer(width, height)
  let alpha: Uint8ClampedArray | undefined
  if (initial) {
    ctx.drawImage(initial, 0, 0, width, height)
    const data = ctx.getImageData(0, 0, width, height).data
    alpha = new Uint8ClampedArray(width * height)
    for (let i = 0; i < alpha.length; i++) alpha[i] = data[4 * i + 3]
  }
  const pixels = ctx.createImageData(width, height)
  const history = new MaskHistory(width, height, alpha)

  let original: Uint8ClampedArray | undefined
  function sourcePixels() {
    if (!original) {
      ctx.clearRect(0, 0, width, height)
      ctx.drawImage(photo, 0, 0, width, height)
      original = ctx.getImageData(0, 0, width, height).data
    }
    return original
  }

  function mask() {
    write(ctx, pixels, history.alpha)
    return ctx.canvas
  }
  function draw(preview: HTMLCanvasElement, mode: 'erase' | 'restore' | 'original') {
    const output = preview.getContext('2d')
    if (!output) return
    output.save()
    output.clearRect(0, 0, width, height)
    output.drawImage(photo, 0, 0, width, height)
    if (mode !== 'original') {
      output.globalCompositeOperation = 'destination-in'
      output.drawImage(mask(), 0, 0)
    }
    if (mode === 'restore') {
      // Reveal the original faintly under the restore brush only. This layer
      // is never used when saving the photo or sampling the palette.
      output.globalCompositeOperation = 'destination-over'
      output.globalAlpha = 0.32
      output.drawImage(photo, 0, 0, width, height)
    }
    output.restore()
  }
  // Use the same closed, even-odd path as the overlay. Work in bitmap
  // coordinates so zooming or panning never changes which pixels it covers.
  function outline(points: readonly Point[], action: AreaAction) {
    if (points.length < 3) return false
    ctx.clearRect(0, 0, width, height)
    ctx.beginPath()
    for (const { x, y } of points) ctx.lineTo(x, y)
    ctx.closePath()
    ctx.fill('evenodd')
    const rgba = ctx.getImageData(0, 0, width, height).data
    const coverage = new Uint8ClampedArray(width * height)
    for (let i = 0; i < coverage.length; i++) coverage[i] = rgba[i * 4 + 3]
    return history.correctArea(action, coverage)
  }
  return { history, mask, draw, sourcePixels, outline }
}

// Inverse projection lets a later crop or quarter turn follow the fabric.
// Leave everything outside the edited area untouched.
export function projectMask(
  source: HTMLCanvasElement,
  frame: Frame,
  edited: HTMLCanvasElement,
  previous?: HTMLCanvasElement,
) {
  const { width, height } = dimensions(source, frame)
  const ctx = layer(source.width, source.height)
  if (previous) ctx.drawImage(previous, 0, 0)
  else ctx.fillRect(0, 0, source.width, source.height)
  ctx.setTransform(frameTransform(source, frame).inverse())
  ctx.clearRect(0, 0, width, height)
  ctx.drawImage(edited, 0, 0, width, height)
  ctx.resetTransform()
  return ctx.canvas
}
