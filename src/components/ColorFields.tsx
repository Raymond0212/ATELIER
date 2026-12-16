import { ArrowLeftRight, ChevronDown, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { colorInfo, validColor } from '../domain/color'
import { labelFor } from '../domain/labels'
import { t } from '../i18n'

interface Props {
  colors: string[]
  change: (colors: string[]) => void
  suggested: boolean
  showPalette?: boolean
  reset?: () => void
}

export function ColorField({
  color,
  title,
  change,
}: {
  color: string
  title: string
  change: (color: string) => void
}) {
  const valid = validColor(color)
  const label = valid ? labelFor(colorInfo(color).name) : t('color.choose')
  return (
    <div className="color-field">
      <span className="eyebrow">
        {valid ? `${title} · ${label}` : t('color.label', { role: title })}
      </span>
      <div className="color-values">
        <label className="color-well">
          <span className="color-chip" style={{ backgroundColor: valid ? color : undefined }}>
            {!valid && <Plus size={14} />}
          </span>

          <input
            type="color"
            aria-label={t('color.pick', { role: title.toLowerCase() })}
            value={valid ? color : '#627159'}
            onChange={(e) => change(e.target.value)}
          />
        </label>
        <input
          type="text"
          value={color}
          maxLength={7}
          aria-label={t('color.hex', { role: title })}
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

const presets = [
  '#1a1a1a',
  '#424247',
  '#939598',
  '#f7f7f5',
  '#f5ead4',
  '#d6bf9f',
  '#775240',
  '#702b3b',
  '#c43d34',
  '#e28035',
  '#e9bd3b',
  '#708047',
  '#327753',
  '#236e70',
  '#1b3350',
  '#3568b0',
  '#765590',
  '#de8aa1',
]

export function ColorFields({ colors, change, suggested, showPalette, reset }: Props) {
  const [main = '', accent] = colors
  const [target, setTarget] = useState<'main' | 'accent'>('main')
  const [open, setOpen] = useState(showPalette)
  const accentSelected = accent !== undefined && target === 'accent'
  function choose(hex: string) {
    if (accentSelected) change([main, hex])
    else change(accent !== undefined ? [hex, accent] : [hex])
  }
  return (
    <div className="color-fields full">
      <ColorField
        title={t('color.main')}
        color={main}
        change={(value) => change(accent !== undefined ? [value, accent] : value ? [value] : [])}
      />
      {accent !== undefined ? (
        <div className="accent-field">
          <ColorField
            title={t('color.accent')}
            color={accent}
            change={(value) => change([main, value])}
          />
          <button
            type="button"
            className="icon-button"
            aria-label={t('color.removeAccent')}
            onClick={() => {
              setTarget('main')
              change(main ? [main] : [])
            }}
          >
            <X size={16} />
          </button>
        </div>
      ) : (
        validColor(main) && (
          <button
            className="add-accent eyebrow"
            type="button"
            onClick={() => {
              setTarget('accent')
              setOpen(true)
              change([main, ''])
            }}
          >
            <Plus size={16} /> {t('color.addAccent')}
          </button>
        )
      )}
      <div className="color-presets full">
        <div className="between">
          <button
            type="button"
            className="preset-toggle"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {t('color.quick')} <ChevronDown size={14} />
          </button>
          {open && accent !== undefined && (
            <fieldset aria-label={t('color.target')}>
              <button
                type="button"
                aria-pressed={!accentSelected}
                onClick={() => setTarget('main')}
              >
                {t('color.main')}
              </button>
              <button
                type="button"
                aria-pressed={accentSelected}
                onClick={() => setTarget('accent')}
              >
                {t('color.accent')}
              </button>
            </fieldset>
          )}
        </div>
        {open && (
          <PresetGrid
            accentSelected={accentSelected}
            color={accentSelected ? accent : main}
            choose={choose}
          />
        )}
      </div>
      {(reset || suggested || accent || !colors.every(validColor)) && (
        <div className="color-help full">
          {!colors.every(validColor) ? (
            <p className="hint">{t('color.invalid')}</p>
          ) : (
            <>
              {suggested && <p className="hint">{t('color.suggested')}</p>}
              {reset && (
                <button className="link-reset" type="button" onClick={reset}>
                  {t('color.accept')}
                </button>
              )}
              {accent && (
                <button
                  className="swap-colors"
                  type="button"
                  onClick={() => change([accent, main])}
                >
                  <ArrowLeftRight size={15} /> {t('color.swap')}
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}

export function PresetGrid({
  accentSelected,
  color,
  choose,
}: {
  accentSelected: boolean
  color?: string
  choose: (hex: string) => void
}) {
  return (
    <fieldset
      className="preset-grid"
      aria-label={accentSelected ? t('color.accentPresets') : t('color.mainPresets')}
    >
      {presets.map((hex) => {
        const name = labelFor(colorInfo(hex).name)
        return (
          <button
            type="button"
            key={hex}
            aria-label={name}
            title={name}
            aria-pressed={color?.toLowerCase() === hex}
            onClick={() => choose(hex)}
          >
            <span className="color-chip" style={{ backgroundColor: hex }} />
          </button>
        )
      })}
    </fieldset>
  )
}
