import { ArrowUpToLine, ImageOff, Images, Undo2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { bringForward } from '../domain/capture'
import { uniqueId } from '../domain/identity'
import { loadPhoto } from '../storage/photo'
import { PhotoPicker } from './Capture'
import { Dialog } from './Dialog'
import { NearViewport } from './NearViewport'

export function shots(files: File[]) {
  return files.map((file) => ({ file, id: uniqueId() }))
}
type Shots = ReturnType<typeof shots>
export interface Queue {
  pending: Shots
  change: (next: Shots) => void
}
export function QueueButton({ open }: { open: () => void }) {
  return (
    <button type="button" className="queue-trigger" onClick={open}>
      <Images size={16} />
      Add photos
    </button>
  )
}

// Only one offscreen image is decoded at a time. Keep a small preview while
// its row is visible and drop the source canvas as soon as it is drawn.
let pendingDecode = Promise.resolve()
function Thumbnail({ file }: { file: Blob }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [broken, fail] = useState(false)
  useEffect(() => {
    const canvas = ref.current
    let live = true
    pendingDecode = pendingDecode
      .then(async () => {
        if (!canvas || !live) return
        const source = await loadPhoto(file)
        try {
          if (!live) return
          const ratio = Math.min(1, 160 / Math.max(source.width, source.height))
          canvas.width = Math.max(1, Math.round(source.width * ratio))
          canvas.height = Math.max(1, Math.round(source.height * ratio))
          canvas.getContext('2d')?.drawImage(source, 0, 0, canvas.width, canvas.height)
        } finally {
          source.width = source.height = 0
        }
      })
      .catch(() => {
        if (live) fail(true)
      })
    return () => {
      live = false
      if (canvas) canvas.width = canvas.height = 0
    }
  }, [file])
  return broken ? (
    <span role="img" aria-label="Preview unavailable">
      <ImageOff size={20} />
    </span>
  ) : (
    <canvas ref={ref} />
  )
}

export function CaptureQueue({
  current,
  pending,
  change,
  close,
}: Queue & { current: Blob; close: () => void }) {
  const [removed, undo] = useState<Shots>()
  const count = pending.length + 1
  const label = count === 1 ? '1 photo' : `${count} photos`
  function reorder(next: Shots) {
    undo(undefined)
    change(next)
  }
  return (
    <Dialog title="Capture queue" close={close} className="queue-sheet">
      <div className="queue-body">
        <div className="queue-now">
          <div className="shot">
            <Thumbnail file={current} />
          </div>
          <div>
            <span role="status" className="eyebrow">
              {label} to review
            </span>
            <p>Finish the current piece first. Take more photos now or choose from your library.</p>
          </div>
        </div>
        <PhotoPicker multiple onFiles={(files) => reorder([...pending, ...shots(files)])} />
        {(!!pending.length || removed) && (
          <div className="between queue-caption">
            <span className="eyebrow">Up next</span>
            {removed && (
              <button type="button" onClick={() => reorder(removed)}>
                <Undo2 size={16} />
                Undo removal
              </button>
            )}
          </div>
        )}
        <div className="up-next">
          {pending.map(({ id, file }, index) => (
            <div className="queued" key={id}>
              <div className="shot">
                <NearViewport>
                  <Thumbnail file={file} />
                </NearViewport>
              </div>
              <span>Photo {index + 2}</span>
              {index > 0 ? (
                <button
                  className="icon-button"
                  type="button"
                  aria-label={`Review photo ${index + 2} next`}
                  title="Move up next"
                  onClick={() => reorder(bringForward(pending, index))}
                >
                  <ArrowUpToLine size={18} />
                </button>
              ) : (
                <span className="eyebrow">Next</span>
              )}
              <button
                type="button"
                className="icon-button"
                aria-label={`Remove photo ${index + 2}`}
                onClick={() => {
                  undo(pending)
                  change(pending.filter((item) => item.id !== id))
                }}
              >
                <X size={17} />
              </button>
            </div>
          ))}
        </div>
        <p className="hint">
          Only saved pieces stay in your closet. Finish the queue before reloading.
        </p>
        <div className="finish-queue">
          <button type="button" className="button solid wide" onClick={close}>
            Review {label}
          </button>
        </div>
      </div>
    </Dialog>
  )
}
