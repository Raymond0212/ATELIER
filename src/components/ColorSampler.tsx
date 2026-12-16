import {
  type KeyboardEvent,
  type PointerEvent,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { colorInfo, hexColor, validColor } from '../domain/color'
import { labelFor } from '../domain/labels'
import { t } from '../i18n'
import { sampleOptions } from '../storage/photo'
import { Dialog } from './Dialog'
import { SampleLoupe } from './SampleLoupe'
import { useRaster } from './useRaster'

interface Props {
  file: Blob
  main?: string
  compare?: boolean
  close: () => void
  select: (color: string, accent: boolean) => void
}

const clamp = (fraction: number) => Math.max(0, Math.min(1, fraction))
const offsets: Record<string, [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
}

interface EyedropperProps {
  source: HTMLCanvasElement
  color: string
  choose: (hex: string) => void
  startOnFirst?: boolean
}

export function PhotoEyedropper({ source, color, choose, startOnFirst }: EyedropperProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [point, setPoint] = useState<{ x: number; y: number }>()
  const [choices, offer] = useState<ReturnType<typeof sampleOptions>>([])
  const setColor = useEffectEvent(choose)
  useLayoutEffect(() => {
    const canvas = ref.current
    if (!canvas || !source) return
    canvas.width = source.width
    canvas.height = source.height
    canvas.getContext('2d')?.drawImage(source, 0, 0)
    const options = sampleOptions(source)
    offer(options)
    if (startOnFirst && options[0]) setPoint(options[0])
  }, [source, startOnFirst])
  useLayoutEffect(() => {
    if (!point) return
    const x = Math.round(point.x * (source.width - 1))
    const y = Math.round(point.y * (source.height - 1))
    const pixel = source.getContext('2d')?.getImageData(x, y, 1, 1).data
    setColor(pixel && pixel[3] >= 128 ? hexColor(pixel[0], pixel[1], pixel[2]) : '')
  }, [point, source])

  function move(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary) return
    const target = event.currentTarget
    if (event.type === 'pointerdown') target.setPointerCapture(event.pointerId)
    else if (!target.hasPointerCapture(event.pointerId)) return
    const rect = target.getBoundingClientRect()
    setPoint({
      x: clamp((event.clientX - rect.left) / rect.width),
      y: clamp((event.clientY - rect.top) / rect.height),
    })
  }
  function adjust(event: KeyboardEvent<HTMLButtonElement>) {
    const delta = offsets[event.key]
    if (!source || !delta) return
    event.preventDefault()
    const step = event.shiftKey ? 10 : 1
    const origin = point ?? choices.find((item) => item.hex === color) ?? { x: 0.5, y: 0.5 }
    setPoint({
      x: clamp(origin.x + (delta[0] * step) / source.width),
      y: clamp(origin.y + (delta[1] * step) / source.height),
    })
  }

  return (
    <>
      <p id="sample-help" className="hint">
        {t('sampler.hint')}
      </p>
      <div className="photo-mat with-loupe">
        <button
          type="button"
          className="photo-stage"
          aria-label={t('sampler.sample')}
          aria-describedby="sample-help"
          style={{
            width: `min(100%, calc(var(--photo-space) * ${source.width / source.height}))`,
          }}
          onPointerDown={move}
          onPointerMove={move}
          onKeyDown={adjust}
        >
          <canvas ref={ref} />
          {point && (
            <span
              className="sample-target"
              style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }}
            />
          )}
        </button>
        {point && <SampleLoupe source={source} x={point.x} y={point.y} />}
      </div>
      {!!choices.length && (
        <fieldset aria-label={t('sampler.photo')} className="photo-colors">
          {choices.map((item) => (
            <button
              type="button"
              key={item.hex}
              style={{ backgroundColor: item.hex }}
              aria-pressed={item.hex === color}
              aria-label={`${labelFor(colorInfo(item.hex).name)} ${item.hex.toUpperCase()}`}
              title={labelFor(colorInfo(item.hex).name)}
              onClick={() => setPoint({ ...item })}
            />
          ))}
        </fieldset>
      )}
    </>
  )
}

export function ColorSampler({ file, main, compare, close, select }: Props) {
  const [error, setError] = useState('')
  const source = useRaster(file, setError)
  const [color, setColor] = useState('')
  return (
    <Dialog
      title={compare ? t('sampler.fabric') : t('sampler.title')}
      close={close}
      className="review-sheet"
    >
      {!source ? (
        <p className="preparing" role="status">
          {error || t('photo.preparing')}
          {error && (
            <button type="button" className="note-link" onClick={close}>
              {t('photo.another')}
            </button>
          )}
        </p>
      ) : (
        <div className="photo-review sampler">
          <PhotoEyedropper source={source} color={color} choose={setColor} startOnFirst />
          <div role="status" className="sample-result">
            {color ? (
              <>
                <span className="color-chip" style={{ backgroundColor: color }} />
                {labelFor(colorInfo(color).name)} · {color.toUpperCase()}
              </>
            ) : (
              t('sampler.choose')
            )}
          </div>
          <div className="form-end">
            {compare ? (
              <button type="button" className="button plain" onClick={close}>
                {t('common.back')}
              </button>
            ) : (
              <button
                type="button"
                className="button plain"
                disabled={!color || !main || !validColor(main)}
                onClick={() => select(color, true)}
              >
                {t('sampler.accent')}
              </button>
            )}
            <button
              type="button"
              className="button solid"
              disabled={!color}
              onClick={() => select(color, false)}
            >
              {compare ? t('sampler.compare') : t('sampler.main')}
            </button>
          </div>
        </div>
      )}
    </Dialog>
  )
}
