import workerUrl from './webp.worker?worker&url'

// WebKit can decode WebP on supported devices, but may only offer PNG for
// transparent canvas exports. Bound how long a slow optional download can
// delay the save action. The browser's native PNG path always remains available.
export async function transparentWebP(image: ImageData) {
  if (!navigator.onLine) {
    // Do not wait for a worker fetch that cannot succeed on first use.
    try {
      if (!(await caches.match(workerUrl))) return null
    } catch {
      return null
    }
  }
  return new Promise<Blob | null>((resolve) => {
    let worker: Worker | undefined
    const finish = (file: Blob | null) => {
      window.clearTimeout(timer)
      worker?.terminate()
      resolve(file)
    }
    const timer = window.setTimeout(() => finish(null), 4000)
    try {
      worker = new Worker(workerUrl, {
        type: 'module',
        name: 'ATELIER photo',
      })
      worker.onerror = (event) => {
        event.preventDefault()
        finish(null)
      }
      worker.onmessageerror = () => finish(null)
      worker.onmessage = ({ data }: MessageEvent<Blob | null>) => finish(data)
      worker.postMessage(image, [image.data.buffer])
    } catch {
      finish(null)
    }
  })
}
