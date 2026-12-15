import * as ort from 'onnxruntime-web/wasm'
import { modelInput, toMask } from '../domain/mask'

export interface CutoutRequest {
  rgba: Uint8ClampedArray
  modelUrl: string
  wasmUrl: string
}
export type CutoutResponse =
  { progress: 'processing' } | { error: 'load' | 'outline' } | ReturnType<typeof toMask>

// This module, its runtime and the model are excluded from the app precache.
// A single short-lived worker allows a real cancel, including during inference.
self.onmessage = async ({ data }: MessageEvent<CutoutRequest>) => {
  const { rgba, modelUrl, wasmUrl } = data
  try {
    ort.env.wasm.numThreads = 1
    ort.env.wasm.wasmPaths = { wasm: wasmUrl }
    const session = await ort.InferenceSession.create(modelUrl, { executionProviders: ['wasm'] })
    self.postMessage({ progress: 'processing' } satisfies CutoutResponse)
    const input = new ort.Tensor('float32', modelInput(rgba), [1, 3, 320, 320])
    const output = session.outputNames[0]
    const result = await session.run({ [session.inputNames[0]]: input }, [output])
    try {
      const mask = toMask(result[output].data as Float32Array)
      self.postMessage(mask, { transfer: [mask.alpha.buffer] })
    } catch {
      self.postMessage({ error: 'outline' } satisfies CutoutResponse)
    }
  } catch {
    self.postMessage({ error: 'load' } satisfies CutoutResponse)
  }
}
