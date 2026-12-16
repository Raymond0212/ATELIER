import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { fabricStory } from '../domain/draping'
import { fabricPairs, pairingRoles, type SampleSlot } from '../domain/fabricPairs'
import { categoryLabel, labelFor, numberTag, term } from '../domain/labels'
import type { PaletteChoice } from '../domain/palette'
import { targetContrast } from '../domain/personal'
import type { ColorProfile, Wardrobe } from '../domain/types'
import { t } from '../i18n'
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
    <Dialog title={t('pairing.title')} close={close} className="color-sheet">
      <div className="pair-fabric">
        {current ? (
          <>
            <div className="between partner-label">
              <span className="eyebrow">{sampled ? t('fabric.sample') : t('pairing.example')}</span>
              <span className="partner-hex">
                {labelFor(story.name)} · {hex.toUpperCase()}
              </span>
            </div>
            <div className="drape-pair">
              <div>
                <DrapedSwatch hex={hex} swatch={profile.swatch} portrait={portrait} />
                <label className="picker-link drape-name">
                  <span>{t('pairing.as', { category: term(role) })}</span>
                  {roles.length > 1 && <ChevronDown size={15} />}
                  <select
                    aria-label={t('pairing.useAs')}
                    value={role}
                    disabled={roles.length === 1}
                    onChange={(e) => {
                      wear(e.currentTarget.value as SampleSlot)
                      choose('')
                    }}
                  >
                    {roles.map((slot) => (
                      <option key={slot} value={slot}>
                        {categoryLabel(slot)}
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
                    aria-label={t('pairing.with')}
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
              {t('pairing.contrast', {
                level: labelFor(story.contrast),
                preference:
                  target === story.contrast
                    ? t('pairing.matches')
                    : t('pairing.chosen', { level: term(target) }),
              })}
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
                {wardrobe.locks.includes(current.piece.category)
                  ? t('pairing.locked')
                  : t('pairing.closet')}{' '}
                · {categoryLabel(current.piece.category)}
              </span>
              {matches.length > 1 && (
                <div className="plan-pages">
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={t('pairing.previous')}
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
                    aria-label={t('guide.nextPair')}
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
            <p className="hint">{t('pairing.hint')}</p>
          </>
        ) : (
          <p role="status">{t('pairing.unavailable')}</p>
        )}
        <div className="save-colors">
          <button type="button" className="button outline wide" onClick={close}>
            {t('common.back')}
          </button>
        </div>
      </div>
    </Dialog>
  )
}
