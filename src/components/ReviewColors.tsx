import { ArrowLeftRight, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { colorInfo, validColor } from '../domain/color'
import { labelFor } from '../domain/labels'
import type { ColorProfile } from '../domain/types'
import { t } from '../i18n'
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
      title={t('photo.colors')}
      className="review-sheet"
      close={close}
      action={
        <button
          type="button"
          className="queue-trigger"
          aria-label={t('review.reset')}
          onClick={() => {
            setDraft(suggestions)
            switchTo(0)
          }}
        >
          {t('common.reset')}
        </button>
      }
    >
      <div className="photo-review sampler review-colors">
        <div className="shade-targets">
          {[t('color.main'), t('color.accent')].map((title, i) => {
            const color = draft[i]
            const present = !!color && validColor(color)
            const name = present ? labelFor(colorInfo(color).name) : t('review.none')
            const value = present
              ? color.toUpperCase()
              : i === 1
                ? t('review.optional')
                : t('review.pick')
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
                    <span className="sr-only">{t('color.choose')} </span>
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
              aria-label={t('color.swap')}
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
              aria-label={t('color.removeAccent')}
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
            {t('review.fromPhoto')}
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
            {t('review.manual')}
          </button>
        </div>
        {manual ? (
          <div className="color-presets">
            <PresetGrid accentSelected={target === 1} color={active} choose={choose} />
            <ColorField
              title={target === 1 ? t('color.accent') : t('color.main')}
              color={active}
              change={choose}
            />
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
            ? t('review.tap')
            : !valid
              ? t('review.hex')
              : active
                ? `${target === 1 ? t('color.accent') : t('color.main')} ${labelFor(colorInfo(active).name)} ${active}`
                : t('review.accent')}
        </span>
        <SkinPreview profile={profile} colors={[active]} accent={target === 1} />
        <div className="form-end">
          <button type="button" className="button plain" onClick={close}>
            {t('common.cancel')}
          </button>
          <button type="button" className="button solid" disabled={!valid} onClick={confirm}>
            {t('review.use')}
          </button>
        </div>
      </div>
    </Dialog>
  )
}
