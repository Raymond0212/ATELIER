import { ArrowRight, Check, ChevronRight, Pipette, SwatchBook, Trash2 } from 'lucide-react'
import { Fragment, useState } from 'react'
import { validColor } from '../domain/color'
import { skinLabel } from '../domain/draping'
import { labelFor } from '../domain/labels'
import { nearFace } from '../domain/personal'
import { closestReference, skinGrid } from '../domain/skinSample'
import {
  type ColorProfile,
  effects,
  type Piece,
  type Wardrobe,
  warmthChoices,
} from '../domain/types'
import { t } from '../i18n'
import { PhotoPicker } from './Capture'
import { ColorCard } from './ColorCard'
import { ColorDrapes, DrapeLink } from './ColorDrapes'
import { Dialog } from './Dialog'
import { Emphasis } from './Emphasis'
import { FabricCheck } from './FabricCheck'
import { type Comparison, FabricComparison } from './FabricComparison'
import { FabricPairs } from './FabricPairs'
import { PlanLook } from './PlanLook'
import { SkinSampler } from './SkinSampler'

type Step = 'choose' | 'compare' | 'sample' | 'remove' | 'drapes' | 'fabric' | 'card' | 'pair'
interface Props {
  focus?: string
  wardrobe: Wardrobe
  wear: (look: Wardrobe) => Promise<void>
  save: (profile?: ColorProfile, browse?: boolean) => Promise<void>
  error: string
  close: () => void
}

export function MyColorsLink({
  profile,
  open,
  label = t('colors.title'),
}: {
  profile?: ColorProfile
  open: () => void
  label?: string
}) {
  return (
    <button type="button" className="my-colors" onClick={open} title={t('colors.choose')}>
      <i style={{ backgroundColor: profile?.swatch }} aria-hidden="true" />
      {label}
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
            <span>{t(`tint.${title}`)}</span>
            {colors.map((hex, i) => (
              <button
                type="button"
                key={hex}
                style={{ backgroundColor: hex }}
                aria-label={t('skin.swatch', { tint: t(`tint.${title}`), index: i + 1, hex })}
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
          {nearest ? t('skin.closest', { label: nearest.label }) : t('skin.fineTune')}
        </span>
        <label className="custom-swatch" style={{ backgroundColor: valid ? color : undefined }}>
          <input
            type="color"
            aria-label={t('skin.custom')}
            value={valid ? color : '#d8ab90'}
            onChange={(e) => change(e.currentTarget.value)}
          />
        </label>
        <input
          aria-label={t('skin.hex')}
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
          {t('skin.invalid')}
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
        <legend className="eyebrow">{t('colors.contrast')}</legend>
        <div>
          {effects.map((effect) => (
            <button
              key={effect}
              type="button"
              onClick={() => change({ ...profile, effect })}
              aria-pressed={profile.effect === effect}
            >
              {labelFor(effect)}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="eyebrow">{t('colors.warmth')}</legend>
        <div>
          {warmthChoices.map((warmth) => (
            <button
              key={warmth}
              type="button"
              onClick={() => change({ ...profile, warmth })}
              aria-pressed={profile.warmth === warmth}
            >
              {warmth === 'any' ? t('colors.either') : labelFor(warmth)}
            </button>
          ))}
        </div>
      </fieldset>
      {profile.intensity && (
        <fieldset>
          <legend className="eyebrow">{t('colors.intensity')}</legend>
          <div>
            {([undefined, 'muted', 'clear'] as const).map((intensity) => (
              <button
                type="button"
                key={intensity ?? 'either'}
                aria-pressed={profile.intensity === intensity}
                onClick={() => change({ ...profile, intensity })}
              >
                {intensity ? labelFor(intensity) : t('common.any')}
              </button>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  )
}
function sameProfile(a?: ColorProfile, b?: ColorProfile) {
  return (
    a?.swatch === b?.swatch &&
    a?.effect === b?.effect &&
    a?.warmth === b?.warmth &&
    a?.intensity === b?.intensity
  )
}
export function MyColors({ focus, wardrobe, save, wear, error, close }: Props) {
  const [original] = useState(wardrobe.profile)
  const [profile, setProfile] = useState<ColorProfile>(
    original ?? { swatch: '', effect: 'balanced', warmth: 'any' },
  )
  const [step, show] = useState<Step>(original ? 'compare' : 'choose')
  const [file, load] = useState<File>()
  const [portrait, preview] = useState<HTMLCanvasElement>()
  const initialChoice: Comparison = focus ? { left: focus.replace(/:main$/, ''), side: 'left' } : {}
  const [selection, change] = useState<Comparison>(initialChoice)
  const [anchor, tryPiece] = useState<Piece>()
  const [busy, setBusy] = useState(false)
  const conflict = !busy && !sameProfile(original, wardrobe.profile)
  const unchanged = sameProfile(profile, original)
  const valid = validColor(profile.swatch)
  const problem = conflict ? t('colors.changed') : error
  function compare(swatch: string, photo?: HTMLCanvasElement) {
    setProfile({ ...profile, swatch: swatch.toLowerCase() })
    load(undefined)
    change(initialChoice)
    preview(photo)
    show('compare')
  }
  function choose() {
    preview(undefined)
    load(undefined)
    show('choose')
  }
  async function commit(value?: ColorProfile, browse = false) {
    if (busy || conflict) return
    if (sameProfile(value, original)) return browse ? save(original, true) : close()
    setBusy(true)
    try {
      await save(value, browse)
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
  if (step === 'pair' && selection.right && validColor(selection.right))
    return (
      <FabricPairs
        wardrobe={wardrobe}
        profile={profile}
        hex={selection.right}
        sampled={selection.sample === selection.right}
        portrait={selection.hide ? undefined : portrait}
        close={() => show('compare')}
      />
    )
  if (step === 'card')
    return (
      <ColorCard
        wardrobe={wardrobe}
        profile={profile}
        close={() => show('compare')}
        choose={(hex, id) => {
          change(
            id
              ? { hide: selection.hide, left: id, side: 'left' }
              : { hide: selection.hide, right: hex, side: 'right' },
          )
          show('compare')
        }}
      />
    )
  if (step === 'fabric')
    return (
      <FabricCheck
        profile={profile}
        sample={selection.sample}
        close={() => show('compare')}
        compare={(hex) => {
          change({ ...selection, sample: hex, right: hex, side: 'right' })
          show('compare')
        }}
      />
    )
  if (step === 'drapes')
    return (
      <ColorDrapes
        profile={profile}
        portrait={selection.hide ? undefined : portrait}
        close={() => show('compare')}
        apply={(draft) => {
          setProfile(draft)
          change({ hide: selection.hide })
          show('compare')
        }}
      />
    )
  if (step === 'remove')
    return (
      <Dialog title={t('colors.removeTitle')} className="confirm" close={() => show('compare')}>
        <div className="confirm-body">
          <p>{t('colors.removeHint')}</p>
          {problem && (
            <p className="problem" role="alert">
              {problem}
            </p>
          )}
          <div className="form-end">
            <button className="button plain" type="button" onClick={() => show('compare')}>
              {t('common.keep')}
            </button>
            <button
              className="button solid"
              type="button"
              disabled={busy || conflict}
              onClick={() => void commit()}
            >
              {t('colors.removeSwatch')}
            </button>
          </div>
        </div>
      </Dialog>
    )
  return (
    <Dialog
      key={step}
      title={t('colors.title')}
      className="color-sheet"
      action={
        step === 'compare' && (
          <button type="button" className="queue-trigger" onClick={() => show('card')}>
            <SwatchBook size={16} /> {t('colors.card')}
          </button>
        )
      }
      close={step === 'sample' ? choose : close}
    >
      {step === 'sample' && file ? (
        <SkinSampler file={file} cancel={choose} select={compare} />
      ) : step === 'choose' ? (
        <div className="tone-setup">
          <h3>
            <Emphasis text={t('skin.find')} />
          </h3>
          <p>{t('skin.sampleHint')}</p>
          <PhotoPicker
            purpose="skin"
            onFiles={(files) => {
              load(files[0])
              show('sample')
            }}
          />
          <div className="between tone-label">
            <span className="eyebrow">{t('skin.or')}</span>
            <span className="depth-scale">
              {t('depth.light')} <ArrowRight size={14} aria-hidden="true" /> {t('depth.deep')}
            </span>
          </div>
          <SwatchChoice
            color={profile.swatch}
            change={(swatch) => setProfile({ ...profile, swatch })}
          />
          <p className="hint">{t('skin.hint')}</p>
          <button
            className="button solid wide"
            type="button"
            disabled={!valid}
            onClick={() => compare(profile.swatch)}
          >
            {t('colors.compare')}
          </button>
        </div>
      ) : (
        <div className="color-results">
          <div className="reference-line">
            <i style={{ backgroundColor: profile.swatch }} />
            <span>
              <strong>{skinLabel(profile.swatch)}</strong>
              <small>{t('skin.current', { hex: profile.swatch.toUpperCase() })}</small>
            </span>
            <button type="button" onClick={choose} aria-label={t('skin.edit')}>
              {t('common.edit')} <ChevronRight size={15} />
            </button>
          </div>
          <div className="color-tools">
            <DrapeLink profile={profile} open={() => show('drapes')} />
            <button type="button" className="fabric-check-link" onClick={() => show('fabric')}>
              <Pipette size={18} />
              <span>
                {t('fabric.check')}
                <small>{t('skin.input')}</small>
              </span>
            </button>
          </div>
          <FabricComparison
            wardrobe={wardrobe}
            profile={profile}
            portrait={portrait}
            selection={selection}
            change={change}
            pair={() => show('pair')}
            preview={tryPiece}
            disabled={busy || conflict}
          />
          {wardrobe.closet.some(nearFace) && (
            <button
              type="button"
              className="button outline wide browse-palette"
              disabled={busy || conflict}
              onClick={() => void commit(profile, true)}
            >
              {unchanged ? t('colors.browse') : t('colors.saveBrowse')} <ChevronRight size={14} />
            </button>
          )}
          <Controls profile={profile} change={setProfile} />
          <p className="hint">{t('colors.info')}</p>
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
              {t('colors.remove')}
            </button>
          )}
          <div className="save-colors">
            <button
              className="button solid wide"
              type="button"
              disabled={busy || conflict}
              onClick={() => void commit(profile)}
            >
              {unchanged ? t('common.done') : t('colors.use')}
            </button>
          </div>
        </div>
      )}
    </Dialog>
  )
}
