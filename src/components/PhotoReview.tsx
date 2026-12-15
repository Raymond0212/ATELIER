import { Crop, RotateCw, Scan, ScanLine, Scissors, Undo2 } from 'lucide-react'
import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { dimensions, type Frame, fullFrame, rotateFrame } from '../domain/framing'
import { fitToMask, selectedArea } from '../domain/maskView'
import { encodePhoto, renderFrame } from '../storage/photo'
import { CaptureQueue, type Queue, QueueButton } from './CaptureQueue'
import { CropBox } from './CropBox'
import { CutoutEditor } from './CutoutEditor'
import { Dialog } from './Dialog'
import { PhotoComparison } from './PhotoComparison'
import { useRaster } from './useRaster'

export interface ReviewedPhoto {
  blob: Blob
  colors: string[]
  frame: Frame
  mask?: HTMLCanvasElement
}

interface Props {
  file: Blob
  queue?: Queue
  accept: (photo: ReviewedPhoto) => void
  cancel: () => void
  fail: (message: string) => void
  position?: string
  skip: () => void
  initialFrame?: Frame
  initialMask?: HTMLCanvasElement
}

export function PhotoReview({
  file,
  queue,
  accept,
  cancel,
  fail,
  position,
  skip,
  initialFrame,
  initialMask,
}: Props) {
  const source = useRaster(file, fail)
  const preview = useRef<HTMLCanvasElement>(null)
  const [frame, setFrame] = useState<Frame>(initialFrame ?? fullFrame)
  const [priorFit, setPriorFit] = useState<Frame>()
  const [fitMessage, setFitMessage] = useState('')
  const [mask, setMask] = useState(initialMask)
  const [cutout, setCutout] = useState(false)
  const [adding, showQueue] = useState(false)
  const [crop, setCrop] = useState<Frame['crop'] | null>(null)
  const [before, setBefore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const reject = useEffectEvent(fail)
  const cropping = !!crop
  const shown = before ? fullFrame : cropping ? { turns: frame.turns, crop: fullFrame.crop } : frame
  const size = source && dimensions(source, shown)
  const turns = shown.turns
  const area = shown.crop
  useLayoutEffect(() => {
    if (cutout || adding || !source || !preview.current) return
    try {
      renderFrame(source, preview.current, { turns, crop: area }, before ? undefined : mask)
    } catch (e) {
      reject((e as Error).message)
    }
  }, [source, turns, area, before, mask, cutout, adding])

  function reframe(next: Frame) {
    setPriorFit(undefined)
    setFitMessage('')
    setFrame(next)
  }

  function fit() {
    if (priorFit) return reframe(priorFit)
    const image = preview.current
    if (!image || before || !mask) return
    try {
      const result = image.getContext('2d')?.getImageData(0, 0, image.width, image.height)
      if (!result) throw new Error()
      const area = fitToMask(result.data, result.width, result.height, 4)
      if (area.w === 1 && area.h === 1) {
        setFitMessage('The cutout already fills the frame.')
        return
      }
      setPriorFit(frame)
      setFitMessage('Trimmed clear margins around your garment.')
      setFrame({ ...frame, crop: selectedArea(frame.crop, area) })
    } catch {
      setError('Could not fit the garment. You can still use Crop.')
    }
  }
  async function commit(original: boolean) {
    if (!source || busy) return
    setBusy(true)
    setError('')
    const output = document.createElement('canvas')
    try {
      const selection = original ? fullFrame : frame
      const layer = original ? undefined : mask
      renderFrame(source, output, selection, layer)
      const result = await encodePhoto(output)
      accept({ ...result, frame: selection, mask: layer })
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    } finally {
      output.width = output.height = 0
    }
  }
  function dismiss() {
    if (busy) return
    if (crop) setCrop(null)
    else cancel()
  }
  if (adding && queue)
    return <CaptureQueue current={file} {...queue} close={() => showQueue(false)} />
  if (cutout && source)
    return (
      <CutoutEditor
        source={source}
        frame={frame}
        mask={mask}
        cancel={() => setCutout(false)}
        apply={(edited) => {
          setPriorFit(undefined)
          setFitMessage('')
          setMask(edited)
          setCutout(false)
        }}
      />
    )
  return (
    <Dialog
      title="Review photo"
      close={dismiss}
      className="review-sheet"
      action={
        source && queue && !busy && !crop ? <QueueButton open={() => showQueue(true)} /> : null
      }
    >
      {!source || !size ? (
        <p className="preparing" role="status">
          Preparing photo…
        </p>
      ) : (
        <div className="photo-review">
          {position && !crop && (
            <div className="between queue-position">
              <span className="eyebrow">{position}</span>
              <button type="button" disabled={busy} className="button plain" onClick={skip}>
                Skip photo
              </button>
            </div>
          )}
          {!crop && <PhotoComparison original={before} toggle={setBefore} />}
          <div className="photo-mat">
            <div
              className="photo-stage"
              style={{ width: `min(100%, calc(var(--photo-space) * ${size.width / size.height}))` }}
            >
              <canvas ref={preview} aria-label="Photo preview" />
              {crop && <CropBox crop={crop} change={setCrop} />}
            </div>
          </div>
          {crop ? (
            <>
              <p className="hint">
                Drag a corner to frame the garment. Move the center to reposition the crop. Arrow
                keys also work.
              </p>
              <div className="form-end">
                <button className="button plain" type="button" onClick={() => setCrop(null)}>
                  Cancel
                </button>
                <button
                  className="button solid"
                  type="button"
                  onClick={() => {
                    reframe({ ...frame, crop })
                    setCrop(null)
                  }}
                >
                  Apply crop
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="photo-tools frame-tools">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setBefore(false)
                    setCrop(frame.crop)
                  }}
                >
                  <Crop size={19} />
                  Crop
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setBefore(false)
                    reframe(rotateFrame(frame))
                  }}
                >
                  <RotateCw size={19} />
                  Rotate
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setBefore(false)
                    setCutout(true)
                  }}
                >
                  <Scissors size={19} />
                  Cutout
                </button>
                {mask && (
                  <button
                    aria-label={priorFit ? 'Undo fit' : 'Fit garment'}
                    title={priorFit ? 'Undo fit' : 'Trim clear edges'}
                    type="button"
                    disabled={busy || before}
                    onClick={fit}
                  >
                    {priorFit ? <Undo2 size={19} /> : <ScanLine size={19} />}
                    {priorFit ? 'Undo fit' : 'Fit'}
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    reframe(fullFrame)
                    setMask(undefined)
                    setBefore(false)
                  }}
                >
                  <Scan size={19} />
                  Reset
                </button>
              </div>
              {!!fitMessage && !before && (
                <p className="hint fit-message" role="status">
                  {fitMessage}
                </p>
              )}
              {error && (
                <p role="alert" className="problem">
                  {error}
                </p>
              )}
              <button
                className="button solid wide"
                type="button"
                disabled={busy}
                onClick={() => void commit(before)}
              >
                {busy ? 'Preparing…' : 'Use photo'}
              </button>
              <button
                className="button plain wide"
                type="button"
                disabled={busy}
                onClick={() => void commit(true)}
              >
                Keep original framing
              </button>
            </>
          )}
        </div>
      )}
    </Dialog>
  )
}
