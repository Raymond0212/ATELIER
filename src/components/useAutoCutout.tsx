import { Scissors } from 'lucide-react'
import { useEffect, useEffectEvent, useState } from 'react'
import { type Frame, fullFrame } from '../domain/framing'
import { fittedFrame } from '../domain/maskView'
import { t } from '../i18n'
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
        failure(t('auto.offline'))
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
    <Dialog title={t('cutout.auto')} close={() => go('idle')} className="confirm">
      <div className="confirm-body cutout-question">
        <p>{t('auto.preview', { instruction: remaining ? t('auto.each') : t('auto.one') })}</p>
        <p className="hint">
          {t('auto.privacy', { download: local ? t('cutout.ready') : t('cutout.optional') })}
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
            <Scissors size={16} /> {t('auto.all', { count: remaining + 1 })}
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
          {remaining ? t('auto.this') : t('auto.previewCutout')}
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
      announce(batch ? t('auto.stoppedBatch') : t('auto.stopped'))
      stop()
    },
    busy: step === 'checking' || step === 'run',
    status: finding ? t('cutout.finding') : t('cutout.preparing'),
    start: () => {
      announce('')
      setFinding(false)
      go('checking')
    },
  }
}
