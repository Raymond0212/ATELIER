import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import type { toMask } from '../domain/mask'
import modelUrl from '../models/u2netp.onnx?url'
import type { CutoutRequest, CutoutResponse } from './cutout.worker'
import workerUrl from './cutout.worker?worker&url'
import { runtimeCache } from './runtimeCache'

const absolute = (url: string) => new URL(url, document.baseURI).href

const assets = () => [workerUrl, wasmUrl, modelUrl].map(absolute)

export type CutoutStatus = 'ready' | 'partial' | 'missing' | 'unavailable'

async function missingFiles(cache: Cache) {
  const files = assets()
  const copies = await Promise.all(files.map((url) => cache.match(url)))
  // A misconfigured static host may send its HTML fallback for a missing file.
  return files.filter((_, index) => {
    const copy = copies[index]
    return !copy?.ok || copy.headers.get('content-type')?.includes('text/html')
  })
}

export async function cutoutStatus(): Promise<CutoutStatus> {
  try {
    if (!navigator.serviceWorker?.controller || !('caches' in window)) return 'unavailable'
    const missing = await missingFiles(await caches.open(runtimeCache))
    return missing.length === 0
      ? 'ready'
      : missing.length === assets().length
        ? 'missing'
        : 'partial'
  } catch {
    return 'unavailable'
  }
}
export async function cutoutReady() {
  return (await cutoutStatus()) === 'ready'
}

// An explicit opt-in. Cache the same versioned files as the worker without
// starting a model session, decoding an image, or requesting any user data.
export async function downloadCutout(signal: AbortSignal) {
  const cache = await caches.open(runtimeCache)
  const missing = await missingFiles(cache)
  if (!missing.length) return
  await cache.addAll(missing.map((url) => new Request(url, { signal })))
  if ((await missingFiles(cache)).length) throw new Error('Incomplete download')
}

export async function removeCutoutFiles() {
  const cache = await caches.open(runtimeCache)
  await Promise.all(assets().map((url) => cache.delete(url)))
}

const unavailable =
  'Automatic cutout is unavailable. Use the brush, keep the background or try again online.'

export function removeBackground(
  photo: HTMLCanvasElement,
  signal: AbortSignal,
  processing: () => void,
) {
  return new Promise<ReturnType<typeof toMask>>((resolve, reject) => {
    let worker: Worker | undefined
    const stop = () => {
      worker?.terminate()
      window.clearTimeout(timeout)
      signal.removeEventListener('abort', abort)
    }
    const fail = (text: string) => {
      stop()
      reject(new Error(text))
    }
    const abort = () => fail('Cancelled')
    const timeout = window.setTimeout(
      () => fail('Cutout took too long. Try the brush or keep the background.'),
      45000,
    )
    if (signal.aborted) return abort()
    signal.addEventListener('abort', abort)
    try {
      const small = document.createElement('canvas')
      small.width = small.height = 320
      const ctx = small.getContext('2d')
      if (!ctx) return fail(unavailable)
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(photo, 0, 0, 320, 320)
      const rgba = ctx.getImageData(0, 0, 320, 320).data
      worker = new Worker(absolute(workerUrl), { type: 'module', name: 'ATELIER cutout' })
      worker.onerror = (event) => {
        event.preventDefault()
        fail(unavailable)
      }
      worker.onmessageerror = () => fail(unavailable)
      worker.onmessage = ({ data }: MessageEvent<CutoutResponse>) => {
        if ('progress' in data) return processing()
        if ('error' in data) {
          return fail(
            data.error === 'outline'
              ? 'No clear outline found. Crop closer, use the brush or keep the background.'
              : unavailable,
          )
        }
        stop()
        resolve(data)
      }
      const request: CutoutRequest = {
        rgba,
        modelUrl: absolute(modelUrl),
        wasmUrl: absolute(wasmUrl),
      }
      worker.postMessage(request, [rgba.buffer])
    } catch {
      fail(unavailable)
    }
  })
}
