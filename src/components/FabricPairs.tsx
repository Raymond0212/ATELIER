import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { fabricStory } from '../domain/draping'
import { fabricPairs, pairingRoles, type SampleSlot } from '../domain/fabricPairs'
import { labels, numberTag, titleCase } from '../domain/labels'
import type { PaletteChoice } from '../domain/palette'
import { targetContrast } from '../domain/personal'
import type { ColorProfile, Wardrobe } from '../domain/types'
import { DrapedSwatch } from './ColorDrapes'
import { Dialog } from './Dialog'
import { PaletteControls } from './OutfitPalette'
import { Photo } from './Photo'
import { PieceSwatches } from './PieceSwatches'

interface Props {
  hex: string
  sampled: boolean
  wardrobe: Wardrobe
  profile: ColorProfile
  portrait?: HTMLCanvasElement
  close: () => void
}

export function FabricPairs({ hex, sampled, wardrobe, profile, portrait, close }: Props) {
  const roles = useMemo(() => pairingRoles(wardrobe), [wardrobe])
  const [as, wear] = useState<SampleSlot>(wardrobe.outfit.dress ? 'dress' : 'top')
  const role = roles.includes(as) ? as : roles[0]
  const [palette, prefer] = useState<PaletteChoice>(wardrobe.preferences.palette ?? 'quiet')
  const [choice, choose] = useState('')
  const matches = useMemo(
    () => (role ? fabricPairs(wardrobe, hex, role, palette) : []),
    [wardrobe, hex, role, palette],
  )
  const index = Math.max(
    0,
    matches.findIndex((match) => match.piece.id === choice),
  )
  const current = matches[index]
  const story = fabricStory(hex, profile)
  const target = targetContrast(profile)
  function move(direction: number) {
    choose(matches[(index + direction + matches.length) % matches.length].piece.id)
  }
  return (
    <Dialog title="Pair a shade" close={close} className="color-sheet">
      <div className="pair-fabric">
        {current ? (
          <>
            <div className="between partner-label">
              <span className="eyebrow">{sampled ? 'Fabric sample' : 'Example shade'}</span>
              <span className="partner-hex">
                {titleCase(story.name)} · {hex.toUpperCase()}
              </span>
            </div>
            <div className="drape-pair">
              <div>
                <DrapedSwatch hex={hex} swatch={profile.swatch} portrait={portrait} />
                <label className="picker-link drape-name">
                  <span>As a {role}</span>
                  {roles.length > 1 && <ChevronDown size={15} />}
                  <select
                    aria-label="Wear the shade as"
                    value={role}
                    disabled={roles.length === 1}
                    onChange={(e) => {
                      wear(e.currentTarget.value as SampleSlot)
                      choose('')
                    }}
                  >
                    {roles.map((slot) => (
                      <option key={slot} value={slot}>
                        {labels[slot]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div>
                <div className="partner-photo">
                  <Photo piece={current.piece} alt={current.piece.name} />
                </div>
                <label className="picker-link drape-name">
                  <span>{current.piece.name}</span>
                  {matches.length > 1 && <ChevronDown size={15} />}
                  <select
                    aria-label="Pair with"
                    value={current.piece.id}
                    disabled={matches.length === 1}
                    onChange={(e) => choose(e.currentTarget.value)}
                  >
                    {matches.map(({ piece }) => (
                      <option key={piece.id} value={piece.id}>
                        {piece.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
            <p className="sample-effect">
              {titleCase(story.contrast)} contrast against your skin swatch.{' '}
              {target === story.contrast
                ? 'This matches the contrast you chose.'
                : `You chose ${target} contrast.`}
            </p>
            <PaletteControls
              palette={palette}
              prefer={(next) => {
                prefer(next)
                choose('')
              }}
            />
            <div className="between partner-nav">
              <span className="eyebrow">
                {wardrobe.locks.includes(current.piece.category) ? 'Locked' : 'From my closet'} ·{' '}
                {labels[current.piece.category]}
              </span>
              {matches.length > 1 && (
                <div className="plan-pages">
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Previous pairing"
                    onClick={() => move(-1)}
                  >
                    <ChevronLeft size={17} />
                  </button>
                  <span aria-live="polite">
                    {numberTag(index + 1)} / {numberTag(matches.length)}
                  </span>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Next pairing"
                    onClick={() => move(1)}
                  >
                    <ChevronRight size={17} />
                  </button>
                </div>
              )}
            </div>
            <div className="fabric-idea" aria-live="polite" aria-atomic="true">
              <div className="between">
                <h3>{current.title}</h3>
                <span className="partner-chips">
                  <span
                    className="partner-hex-chip"
                    aria-hidden="true"
                    style={{ backgroundColor: hex }}
                  />
                  <PieceSwatches colors={current.piece.colors} />
                </span>
              </div>
              <p>{current.detail}</p>
            </div>
            <p className="hint">
              This compares colors only. Trying a shade here leaves your closet and outfit
              unchanged.
            </p>
          </>
        ) : (
          <p role="status">
            No pieces are available for this pairing with your current locks and weather.
          </p>
        )}
        <div className="save-colors">
          <button type="button" className="button outline wide" onClick={close}>
            Back
          </button>
        </div>
      </div>
    </Dialog>
  )
}
