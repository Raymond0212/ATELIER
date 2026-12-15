import { Download } from 'lucide-react'
import { useMemo, useState } from 'react'
import { cardFabrics } from '../domain/colorCard'
import { fabricStory } from '../domain/draping'
import { titleCase } from '../domain/labels'
import { referenceColors } from '../domain/personal'
import type { ColorProfile, Wardrobe } from '../domain/types'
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
    const depth = direction === 'similar' ? 'Similar depth' : titleCase(direction)
    const feel = [temperature, intensity === 'moderate' ? undefined : intensity]
      .filter(Boolean)
      .join(' & ')
    return { hex, name, contrast, description: feel ? titleCase(feel) : depth }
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
      notify('Color card ready. Check your downloads.')
    } catch {
      notify('Could not prepare the image. Try again or use the swatches here.')
    } finally {
      working(false)
    }
  }
  return (
    <Dialog title="My color card" close={close} className="color-sheet">
      <div className="color-card">
        {pieces.length > 0 && (
          <fieldset className="card-mode" aria-label="Palette source">
            {['My closet', 'Examples'].map((title, i) => (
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
        <p>
          {own
            ? 'Main colors from pieces you can wear near your face, in order of preference.'
            : 'Six example colors based on your skin swatch and preferences.'}{' '}
          Tap a shade to compare.
        </p>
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
                  <strong>{titleCase(name)}</strong>
                  <code>{hex.toUpperCase()}</code>
                </span>
                <span className="card-caption">{description}</span>
                <span className="card-contrast">{titleCase(contrast)} contrast</span>
                {piece && <span className="card-piece">{piece.name}</span>}
              </button>
            )
          })}
        </div>
        <p className="hint">
          The PNG includes fabric colors, hex codes and contrast. Your photo, skin swatch and
          garment names stay private.
        </p>
        <div className="card-footer">
          {status && <p role="status">{status}</p>}
          <div className="form-end">
            <button type="button" className="button plain" onClick={close}>
              Back
            </button>
            <button
              type="button"
              className="button solid"
              disabled={busy}
              onClick={() => void download()}
            >
              <Download size={16} /> Download color card
            </button>
          </div>
        </div>
      </div>
    </Dialog>
  )
}
