import { ArrowUpRight, ChevronDown } from 'lucide-react'
import { validColor } from '../domain/color'
import { drapes, fabricStory } from '../domain/draping'
import { titleCase } from '../domain/labels'
import { contrastWithSkin, targetContrast } from '../domain/personal'
import type { ColorProfile } from '../domain/types'

type Story = ReturnType<typeof fabricStory>

function valueAdvice({ contrast, direction }: Story, profile: ColorProfile) {
  const target = targetContrast(profile)
  if (target === contrast)
    return `The ${contrast} contrast fits your preference. Repeat this depth in a hat or collar to keep the effect.`
  if (contrast === 'bold' || target === 'soft')
    return 'For a softer edge, try fabric closer to your skin in lightness and hue.'
  if (direction === 'similar') return 'For a stronger frame, try a lighter or darker collar.'
  return `For more contrast, try a ${direction} shade or a hue farther away on the wheel.`
}
function intensityAdvice({ intensity }: Story) {
  if (intensity === 'muted')
    return 'This muted color takes a supporting role. Add a clearer accent to draw the eye.'
  if (intensity === 'clear')
    return 'The clear color draws attention. Repeat it in a small detail or keep the other fabrics muted.'
  return 'The fabric has moderate intensity. A softer shade recedes, while a more vivid one stands out.'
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
  const wording = direction === 'similar' ? 'close in lightness to' : `${direction} than`
  const paints = drapes(profile)
  return (
    <div className="fabric-notes">
      <div className="frame-note" aria-live="polite" aria-atomic="true">
        <strong>
          {relation} · {titleCase(contrast)} contrast
        </strong>
        <p>
          {name || titleCase(story.name)} is {wording} your skin swatch. {reason}
        </p>
        {main && (
          <p>
            The main fabric gives {contrastWithSkin(main, profile)} contrast. Best Fit uses that
            color. The accent matters most on a collar or trim.
          </p>
        )}
      </div>
      <details className="fabric-theory">
        <summary>
          How skin and fabric work together <ChevronDown size={15} />
        </summary>
        <div className="study-rule">
          <Fabrics a={paints.warm} b={paints.cool} />
          <div>
            <strong>Hue · warm or cool</strong>
            <p>
              Try a shade near your swatch on the wheel for harmony, or one across from it for
              contrast. A photo can shift with the light. Choose the effect you like in daylight.
            </p>
          </div>
        </div>
        <div className="study-rule">
          <Fabrics a={paints.soft} b={paints.bold} />
          <div>
            <strong>Value · light or dark</strong>
            <p>{valueAdvice(story, profile)}</p>
          </div>
        </div>
        <div className="study-rule">
          <Fabrics a={paints.muted} b={paints.clear} />
          <div>
            <strong>Intensity · muted or clear</strong>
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
        <span className="eyebrow">Near your face</span>
        {profile && <Fabrics a={profile.swatch} b={hex} />}
      </div>
      {profile && <FabricNotes profile={profile} hex={hex} name={name} />}
      <button className="note-link" type="button" onClick={open}>
        {profile ? 'Compare closet fabrics' : 'Compare with your skin tone'}{' '}
        <ArrowUpRight size={15} />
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
    <fieldset className="skin-preview full" aria-label="Against my skin">
      {colors.map((hex, i) => {
        if (!validColor(hex)) return null
        const story = fabricStory(hex, profile)
        const label = accent || i === 1 ? 'Accent' : 'Main'
        return (
          <details key={label}>
            <summary>
              <span className="skin-window" style={{ backgroundColor: hex }} aria-hidden="true">
                <i className="skin-dot" style={{ backgroundColor: profile.swatch }} />
              </span>
              <span>
                <span className="eyebrow">
                  {label} · {titleCase(story.name)}
                </span>
                <span>{titleCase(story.contrast)} contrast against my skin</span>
              </span>
              <ChevronDown className="skin-toggle" size={16} />
            </summary>
            <p>
              {story.reason}{' '}
              {label === 'Main'
                ? valueAdvice(story, profile)
                : 'Notice this color in a neckline or collar. Best Fit uses the main fabric.'}
            </p>
          </details>
        )
      })}
    </fieldset>
  )
}
