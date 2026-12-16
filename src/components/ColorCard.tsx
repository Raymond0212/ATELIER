import { Download } from 'lucide-react'
import { useMemo, useState } from 'react'
import { cardFabrics } from '../domain/colorCard'
import { fabricStory } from '../domain/draping'
import { capitalize, labelFor, term } from '../domain/labels'
import { referenceColors } from '../domain/personal'
import type { ColorProfile, Wardrobe } from '../domain/types'
import { t } from '../i18n'
import { downloadColorCard } from '../photo/colorCard'
import { Dialog } from './Dialog'

interface Props {
  profile: ColorProfile
  wardrobe: Wardrobe
  close: () => void
  choose: (hex: string, id?: string) => void
}

export function ColorCard({ profile, wardrobe, close, choose }: Props) {
  const pieces = useMemo(() => cardFabrics(wardrobe, profile), [wardrobe, profile])
  const [showOwn, display] = useState(true)
  const [busy, working] = useState(false)
  const [status, notify] = useState('')
  const own = showOwn && pieces.length > 0
  const colors = own
    ? pieces.flatMap((piece) => piece.colors?.slice(0, 1) ?? [])
    : referenceColors(profile)
  const items = colors.map((hex) => {
    const { name, contrast, temperature, direction, intensity } = fabricStory(hex, profile)
    const depth = direction === 'similar' ? t('card.similar') : labelFor(direction)
    const strength = intensity === 'moderate' ? undefined : term(intensity)
    const feel =
      temperature && strength
        ? t('color.feel', { temperature: term(temperature), intensity: strength })
        : temperature
          ? term(temperature)
          : strength
    return { hex, name, contrast, description: feel ? capitalize(feel) : depth }
  })
  async function download() {
    if (busy) return
    working(true)
    notify('')
    try {
      await downloadColorCard(
        items.map(({ hex, contrast, description }) => ({ hex, contrast, description })),
        own,
      )
      notify(t('card.downloaded'))
    } catch {
      notify(t('card.failed'))
    } finally {
      working(false)
    }
  }
  return (
    <Dialog title={t('card.title')} close={close} className="color-sheet">
      <div className="color-card">
        {pieces.length > 0 && (
          <fieldset className="card-mode" aria-label={t('card.source')}>
            {[t('card.closet'), t('card.examples')].map((title, i) => (
              <button
                type="button"
                key={title}
                aria-pressed={i === 0 ? own : !own}
                onClick={() => {
                  display(i === 0)
                  notify('')
                }}
              >
                {title}
              </button>
            ))}
          </fieldset>
        )}
        <p>{own ? t('card.own') : t('card.ideas')}</p>
        <div className="card-fabrics">
          {items.map(({ hex, name, contrast, description }, i) => {
            const piece = own ? pieces[i] : undefined
            return (
              <button
                type="button"
                key={hex}
                className="card-shade"
                onClick={() => choose(hex, piece?.id)}
              >
                <span style={{ backgroundColor: hex }} />
                <span className="between">
                  <strong>{labelFor(name)}</strong>
                  <code>{hex.toUpperCase()}</code>
                </span>
                <span className="card-caption">{description}</span>
                <span className="card-contrast">
                  {t('color.contrast', { level: labelFor(contrast) })}
                </span>
                {piece && <span className="card-piece">{piece.name}</span>}
              </button>
            )
          })}
        </div>
        <p className="hint">{t('card.privacy')}</p>
        <div className="card-footer">
          {status && <p role="status">{status}</p>}
          <div className="form-end">
            <button type="button" className="button plain" onClick={close}>
              {t('common.back')}
            </button>
            <button
              type="button"
              className="button solid"
              disabled={busy}
              onClick={() => void download()}
            >
              <Download size={16} /> {t('card.download')}
            </button>
          </div>
        </div>
      </div>
    </Dialog>
  )
}
