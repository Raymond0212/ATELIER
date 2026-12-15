import { Check } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { drapes } from '../domain/draping'
import { numberTag, titleCase } from '../domain/labels'
import type { ColorProfile } from '../domain/types'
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
        Try fabric drapes<small>Find your palette</small>
      </span>
    </button>
  )
}

const comparisons = [
  {
    aspect: 'Temperature',
    title: 'Warm or cool?',
    tip: 'Compare the same depth of color. A warm shade can echo peach or gold. A cool shade can bring out that warmth by contrast.',
    samples: ['warm', 'cool'],
  },
  {
    aspect: 'Value',
    title: 'How much contrast?',
    tip: 'Watch the edge between skin and fabric. A close shade blends in. A bigger step in lightness frames your face.',
    samples: ['soft', 'balanced', 'bold'],
  },
  {
    aspect: 'Intensity',
    title: 'Muted or clear?',
    tip: 'These fabrics have the same hue and lightness. Muted colors recede. A clearer color puts the emphasis on the fabric.',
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
    <Dialog title="Fabric drapes" className="drape-test" close={close} key={step}>
      <div className="drape-study">
        <div className="between eyebrow">
          <span>{aspect}</span>
          <span>{numberTag(step + 1)} / 03</span>
        </div>
        <h3>{title}</h3>
        <p>{tip}</p>
        <fieldset>
          <legend>Pick the effect you like near your face</legend>
          <div className="drape-options">
            {samples.map((key) => (
              <button
                type="button"
                key={key}
                onClick={() => choose(key)}
                aria-label={titleCase(key)}
                aria-pressed={selected === key}
              >
                <DrapedSwatch hex={paints[key]} swatch={draft.swatch} portrait={portrait} />
                <span>
                  {titleCase(key)} {selected === key && <Check size={14} />}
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
              No preference{' '}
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
            {step ? 'Back' : 'Cancel'}
          </button>
          <button
            type="button"
            className="button solid"
            onClick={() => (last ? apply(draft) : show(step + 1))}
          >
            {last ? 'Review colors' : 'Next'}
          </button>
        </div>
      </div>
    </Dialog>
  )
}
