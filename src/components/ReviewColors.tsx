import { ArrowLeftRight, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { colorInfo, validColor } from '../domain/color'
import { titleCase } from '../domain/labels'
import type { ColorProfile } from '../domain/types'
import { ColorField, PresetGrid } from './ColorFields'
import { PhotoEyedropper } from './ColorSampler'
import { Dialog } from './Dialog'
import { SkinPreview } from './FabricNotes'

interface Props {
  profile?: ColorProfile
  preview: HTMLCanvasElement
  colors: string[]
  suggestions: string[]
  close: () => void
  apply: (colors?: string[]) => void
}

// Edit the displayed pixels directly. No second decode, second compression
// or writes until the user chooses a destination for the piece.
export function ReviewColors({ profile, preview, colors, suggestions, close, apply }: Props) {
  const [draft, setDraft] = useState(colors)
  const [target, focus] = useState(0)
  const [manual, mode] = useState(false)
  const [empty, warn] = useState(false)
  const [version, clearPoint] = useState(0)
  const valid = draft.every(validColor)
  const active = draft[target] ?? ''
  const switchTo = (index: number) => {
    focus(index)
    warn(false)
    clearPoint((v) => v + 1)
  }
  const choose = (color: string) => {
    const next = [...draft]
    next[target] = color
    setDraft(next)
  }

  function confirm() {
    if (!valid) return
    const chosen = [...new Set(draft.map((value) => value.toLowerCase()))]
    apply(chosen.join() === suggestions.join() ? undefined : chosen)
  }

  return (
    <Dialog
      title="Photo colors"
      className="review-sheet"
      close={close}
      action={
        <button
          type="button"
          className="queue-trigger"
          aria-label="Reset colors"
          onClick={() => {
            setDraft(suggestions)
            switchTo(0)
          }}
        >
          Reset
        </button>
      }
    >
      <div className="photo-review sampler review-colors">
        <div className="shade-targets">
          {['Main', 'Accent'].map((title, i) => {
            const color = draft[i]
            const present = !!color && validColor(color)
            const name = present ? titleCase(colorInfo(color).name) : 'None'
            const value = present ? color.toUpperCase() : i === 1 ? 'Optional' : 'Pick color'
            return (
              <button
                type="button"
                key={title}
                aria-pressed={target === i}
                onClick={() => switchTo(i)}
              >
                <span
                  className="color-chip"
                  style={{ backgroundColor: present ? color : undefined }}
                >
                  {!present && <Plus size={15} />}
                </span>
                <span>
                  <span className="eyebrow">
                    <span className="sr-only">Choose </span>
                    {title}
                  </span>
                  <span>{name}</span>
                  <span className="shade-hex">{value}</span>
                </span>
              </button>
            )
          })}
          {!!draft[1] && (
            <button
              type="button"
              className="icon-button"
              aria-label="Swap colors"
              disabled={!valid}
              onClick={() => {
                setDraft([draft[1], draft[0]])
                switchTo(target)
              }}
            >
              <ArrowLeftRight size={17} />
            </button>
          )}
          {draft.length === 2 && (
            <button
              type="button"
              className="icon-button"
              aria-label="Remove accent"
              onClick={() => {
                setDraft([draft[0]])
                switchTo(0)
              }}
            >
              <X size={17} />
            </button>
          )}
        </div>
        <div className="review-comparison">
          <button
            type="button"
            className="eyebrow"
            aria-pressed={!manual}
            onClick={() => {
              mode(false)
              warn(false)
            }}
          >
            From photo
          </button>
          <button
            type="button"
            className="eyebrow"
            aria-pressed={manual}
            onClick={() => {
              mode(true)
              warn(false)
            }}
          >
            Choose manually
          </button>
        </div>
        {manual ? (
          <div className="color-presets">
            <PresetGrid accentSelected={target === 1} color={active} choose={choose} />
            <ColorField title={target === 1 ? 'Accent' : 'Main'} color={active} change={choose} />
          </div>
        ) : (
          <PhotoEyedropper
            key={version}
            source={preview}
            color={active}
            choose={(value) => {
              warn(!value)
              if (value) choose(value)
            }}
          />
        )}
        <span className={valid && !empty ? 'sr-only' : 'hint'} role="status">
          {empty
            ? 'Tap a spot on the fabric.'
            : !valid
              ? 'Choose a color or enter six hex digits.'
              : active
                ? `${target === 1 ? 'Accent' : 'Main'} ${titleCase(colorInfo(active).name)} ${active}`
                : 'Choose an accent.'}
        </span>
        <SkinPreview profile={profile} colors={[active]} accent={target === 1} />
        <div className="form-end">
          <button type="button" className="button plain" onClick={close}>
            Cancel
          </button>
          <button type="button" className="button solid" disabled={!valid} onClick={confirm}>
            Use colors
          </button>
        </div>
      </div>
    </Dialog>
  )
}
