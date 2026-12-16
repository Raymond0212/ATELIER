import { ArrowUpRight, ChevronDown } from 'lucide-react'
import { validColor } from '../domain/color'
import { drapes, fabricStory } from '../domain/draping'
import { labelFor, term } from '../domain/labels'
import { contrastWithSkin, targetContrast } from '../domain/personal'
import type { ColorProfile } from '../domain/types'
import { t } from '../i18n'

type Story = ReturnType<typeof fabricStory>

function valueAdvice({ contrast, direction }: Story, profile: ColorProfile) {
  const target = targetContrast(profile)
  if (target === contrast) return t('fabric.match', { level: term(contrast) })
  if (contrast === 'bold' || target === 'soft') return t('fabric.soften')
  if (direction === 'similar') return t('fabric.sharpen')
  return t('fabric.moreContrast', { direction: term(direction) })
}
function intensityAdvice({ intensity }: Story) {
  if (intensity === 'muted') return t('fabric.muted')
  if (intensity === 'clear') return t('fabric.clear')
  return t('fabric.moderate')
}

function Fabrics({ a, b }: { a: string; b: string }) {
  return (
    <span className="study-pair" aria-hidden="true">
      <i style={{ backgroundColor: a }} />
      <i style={{ backgroundColor: b }} />
    </span>
  )
}

export function FabricNotes({
  profile,
  hex,
  name,
  main,
}: {
  main?: string
  profile: ColorProfile
  hex: string
  name?: string
}) {
  const story = fabricStory(hex, profile)
  const { direction, relation, reason, contrast } = story
  const wording =
    direction === 'similar'
      ? t('depth.similar')
      : t('depth.relative', { direction: term(direction) })
  const paints = drapes(profile)
  return (
    <div className="fabric-notes">
      <div className="frame-note" aria-live="polite" aria-atomic="true">
        <strong>{t('fabric.relation', { relation, level: labelFor(contrast) })}</strong>
        <p>
          {t('fabric.reading', { name: name || labelFor(story.name), comparison: wording, reason })}
        </p>
        {main && (
          <p>{t('fabric.mainContrast', { level: term(contrastWithSkin(main, profile)) })}</p>
        )}
      </div>
      <details className="fabric-theory">
        <summary>
          {t('fabric.learn')} <ChevronDown size={15} />
        </summary>
        <div className="study-rule">
          <Fabrics a={paints.warm} b={paints.cool} />
          <div>
            <strong>{t('fabric.hue')}</strong>
            <p>{t('fabric.hueHint')}</p>
          </div>
        </div>
        <div className="study-rule">
          <Fabrics a={paints.soft} b={paints.bold} />
          <div>
            <strong>{t('fabric.value')}</strong>
            <p>{valueAdvice(story, profile)}</p>
          </div>
        </div>
        <div className="study-rule">
          <Fabrics a={paints.muted} b={paints.clear} />
          <div>
            <strong>{t('fabric.intensity')}</strong>
            <p>{intensityAdvice(story)}</p>
          </div>
        </div>
      </details>
    </div>
  )
}

interface PersonalFabricProps {
  profile?: ColorProfile
  name: string
  hex: string
  open: () => void
}
export function PersonalFabric({ profile, name, hex, open }: PersonalFabricProps) {
  return (
    <div className="skin-explainer">
      <div className="between">
        <span className="eyebrow">{t('fabric.nearFace')}</span>
        {profile && <Fabrics a={profile.swatch} b={hex} />}
      </div>
      {profile && <FabricNotes profile={profile} hex={hex} name={name} />}
      <button className="note-link" type="button" onClick={open}>
        {profile ? t('fabric.compareCloset') : t('fabric.compareSkin')} <ArrowUpRight size={15} />
      </button>
    </div>
  )
}

// A compact reading beside the controls, independent of the saved profile.
// Assigning a swatch never adjusts fabric pixels to suit the wearer.
export function SkinPreview({
  profile,
  colors,
  accent = false,
}: {
  profile?: ColorProfile
  colors: string[]
  accent?: boolean
}) {
  if (!profile || !colors.some(validColor)) return null
  return (
    <fieldset className="skin-preview full" aria-label={t('fabric.against')}>
      {colors.map((hex, i) => {
        if (!validColor(hex)) return null
        const story = fabricStory(hex, profile)
        const label = accent || i === 1 ? t('color.accent') : t('color.main')
        return (
          <details key={label}>
            <summary>
              <span className="skin-window" style={{ backgroundColor: hex }} aria-hidden="true">
                <i className="skin-dot" style={{ backgroundColor: profile.swatch }} />
              </span>
              <span>
                <span className="eyebrow">
                  {label} · {labelFor(story.name)}
                </span>
                <span>{t('fabric.againstLevel', { level: labelFor(story.contrast) })}</span>
              </span>
              <ChevronDown className="skin-toggle" size={16} />
            </summary>
            <p>
              {story.reason} {!accent && i !== 1 ? valueAdvice(story, profile) : t('fabric.trim')}
            </p>
          </details>
        )
      })}
    </fieldset>
  )
}
