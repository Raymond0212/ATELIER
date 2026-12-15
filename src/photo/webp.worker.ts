// Only the scalar encoder is needed. Native browser decoders handle all input.
import codec from '@jsquash/webp/codec/enc/webp_enc.js'
import { defaultOptions } from '@jsquash/webp/meta.js'

self.onmessage = async ({ data: image }: MessageEvent<ImageData>) => {
  try {
    const encoder = await codec({ noInitialRun: true })
    const { data, width, height } = image
    const bytes = encoder.encode(data, width, height, {
      ...defaultOptions,
      method: 2,
      quality: 87,
      alpha_quality: 100,
    })
    self.postMessage(bytes ? new Blob([bytes.slice()], { type: 'image/webp' }) : null)
  } catch {
    self.postMessage(null)
  }
}
