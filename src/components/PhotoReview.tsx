import { Crop, RotateCw, Scan, ScanLine, Scissors, Sparkles, Undo2 } from 'lucide-react'
import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { dimensions, type Frame, fullFrame, rotateFrame } from '../domain/framing'
import { fitToMask, selectedArea } from '../domain/maskView'
import type { Category, ColorProfile, Piece } from '../domain/types'
import { useUnloadWarning } from '../pwa/activation'
import { encodePhoto, renderFrame, sampleColors } from '../storage/photo'
import { CaptureQueue, captureBatch, type Queue, QueueButton } from './CaptureQueue'
import { CropBox } from './CropBox'
import { CutoutEditor } from './CutoutEditor'
import { Dialog, DiscardChanges } from './Dialog'
import { PhotoComparison } from './PhotoComparison'
import { PhotoColorButton, QuickSave } from './QuickSave'
import { ReviewColors } from './ReviewColors'
import { type PhotoBatch, useAutoCutout } from './useAutoCutout'
import { useRaster } from './useRaster'

export interface PhotoAdjustments {
  frame: Frame
  priorFit?: Frame
  mask?: HTMLCanvasElement
}

export interface ReviewedPhoto {
  blob: Blob
  colors: string[]
  suggestions?: string[]
  adjustments: PhotoAdjustments
}

interface Props {
  profile?: ColorProfile
  file: Blob
  queue?: Queue
  existing?: { piece: Piece; group: PhotoBatch; canReview: boolean }
  automatic: boolean
  accept: (photo: ReviewedPhoto) => void
  quickSave?: (photo: ReviewedPhoto, category: Category) => Promise<boolean>
  saveError?: string
  cancel: () => void
  fail: (message: string) => void
  position?: string
  skip: () => void
  initial?: PhotoAdjustments
}

export function PhotoReview({
  file,
  profile,
  queue,
  existing,
  automatic,
  accept,
  quickSave,
  saveError,
  cancel,
  fail,
  position,
  skip,
  initial,
}: Props) {
  const source = useRaster(file, fail)
  const preview = useRef<HTMLCanvasElement>(null)
  const [frame, setFrame] = useState<Frame>(initial?.frame ?? fullFrame)
  const [priorFit, setPriorFit] = useState(initial?.priorFit)
  const [fitMessage, setFitMessage] = useState('')
  const [mask, setMask] = useState(initial?.mask)
  const [cutout, setCutout] = useState(false)
  const [adding, showQueue] = useState(false)
  const [crop, setCrop] = useState<Frame['crop'] | null>(null)
  const [before, setBefore] = useState(false)
  const [encoding, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [chosen, setChosen] = useState<string[] | undefined>(existing?.piece.colors)
  const [discard, confirmDiscard] = useState(false)
  const [picker, pick] = useState<HTMLCanvasElement | null>(null)
  const colors = chosen ?? suggestions
  const auto = useAutoCutout({
    source,
    frame,
    group: existing?.group ?? captureBatch(queue),
    automatic,
    apply: ({ mask, uncertain, fitted }) => {
      setMask(mask)
      setBefore(false)
      setPriorFit(fitted ? frame : undefined)
      if (fitted) setFrame(fitted)
      setFitMessage(uncertain ? 'Check the edges. Use Cutout to restore any missing fabric.' : '')
    },
    fail: setError,
  })
  const busy = encoding || auto.busy
  const offerQuickSave = !!quickSave && !crop && !before
  const sample = (!!quickSave || !!existing) && !crop && !before
  const changedFrame = !!mask || frame.turns !== 0 || frame.crop.w < 1 || frame.crop.h < 1
  // A migrated piece can still have only a tone tag. Opening its picture
  // must not turn a suggested swatch into an unsaved change.
  const provisional = !!existing && !existing.piece.colors && !chosen
  const changed =
    changedFrame || (!provisional && colors.join() !== (existing?.piece.colors ?? []).join())
  useUnloadWarning(!!existing && changed)
  const editColors = () => {
    if (busy) return
    if (before) setBefore(false)
    else pick(preview.current)
  }
  const reject = useEffectEvent(fail)
  const cropping = !!crop
  const shown = before ? fullFrame : cropping ? { turns: frame.turns, crop: fullFrame.crop } : frame
  const size = source && dimensions(source, shown)
  const turns = shown.turns
  const area = shown.crop
  useLayoutEffect(() => {
    if (discard || auto.asking || cutout || adding || picker || !source || !preview.current) return
    try {
      renderFrame(source, preview.current, { turns, crop: area }, before ? undefined : mask)
      if (sample) setSuggestions(sampleColors(preview.current))
    } catch (e) {
      reject((e as Error).message)
    }
  }, [source, turns, area, before, mask, cutout, adding, sample, auto.asking, picker, discard])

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
  async function commit(original: boolean, category?: Category) {
    if (!source || busy) return
    setBusy(true)
    setError('')
    // A swatch-only correction must preserve the exact file in the closet.
    if (existing && !changedFrame) {
      accept({ blob: file, colors, adjustments: { frame } })
      return
    }
    const output = document.createElement('canvas')
    try {
      const selection = original ? fullFrame : frame
      const layer = original ? undefined : mask
      renderFrame(source, output, selection, layer)
      const result = await encodePhoto(output)
      const photo = {
        blob: result.blob,
        colors: provisional ? [] : (chosen ?? result.colors),
        suggestions: chosen ? result.colors : undefined,
        adjustments: { frame: selection, mask: layer, priorFit: original ? undefined : priorFit },
      }
      if (quickSave && category && photo.colors.length) {
        if (!(await quickSave(photo, category))) setBusy(false)
      } else accept(photo)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    } finally {
      output.width = output.height = 0
    }
  }
  function dismiss() {
    if (auto.busy) return auto.stop()
    if (busy) return
    if (crop) setCrop(null)
    else if (existing && changed) confirmDiscard(true)
    else cancel()
  }
  if (discard) return <DiscardChanges resume={() => confirmDiscard(false)} discard={cancel} />
  if (auto.prompt) return auto.prompt
  if (picker)
    return (
      <ReviewColors
        profile={profile}
        preview={picker}
        suggestions={suggestions}
        colors={colors}
        close={() => pick(null)}
        apply={(colors) => {
          setChosen(existing && !existing.piece.colors ? (colors ?? suggestions) : colors)
          pick(null)
        }}
      />
    )
  if (adding && queue)
    return <CaptureQueue current={file} {...queue} close={() => showQueue(false)} />
  if (cutout && source)
    return (
      <CutoutEditor
        source={source}
        frame={priorFit ?? frame}
        mask={mask}
        cancel={() => setCutout(false)}
        refit={!!priorFit}
        apply={(edited, fitted) => {
          if (fitted) {
            setFrame(fitted)
            setFitMessage('')
          } else reframe(priorFit ?? frame)
          setMask(edited)
          setCutout(false)
        }}
      />
    )
  return (
    <Dialog
      title={existing ? 'Edit photo' : 'Review photo'}
      close={dismiss}
      className="review-sheet"
      action={
        source && !busy && !crop ? (
          queue ? (
            <QueueButton open={() => showQueue(true)} />
          ) : existing?.canReview && !changed ? (
            <button type="button" className="queue-trigger" onClick={dismiss}>
              Review edits
            </button>
          ) : null
        ) : null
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
              {auto.batch && !auto.busy && (
                <button
                  type="button"
                  className="stop-batch"
                  aria-label="Batch on. Stop batch cutouts"
                  disabled={busy}
                  onClick={auto.stop}
                >
                  Batch on <span aria-hidden="true">×</span>
                </button>
              )}
              <button type="button" disabled={busy} className="button plain" onClick={skip}>
                Skip photo
              </button>
            </div>
          )}
          {!crop && (
            <PhotoComparison original={before} toggle={setBefore} disabled={busy}>
              {auto.busy ? (
                <button type="button" className="auto-cutout" onClick={auto.stop}>
                  Stop auto cutout
                </button>
              ) : mask ? (
                <button
                  type="button"
                  className="auto-cutout"
                  disabled={busy}
                  onClick={() => {
                    reframe(priorFit ?? frame)
                    setMask(undefined)
                    setBefore(false)
                    setError('')
                  }}
                >
                  Keep background
                </button>
              ) : (
                <button
                  type="button"
                  className="auto-cutout"
                  disabled={busy}
                  onClick={() => {
                    setError('')
                    setBefore(false)
                    auto.start()
                  }}
                >
                  <Sparkles size={15} /> Auto cutout
                </button>
              )}
            </PhotoComparison>
          )}
          <div className="photo-mat">
            <div
              className="photo-stage"
              style={{ width: `min(100%, calc(var(--photo-space) * ${size.width / size.height}))` }}
            >
              <canvas ref={preview} aria-label="Photo preview" />
              {crop && <CropBox crop={crop} change={setCrop} />}
              {auto.busy && (
                <span className="auto-progress" role="status">
                  {auto.status}
                </span>
              )}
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
              {auto.notice && (
                <p className="hint fit-message" role="status">
                  {auto.notice}
                </p>
              )}
              {(error || saveError) && (
                <p role="alert" className="problem">
                  {error || saveError}
                </p>
              )}
              {existing ? (
                <div className="edit-photo-actions">
                  <div className="between">
                    <div>
                      <strong>{existing.piece.name}</strong>
                      <span className="hint">
                        {before
                          ? 'Original photo'
                          : provisional
                            ? 'Suggested colors'
                            : chosen === existing.piece.colors && chosen
                              ? 'Saved colors'
                              : 'Photo colors'}
                      </span>
                    </div>
                    {!!colors.length && (
                      <PhotoColorButton
                        original={before}
                        colors={colors}
                        edit={editColors}
                        disabled={busy}
                      />
                    )}
                  </div>
                  <button
                    className="button solid wide"
                    type="button"
                    disabled={busy || before || !changed}
                    onClick={() => void commit(false)}
                  >
                    {encoding
                      ? 'Preparing…'
                      : existing.group.remaining
                        ? 'Keep edit & next'
                        : 'Review change'}
                  </button>
                </div>
              ) : (
                <>
                  {quickSave && colors.length > 0 && (
                    <QuickSave
                      edit={editColors}
                      original={before}
                      colors={colors}
                      busy={busy}
                      save={(category) => void commit(false, category)}
                    />
                  )}
                  <button
                    className="button solid wide"
                    type="button"
                    disabled={busy}
                    aria-description={
                      before ? 'Edit details with the original framing' : 'Edit piece details'
                    }
                    onClick={() => void commit(before)}
                  >
                    {encoding ? 'Preparing…' : 'Use photo'}
                    {before && !busy && <span aria-hidden="true">· Original</span>}
                    {offerQuickSave && !busy && colors.length > 0 && (
                      <span className="edit-next" aria-hidden="true">
                        · Edit details
                      </span>
                    )}
                  </button>
                  {before ? (
                    <p className="original-note">Keeps the full frame and background.</p>
                  ) : (
                    <button
                      className="button plain wide"
                      type="button"
                      disabled={busy}
                      onClick={() => void commit(true)}
                    >
                      Keep original framing
                    </button>
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}
    </Dialog>
  )
}
