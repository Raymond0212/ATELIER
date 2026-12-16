import { Check } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { drapes } from '../domain/draping'
import { labelFor, numberTag } from '../domain/labels'
import type { ColorProfile } from '../domain/types'
import { t } from '../i18n'
import { Dialog } from './Dialog'

function Miniature({ source }: { source: HTMLCanvasElement }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    canvas.width = source.width
    canvas.height = source.height
    canvas.getContext('2d')?.drawImage(source, 0, 0)
    return () => {
      canvas.width = canvas.height = 0
    }
  }, [source])
  return <canvas ref={ref} />
}

interface Sample {
  hex: string
  swatch: string
  portrait?: HTMLCanvasElement
}

export function DrapedSwatch({ hex, swatch, portrait }: Sample) {
  return (
    <span className="drape-photo" aria-hidden="true" style={{ backgroundColor: hex }}>
      {portrait ? <Miniature source={portrait} /> : <i style={{ backgroundColor: swatch }} />}
    </span>
  )
}

export function DrapeLink({ profile, open }: { profile: ColorProfile; open: () => void }) {
  const { warm, cool } = drapes(profile)
  return (
    <button type="button" className="drape-link" onClick={open}>
      <span aria-hidden="true" className="drape-paints">
        <i style={{ backgroundColor: warm }} />
        <i style={{ backgroundColor: profile.swatch }} />
        <i style={{ backgroundColor: cool }} />
      </span>
      <span>
        {t('drapes.try')}
        <small>{t('drapes.discover')}</small>
      </span>
    </button>
  )
}

const comparisons = [
  {
    aspect: 'drapes.warmth',
    title: 'drapes.warmOrCool',
    tip: 'drapes.warmHint',
    samples: ['warm', 'cool'],
  },
  {
    aspect: 'drapes.value',
    title: 'drapes.contrast',
    tip: 'drapes.valueHint',
    samples: ['soft', 'balanced', 'bold'],
  },
  {
    aspect: 'drapes.intensity',
    title: 'drapes.mutedOrClear',
    tip: 'drapes.intensityHint',
    samples: ['muted', 'clear'],
  },
] as const

interface TestProps {
  profile: ColorProfile
  portrait?: HTMLCanvasElement
  close: () => void
  apply: (profile: ColorProfile) => void
}

export function ColorDrapes({ profile, portrait, close, apply }: TestProps) {
  const [draft, set] = useState(profile)
  const [step, show] = useState(0)
  const { aspect, title, tip, samples } = comparisons[step]
  const paints = drapes(draft)
  const selected = step === 0 ? draft.warmth : step === 1 ? draft.effect : draft.intensity
  function choose(value: keyof typeof paints) {
    if (value === 'warm' || value === 'cool') set({ ...draft, warmth: value })
    else if (value === 'muted' || value === 'clear') set({ ...draft, intensity: value })
    else set({ ...draft, effect: value })
  }
  const last = step === comparisons.length - 1
  return (
    <Dialog title={t('drapes.title')} className="drape-test" close={close} key={step}>
      <div className="drape-study">
        <div className="between eyebrow">
          <span>{t(aspect)}</span>
          <span>{numberTag(step + 1)} / 03</span>
        </div>
        <h3>{t(title)}</h3>
        <p>{t(tip)}</p>
        <fieldset>
          <legend>{t('drapes.choose')}</legend>
          <div className="drape-options">
            {samples.map((key) => (
              <button
                type="button"
                key={key}
                onClick={() => choose(key)}
                aria-label={labelFor(key)}
                aria-pressed={selected === key}
              >
                <DrapedSwatch hex={paints[key]} swatch={draft.swatch} portrait={portrait} />
                <span>
                  {labelFor(key)} {selected === key && <Check size={14} />}
                </span>
              </button>
            ))}
          </div>
          {step !== 1 && (
            <button
              type="button"
              aria-pressed={step === 0 ? draft.warmth === 'any' : !draft.intensity}
              className="drape-either"
              onClick={() =>
                set(step === 0 ? { ...draft, warmth: 'any' } : { ...draft, intensity: undefined })
              }
            >
              {t('drapes.either')}
              {(step === 0 ? draft.warmth === 'any' : !draft.intensity) && <Check size={15} />}
            </button>
          )}
        </fieldset>
        <div className="form-end">
          <button
            type="button"
            className="button plain"
            onClick={() => (step ? show(step - 1) : close)}
          >
            {step ? t('common.back') : t('common.cancel')}
          </button>
          <button
            type="button"
            className="button solid"
            onClick={() => (last ? apply(draft) : show(step + 1))}
          >
            {last ? t('drapes.review') : t('common.next')}
          </button>
        </div>
      </div>
    </Dialog>
  )
}
