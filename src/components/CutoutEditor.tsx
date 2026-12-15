import { Eraser, Scissors } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Frame } from '../domain/framing'
import { cutoutReady, removeBackground } from '../photo/assistant'
import { editableLayer, modelLayer, projectMask } from '../photo/layer'
import { renderFrame } from '../storage/photo'
import { Dialog } from './Dialog'
import { MaskBrush } from './MaskBrush'
import { PhotoComparison } from './PhotoComparison'

interface Props {
  source: HTMLCanvasElement
  frame: Frame
  mask?: HTMLCanvasElement
  apply: (mask?: HTMLCanvasElement) => void
  cancel: () => void
}

export function CutoutEditor({ source, frame, mask, apply, cancel }: Props) {
  const run = useRef<AbortController | null>(null)
  const [photo, setPhoto] = useState<HTMLCanvasElement>()
  const [local, setLocal] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [editor, setEditor] = useState<ReturnType<typeof editableLayer>>()
  const [original, setOriginal] = useState(false)
  const [warning, setWarning] = useState(false)

  useLayoutEffect(() => {
    const framed = document.createElement('canvas')
    try {
      renderFrame(source, framed, frame)
      setPhoto(framed)
      if (mask) {
        const projected = document.createElement('canvas')
        renderFrame(mask, projected, frame)
        setEditor(editableLayer(framed, projected))
      }
    } catch (e) {
      setError((e as Error).message)
    }
    return () => {
      run.current?.abort()
      framed.width = framed.height = 0
    }
  }, [source, frame, mask])
  useEffect(() => {
    let live = true
    void cutoutReady().then((ready) => {
      if (live) setLocal(ready)
    })
    return () => {
      live = false
    }
  }, [])

  function startBrush() {
    if (!photo) return
    setError('')
    try {
      setEditor(editableLayer(photo))
    } catch (e) {
      setError((e as Error).message)
    }
  }
  async function assist() {
    if (!photo || run.current) return
    if (!navigator.onLine && !local && !(await cutoutReady())) {
      setError(
        'Automatic cutout is unavailable until its first download. You can still erase by hand or keep the background.',
      )
      return
    }
    const controller = new AbortController()
    run.current = controller
    setBusy(local ? 'Preparing cutout…' : 'Loading cutout tool…')
    setError('')
    try {
      const { alpha, uncertain } = await removeBackground(photo, controller.signal, () =>
        setBusy('Finding edges on this device…'),
      )
      if (controller.signal.aborted) return
      setWarning(uncertain)
      setEditor(editableLayer(photo, modelLayer(alpha)))
    } catch (e) {
      if (!controller.signal.aborted) setError((e as Error).message)
    } finally {
      if (run.current === controller) {
        run.current = null
        setBusy('')
      }
    }
  }

  function finish() {
    if (!editor) return
    if (!editor.history.alpha.some((alpha) => alpha >= 128)) {
      setError('The whole photo is erased. Undo a stroke or restore part of the garment.')
      return
    }
    try {
      apply(projectMask(source, frame, editor.mask(), mask))
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <Dialog title="Cutout" close={cancel} className="review-sheet">
      <div className="photo-review cutout">
        {editor ? (
          <>
            <PhotoComparison original={original} toggle={setOriginal} label="Cutout" />
            <MaskBrush
              layer={editor}
              warning={warning}
              original={original}
              onChange={() => {
                if (error) setError('')
              }}
            />
          </>
        ) : (
          photo && (
            <div className="photo-mat">
              <div
                className="photo-stage"
                style={{
                  width: `min(100%, calc(var(--photo-space) * ${photo.width / photo.height}))`,
                }}
              >
                <canvas
                  width={photo.width}
                  height={photo.height}
                  aria-label="Original garment"
                  ref={(el) => {
                    el?.getContext('2d')?.drawImage(photo, 0, 0)
                  }}
                />
              </div>
            </div>
          )
        )}
        {error && (
          <p role="alert" className="problem">
            {error}
          </p>
        )}
        {editor ? (
          <button type="button" className="button solid wide" disabled={original} onClick={finish}>
            Apply cutout
          </button>
        ) : busy ? (
          <div className="cutout-loading">
            <p role="status" className="hint">
              {busy}
            </p>
            <button
              type="button"
              className="button outline wide"
              onClick={() => {
                run.current?.abort()
                run.current = null
                setBusy('')
              }}
            >
              Stop
            </button>
          </div>
        ) : (
          photo && (
            <>
              <p className="hint">
                {local ? 'Ready offline.' : 'Optional 19.5 MB download on first use.'} Your photo
                stays on this device. You can touch up the edges before saving.
              </p>
              <button type="button" className="button solid wide" onClick={() => void assist()}>
                <Scissors size={17} />
                Remove background
              </button>
              <button type="button" className="button outline wide hand-erase" onClick={startBrush}>
                <Eraser size={17} />
                Erase by hand
              </button>
            </>
          )
        )}
        <button type="button" className="button plain wide" onClick={() => apply()}>
          Keep background
        </button>
      </div>
    </Dialog>
  )
}
