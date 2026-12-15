import { ArrowLeftRight, Plus, X } from 'lucide-react'
import { colorInfo, validColor } from '../domain/color'
import { titleCase } from '../domain/labels'

interface Props {
  colors: string[]
  change: (colors: string[]) => void
  suggested: boolean
  reset?: () => void
}

function ColorField({
  color,
  title,
  change,
}: {
  color: string
  title: string
  change: (color: string) => void
}) {
  const valid = validColor(color)
  const label = valid ? titleCase(colorInfo(color).name) : 'Choose'
  return (
    <div className="color-field">
      <span className="eyebrow">
        {title}
        {valid ? ` · ${label}` : ' color'}
      </span>
      <div className="color-values">
        <label className="color-well">
          <span className="color-chip" style={{ backgroundColor: valid ? color : undefined }}>
            {!valid && <Plus size={14} />}
          </span>

          <input
            type="color"
            aria-label={`Choose ${title.toLowerCase()} color`}
            value={valid ? color : '#627159'}
            onChange={(e) => change(e.target.value)}
          />
        </label>
        <input
          type="text"
          value={color}
          maxLength={7}
          aria-label={`${title} color hex`}
          aria-invalid={color.length > 0 && !valid}
          autoComplete="off"
          spellCheck={false}
          placeholder="#RRGGBB"
          onChange={(e) => {
            const input = e.target.value.trim()
            change(/^[0-9a-f]{6}$/i.test(input) ? `#${input}` : input)
          }}
        />
      </div>
    </div>
  )
}

export function ColorFields({ colors, change, suggested, reset }: Props) {
  const [main = '', accent] = colors
  return (
    <div className="color-fields full">
      <ColorField
        title="Main"
        color={main}
        change={(value) => change(accent !== undefined ? [value, accent] : value ? [value] : [])}
      />
      {accent !== undefined ? (
        <div className="accent-field">
          <ColorField title="Accent" color={accent} change={(value) => change([main, value])} />
          <button
            type="button"
            className="icon-button"
            aria-label="Remove accent"
            onClick={() => change(main ? [main] : [])}
          >
            <X size={16} />
          </button>
        </div>
      ) : (
        validColor(main) && (
          <button className="add-accent eyebrow" type="button" onClick={() => change([main, ''])}>
            <Plus size={16} /> Add accent
          </button>
        )
      )}
      {(reset || suggested || accent || !colors.every(validColor)) && (
        <div className="color-help full">
          {!colors.every(validColor) ? (
            <p className="hint">Pick a swatch or enter six hex digits.</p>
          ) : (
            <>
              {suggested && (
                <p className="hint">Suggested from the photo. Tap a swatch to adjust it.</p>
              )}
              {reset && (
                <button className="link-reset" type="button" onClick={reset}>
                  Use suggested colors
                </button>
              )}
              {accent && (
                <button
                  className="swap-colors"
                  type="button"
                  onClick={() => change([accent, main])}
                >
                  <ArrowLeftRight size={15} /> Swap colors
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
