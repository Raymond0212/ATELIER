import { Scissors } from 'lucide-react'
import { useEffect, useEffectEvent, useState } from 'react'
import { type Frame, fullFrame } from '../domain/framing'
import { fittedFrame } from '../domain/maskView'
import { cutoutReady, removeBackground } from '../photo/assistant'
import { editableLayer, modelLayer, projectMask } from '../photo/layer'
import { renderFrame } from '../storage/photo'
import { Dialog } from './Dialog'

interface Result {
  mask: HTMLCanvasElement
  fitted?: Frame
  uncertain: boolean
}
export interface PhotoBatch {
  remaining: number
  active: boolean
  carry: (active: boolean) => void
}

interface Props {
  source: HTMLCanvasElement | null
  frame: Frame
  automatic: boolean
  group?: PhotoBatch
  apply: (result: Result) => void
  fail: (message: string) => void
}

type Step = 'idle' | 'checking' | 'ask' | 'run'

// The same opacity layer as the full editor. Fit only transparent margins,
// and leave the full frame in view for uncertain edges.
async function prepare(
  source: HTMLCanvasElement,
  frame: Frame,
  signal: AbortSignal,
  progress: () => void,
): Promise<Result> {
  const photo = frame === fullFrame ? source : document.createElement('canvas')
  try {
    if (photo !== source) renderFrame(source, photo, frame)
    const { alpha, uncertain } = await removeBackground(photo, signal, progress)
    const editor = editableLayer(photo, modelLayer(alpha))
    const mask = projectMask(source, frame, editor.mask())
    if (uncertain) return { mask, uncertain }
    return { mask, uncertain, fitted: fittedFrame(frame, editor.history) }
  } finally {
    if (photo !== source) photo.width = photo.height = 0
  }
}

// Batch consent belongs to the waiting files, never a global preference.
// New photos added or imported later still start in manual mode. Only the
// current entry starts a worker, so canceling always frees the full model.
export function useAutoCutout({ source, frame, group, automatic, apply, fail }: Props) {
  const [step, go] = useState<Step>(automatic ? 'run' : 'idle')
  const [local, ready] = useState(false)
  const [notice, announce] = useState('')
  const [finding, setFinding] = useState(false)
  const remaining = group?.remaining ?? 0
  const batch = !!group?.active && remaining > 0
  function carry(active: boolean) {
    if (remaining) group?.carry(active)
  }
  function stop() {
    go('idle')
    if (batch) carry(false)
  }
  const failure = useEffectEvent((message: string) => {
    stop()
    fail(message)
  })
  const success = useEffectEvent((result: Result) => {
    go('idle')
    apply(result)
  })
  useEffect(() => {
    if (step !== 'checking') return
    let current = true
    void cutoutReady().then((cached) => {
      if (!current) return
      if (!cached && !navigator.onLine) {
        failure(
          'Automatic cutout needs its first download. You can still use Cutout to erase by hand or keep this photo offline.',
        )
        return
      }
      ready(cached)
      go(cached && !remaining ? 'run' : 'ask')
    })
    return () => {
      current = false
    }
  }, [step, remaining])
  useEffect(() => {
    if (!source || step !== 'run') return
    const controller = new AbortController()
    const { signal } = controller
    void prepare(source, frame, signal, () => {
      if (!signal.aborted) setFinding(true)
    })
      .then((result) => {
        if (!signal.aborted) success(result)
      })
      .catch((error: Error) => {
        if (!signal.aborted) failure(error.message)
      })
    return () => controller.abort()
  }, [source, frame, step])
  const asking = step === 'ask'
  const prompt = asking && (
    <Dialog title="Auto cutout" close={() => go('idle')} className="confirm">
      <div className="confirm-body cutout-question">
        <p>
          {remaining ? 'Review each cutout one at a time.' : 'Preview the cutout before saving.'}{' '}
          You can touch up edges or keep the original background.
        </p>
        <p className="hint">
          {local ? 'Ready offline.' : 'Optional 19.5 MB download on first use.'} Photos stay on this
          device.
        </p>
        {!!remaining && (
          <button
            type="button"
            className="button solid wide"
            onClick={() => {
              carry(true)
              go('run')
            }}
          >
            <Scissors size={16} /> Preview all {remaining + 1}
          </button>
        )}
        <button
          type="button"
          className={`button ${remaining ? 'outline' : 'solid'} wide`}
          onClick={() => {
            if (batch) carry(false)
            go('run')
          }}
        >
          {remaining ? 'This photo only' : 'Preview cutout'}
        </button>
      </div>
    </Dialog>
  )
  return {
    batch,
    asking,
    prompt,
    notice,
    stop: () => {
      announce(batch ? 'Batch cutouts stopped.' : 'Auto cutout stopped.')
      stop()
    },
    busy: step === 'checking' || step === 'run',
    status: finding ? 'Finding edges on this device…' : 'Preparing cutout…',
    start: () => {
      announce('')
      setFinding(false)
      go('checking')
    },
  }
}
