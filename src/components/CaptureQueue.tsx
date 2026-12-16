import { ArrowUpToLine, ImageOff, Images, Undo2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { bringForward } from '../domain/capture'
import { uniqueId } from '../domain/identity'
import { t } from '../i18n'
import { loadPhoto } from '../storage/photo'
import { PhotoPicker } from './Capture'
import { Dialog } from './Dialog'
import { NearViewport } from './NearViewport'
import type { PhotoBatch } from './useAutoCutout'

interface Shot {
  file: File
  id: string
  automatic?: boolean
}
export function shots(files: File[]): Shot[] {
  return files.map((file) => ({ file, id: uniqueId() }))
}
type Shots = Shot[]
export interface Queue {
  pending: Shots
  change: (next: Shots) => void
}
export function captureBatch(queue?: Queue): PhotoBatch | undefined {
  if (!queue) return
  return {
    remaining: queue.pending.length,
    active: queue.pending.some((item) => item.automatic),
    carry: (active) => queue.change(queue.pending.map((item) => ({ ...item, automatic: active }))),
  }
}

export function QueueButton({ open }: { open: () => void }) {
  return (
    <button type="button" className="queue-trigger" onClick={open}>
      <Images size={16} />
      {t('queue.add')}
    </button>
  )
}

// Only one offscreen image is decoded at a time. Keep a small preview while
// its row is visible and drop the source canvas as soon as it is drawn.
let pendingDecode = Promise.resolve()
export function Thumbnail({ file }: { file: Blob }) {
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
    <span role="img" aria-label={t('queue.unavailable')}>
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
  const label = t('count.photos', { count })
  function reorder(next: Shots) {
    undo(undefined)
    change(next)
  }
  return (
    <Dialog title={t('queue.title')} close={close} className="queue-sheet">
      <div className="queue-body">
        <div className="queue-now">
          <div className="shot">
            <Thumbnail file={current} />
          </div>
          <div>
            <span role="status" className="eyebrow">
              {t('queue.remaining', { photos: label })}
            </span>
            <p>{t('queue.hint')}</p>
          </div>
        </div>
        <PhotoPicker multiple onFiles={(files) => reorder([...pending, ...shots(files)])} />
        {(!!pending.length || removed) && (
          <div className="between queue-caption">
            <span className="eyebrow">{t('queue.upNext')}</span>
            {removed && (
              <button type="button" onClick={() => reorder(removed)}>
                <Undo2 size={16} />
                {t('queue.undo')}
              </button>
            )}
          </div>
        )}
        <div className="up-next">
          {pending.map(({ id, file, automatic }, index) => (
            <div className="queued" key={id}>
              <div className="shot">
                <NearViewport>
                  <Thumbnail file={file} />
                </NearViewport>
              </div>
              <span>
                {t('queue.photo', { index: index + 2 })}
                {automatic && <small>{t('cutout.auto')}</small>}
              </span>
              {index > 0 ? (
                <button
                  className="icon-button"
                  type="button"
                  aria-label={t('queue.prioritize', { index: index + 2 })}
                  title={t('queue.move')}
                  onClick={() => reorder(bringForward(pending, index))}
                >
                  <ArrowUpToLine size={18} />
                </button>
              ) : (
                <span className="eyebrow">{t('common.next')}</span>
              )}
              <button
                type="button"
                className="icon-button"
                aria-label={t('queue.remove', { index: index + 2 })}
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
        <p className="hint">{t('queue.warning')}</p>
        <div className="finish-queue">
          <button type="button" className="button solid wide" onClick={close}>
            {t('queue.review', { photos: label })}
          </button>
        </div>
      </div>
    </Dialog>
  )
}
