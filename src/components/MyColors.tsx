import { Check, ChevronRight, Trash2 } from 'lucide-react'
import { Fragment, useState } from 'react'
import { validColor } from '../domain/color'
import { titleCase } from '../domain/labels'
import { closestReference, skinGrid } from '../domain/skinSample'
import {
  type ColorProfile,
  effects,
  type Piece,
  type Wardrobe,
  warmthChoices,
} from '../domain/types'
import { PhotoPicker } from './Capture'
import { Dialog } from './Dialog'
import { type Comparison, FabricComparison } from './FabricComparison'
import { PlanLook } from './PlanLook'
import { SkinSampler } from './SkinSampler'

type Step = 'choose' | 'compare' | 'sample' | 'remove'
interface Props {
  wardrobe: Wardrobe
  wear: (look: Wardrobe) => Promise<void>
  save: (profile?: ColorProfile) => Promise<void>
  error: string
  close: () => void
}

export function MyColorsLink({ profile, open }: { profile?: ColorProfile; open: () => void }) {
  return (
    <button
      type="button"
      className="my-colors"
      onClick={open}
      title="Choose your skin swatch and clothing colors"
    >
      <i style={{ backgroundColor: profile?.swatch }} aria-hidden="true" />
      My colors
    </button>
  )
}

function SwatchChoice({ color, change }: { color: string; change: (color: string) => void }) {
  const valid = validColor(color)
  const nearest = closestReference(color)
  return (
    <>
      <div className="skin-grid">
        {skinGrid.map(({ title, colors }) => (
          <Fragment key={title}>
            <span>{title}</span>
            {colors.map((hex, i) => (
              <button
                type="button"
                key={hex}
                style={{ backgroundColor: hex }}
                aria-label={`${title} ${i + 1} of 6, ${hex}`}
                data-nearest={nearest?.hex === hex}
                aria-pressed={color.toLowerCase() === hex}
                onClick={() => change(hex)}
              >
                {color.toLowerCase() === hex && <Check size={18} />}
              </button>
            ))}
          </Fragment>
        ))}
      </div>
      <div className="skin-code">
        <span role="status">
          {nearest ? `Closest swatch · ${nearest.label}` : 'Fine-tune your swatch'}
        </span>
        <label className="custom-swatch" style={{ backgroundColor: valid ? color : undefined }}>
          <input
            type="color"
            aria-label="Choose a custom skin swatch"
            value={valid ? color : '#d8ab90'}
            onChange={(e) => change(e.currentTarget.value)}
          />
        </label>
        <input
          aria-label="Skin swatch hex"
          type="text"
          spellCheck={false}
          autoComplete="off"
          placeholder="#RRGGBB"
          aria-invalid={!!color && !valid}
          value={color}
          onChange={(e) => {
            const input = e.currentTarget.value.trim()
            change(/^[0-9A-F]{6}$/i.test(input) ? `#${input}` : input)
          }}
        />
      </div>
      {!!color && !valid && (
        <p className="problem" role="alert">
          Use # followed by six digits or letters A–F.
        </p>
      )}
    </>
  )
}

function Controls({
  profile,
  change,
}: {
  profile: ColorProfile
  change: (profile: ColorProfile) => void
}) {
  return (
    <div className="contrast-controls">
      <fieldset>
        <legend className="eyebrow">Contrast with my skin swatch</legend>
        <div>
          {effects.map((effect) => (
            <button
              key={effect}
              type="button"
              onClick={() => change({ ...profile, effect })}
              aria-pressed={profile.effect === effect}
            >
              {titleCase(effect)}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="eyebrow">Colors I like to wear</legend>
        <div>
          {warmthChoices.map((warmth) => (
            <button
              key={warmth}
              type="button"
              onClick={() => change({ ...profile, warmth })}
              aria-pressed={profile.warmth === warmth}
            >
              {warmth === 'any' ? 'Either' : titleCase(warmth)}
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  )
}
function sameProfile(a?: ColorProfile, b?: ColorProfile) {
  return a?.swatch === b?.swatch && a?.effect === b?.effect && a?.warmth === b?.warmth
}
export function MyColors({ wardrobe, save, wear, error, close }: Props) {
  const [original] = useState(wardrobe.profile)
  const [profile, setProfile] = useState<ColorProfile>(
    original ?? { swatch: '', effect: 'balanced', warmth: 'any' },
  )
  const [step, show] = useState<Step>(original ? 'compare' : 'choose')
  const [file, load] = useState<File>()
  const [portrait, preview] = useState<HTMLCanvasElement>()
  const [selection, change] = useState<Comparison>({})
  const [anchor, tryPiece] = useState<Piece>()
  const [busy, setBusy] = useState(false)
  const conflict = !busy && !sameProfile(original, wardrobe.profile)
  const unchanged = sameProfile(profile, original)
  const valid = validColor(profile.swatch)
  const nearest = closestReference(profile.swatch)
  const problem = conflict
    ? 'Your colors changed in another window. Close this panel and reopen My colors.'
    : error
  function compare(swatch: string, photo?: HTMLCanvasElement) {
    setProfile({ ...profile, swatch: swatch.toLowerCase() })
    load(undefined)
    change({})
    preview(photo)
    show('compare')
  }
  function choose() {
    preview(undefined)
    load(undefined)
    show('choose')
  }
  async function commit(value?: ColorProfile) {
    if (busy || conflict) return
    if (sameProfile(value, original)) return close()
    setBusy(true)
    try {
      await save(value)
    } finally {
      setBusy(false)
    }
  }
  if (anchor && !conflict)
    return (
      <PlanLook
        wardrobe={{ ...wardrobe, profile }}
        anchor={anchor}
        saveColors={!unchanged}
        error={problem}
        close={() => tryPiece(undefined)}
        wear={async (next) => {
          setBusy(true)
          try {
            await wear(next)
          } finally {
            setBusy(false)
          }
        }}
      />
    )
  if (step === 'remove')
    return (
      <Dialog title="Remove my colors?" className="confirm" close={() => show('compare')}>
        <div className="confirm-body">
          <p>
            This clears your skin swatch and color preferences on this device. Your clothes and
            saved looks stay in place.
          </p>
          {problem && (
            <p className="problem" role="alert">
              {problem}
            </p>
          )}
          <div className="form-end">
            <button className="button plain" type="button" onClick={() => show('compare')}>
              Keep
            </button>
            <button
              className="button solid"
              type="button"
              disabled={busy || conflict}
              onClick={() => void commit()}
            >
              Remove swatch
            </button>
          </div>
        </div>
      </Dialog>
    )
  return (
    <Dialog
      key={step}
      title="My colors"
      className="color-sheet"
      close={step === 'sample' ? choose : close}
    >
      {step === 'sample' && file ? (
        <SkinSampler file={file} cancel={choose} select={compare} />
      ) : step === 'choose' ? (
        <div className="tone-setup">
          <h3>
            Find your <em>skin tone.</em>
          </h3>
          <p>
            Choose a swatch or tap a photo taken in soft daylight. Compare tops, dresses and hats
            against your skin before you decide.
          </p>
          <PhotoPicker
            skin
            onFiles={(files) => {
              load(files[0])
              show('sample')
            }}
          />
          <div className="between tone-label">
            <span className="eyebrow">Choose a close match</span>
          </div>
          <SwatchChoice
            color={profile.swatch}
            change={(swatch) => setProfile({ ...profile, swatch })}
          />
          <p className="hint">
            Lighting can shift the color. Your photo stays on this device and ATELIER discards it
            when you leave My colors.
          </p>
          <button
            className="button solid wide"
            type="button"
            disabled={!valid}
            onClick={() => compare(profile.swatch)}
          >
            Compare colors
          </button>
        </div>
      ) : (
        <div className="color-results">
          <div className="reference-line">
            <i style={{ backgroundColor: profile.swatch }} />
            <span>
              Skin swatch <span>{profile.swatch.toUpperCase()}</span>
              {nearest && <small>Closest swatch · {nearest.label}</small>}
            </span>
            <button type="button" onClick={choose} aria-label="Edit skin swatch">
              Edit <ChevronRight size={15} />
            </button>
          </div>
          <Controls profile={profile} change={setProfile} />
          <FabricComparison
            wardrobe={wardrobe}
            profile={profile}
            portrait={portrait}
            selection={selection}
            change={change}
            preview={tryPiece}
            disabled={busy || conflict}
          />
          <p className="hint">
            Best Fit uses these preferences for tops, dresses and hats. Only your swatch and choices
            are saved in this browser.
          </p>
          {problem && (
            <p className="problem" role="alert">
              {problem}
            </p>
          )}
          {original && (
            <button
              type="button"
              className="button plain wide forget-colors"
              disabled={busy}
              onClick={() => show('remove')}
            >
              <Trash2 size={14} />
              Remove my colors
            </button>
          )}
          <div className="save-colors">
            <button
              className="button solid wide"
              type="button"
              disabled={busy || conflict}
              onClick={() => void commit(profile)}
            >
              {unchanged ? 'Done' : 'Use in Best Fit'}
            </button>
          </div>
        </div>
      )}
    </Dialog>
  )
}
