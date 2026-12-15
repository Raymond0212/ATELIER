import { dimensions, type Frame } from '../domain/framing'
import { photoColors, suggestSwatches } from '../domain/swatches'
import { transparentWebP } from '../photo/transparent'

const limit = 1280
const megabyte = 1024 * 1024

// Decode on this device and bound every working raster. Camera metadata,
// location and the full-resolution original never enter the database.
export async function loadPhoto(file: Blob) {
  if (file.size > 25 * megabyte) throw new Error('Choose a photo smaller than 25 MB.')
  if (!/^image\/(jpeg|png|webp|avif|heic|heif)$/i.test(file.type))
    throw new Error('Choose a JPEG, PNG, WebP or supported phone photo.')
  const url = URL.createObjectURL(file)
  const image = new Image()
  try {
    image.src = url
    await image.decode()
    const { naturalWidth: width, naturalHeight: height } = image
    if (!width || !height) throw new Error()
    const scale = Math.min(1, limit / width, limit / height)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error()
    context.imageSmoothingQuality = 'high'
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas
  } catch {
    throw new Error('This photo could not be opened. Try a JPEG or PNG instead.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function frameTransform(source: HTMLCanvasElement, frame: Frame) {
  const { left, top } = dimensions(source, frame)
  const transform = new DOMMatrix().translate(-left, -top)
  if (frame.turns === 1) transform.translateSelf(source.height, 0)
  if (frame.turns === 2) transform.translateSelf(source.width, source.height)
  if (frame.turns === 3) transform.translateSelf(0, source.width)
  return transform.rotateSelf(frame.turns * 90)
}

export function renderFrame(
  source: HTMLCanvasElement,
  target: HTMLCanvasElement,
  frame: Frame,
  mask?: HTMLCanvasElement,
) {
  const { width, height } = dimensions(source, frame)
  target.width = width
  target.height = height
  const ctx = target.getContext('2d')
  if (!ctx) throw new Error('This browser could not prepare the photo.')
  ctx.save()
  ctx.setTransform(frameTransform(source, frame))
  ctx.drawImage(source, 0, 0)
  if (mask) {
    ctx.globalCompositeOperation = 'destination-in'
    ctx.drawImage(mask, 0, 0)
  }
  ctx.restore()
}

// In the detailed picker, keep an exact coordinate for each offered chip.
// Use a single readback and release the large raster before interaction.
export function sampleOptions(source: HTMLCanvasElement) {
  const ctx = source.getContext('2d')
  if (!ctx) return []
  const { width, height } = source
  const raster = ctx.getImageData(0, 0, width, height).data
  const size = 72
  const data = new Uint8ClampedArray(size * size * 4)
  const locate = (index: number) => ({
    x: Math.floor((((index % size) + 0.5) * width) / size),
    y: Math.floor(((Math.floor(index / size) + 0.5) * height) / size),
  })
  for (let i = 0; i < size * size; i++) {
    const { x, y } = locate(i)
    const j = (y * width + x) * 4
    for (let c = 0; c < 4; c++) data[i * 4 + c] = raster[j + c]
  }
  return photoColors({ width: size, height: size, data }).map(({ index, hex }) => {
    const { x, y } = locate(index)
    return { hex, x: x / Math.max(1, width - 1), y: y / Math.max(1, height - 1) }
  })
}

export function sampleColors(canvas: HTMLCanvasElement) {
  const small = document.createElement('canvas')
  small.width = small.height = 72
  const ctx = small.getContext('2d')
  if (!ctx) return []
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(canvas, 0, 0, 72, 72)
  return suggestSwatches(ctx.getImageData(0, 0, 72, 72))
}

let webp: boolean | undefined

function photoFormat(canvas: HTMLCanvasElement) {
  // Browsers without a WebP encoder silently produce PNG. Probe on a tiny
  // canvas so that an ordinary photo never takes a full PNG encode first.
  if (webp === undefined) {
    const probe = document.createElement('canvas')
    probe.width = probe.height = 1
    webp = probe.toDataURL('image/webp').startsWith('data:image/webp')
  }
  if (webp) return 'image/webp'
  const context = canvas.getContext('2d')
  if (!context) return 'image/png'
  const image = context.getImageData(0, 0, canvas.width, canvas.height)
  for (let i = 3; i < image.data.length; i += 4) if (image.data[i] !== 255) return image
  return 'image/jpeg'
}

export async function encodePhoto(canvas: HTMLCanvasElement) {
  const choice = photoFormat(canvas)
  if (typeof choice !== 'string') {
    const blob = await transparentWebP(choice)
    if (blob) return { blob, colors: sampleColors(canvas) }
  }
  const format = typeof choice === 'string' ? choice : 'image/png'
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (data) =>
        data
          ? resolve(data)
          : reject(new Error('This photo could not be saved. Try another photo.')),
      format,
      format === 'image/webp' ? 0.87 : 0.89,
    )
  })
  return { blob, colors: sampleColors(canvas) }
}
