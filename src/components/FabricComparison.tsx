import { ArrowUpRight, Check, ChevronDown, Eye, EyeOff } from 'lucide-react'
import { useMemo } from 'react'
import { canSuggest } from '../domain/advice'
import { colorInfo } from '../domain/color'
import { pairingRoles } from '../domain/fabricPairs'
import { labelFor, term } from '../domain/labels'
import {
  closestFabric,
  contrastExample,
  contrastWithSkin,
  faceScore,
  nearFace,
  referenceColors,
  targetContrast,
} from '../domain/personal'
import { planConflict } from '../domain/plan'
import type { ColorProfile, Piece, Wardrobe } from '../domain/types'
import { currentPieces } from '../domain/wardrobe'
import { t } from '../i18n'
import { DrapedSwatch } from './ColorDrapes'
import { FabricNotes } from './FabricNotes'
import { Photo } from './Photo'

export interface Comparison {
  hide?: boolean
  sample?: string
  left?: string
  right?: string
  side?: Side
}

interface Props {
  selection: Comparison
  change: (next: Comparison) => void
  preview: (piece: Piece) => void
  pair: () => void
  disabled: boolean
  wardrobe: Wardrobe
  profile: ColorProfile
  portrait?: HTMLCanvasElement
}
interface Fabric {
  hex: string
  id?: string
  accent?: boolean
  sampled?: boolean
  piece?: Piece
}
type Side = 'left' | 'right'
interface Option extends Fabric {
  id: string
  piece: Piece
}
function Drape({
  fabric,
  portrait,
  profile,
  side,
  options,
  choose,
  explain,
  active,
}: {
  active: boolean
  explain: () => void
  fabric: Fabric
  portrait?: HTMLCanvasElement
  profile: ColorProfile
  side: Side
  options: Option[]
  choose: (id: string) => void
}) {
  const { hex, piece } = fabric
  const description = labelFor(colorInfo(hex).name)
  const name = piece
    ? fabric.accent
      ? t('color.pieceAccent', { name: piece.name })
      : piece.name
    : fabric.sampled
      ? t('fabric.sample')
      : description
  const contrast = labelFor(contrastWithSkin(hex, profile))
  const picker = options.some((o) => o.id !== fabric.id)
  return (
    <div className="drape">
      <button
        type="button"
        className="select-drape"
        onClick={explain}
        aria-pressed={active}
        aria-label={t('fabric.explain', { name })}
        aria-description={t('fabric.description', {
          color: description,
          hex,
          contrast: contrast.toLowerCase(),
        })}
      >
        <DrapedSwatch hex={hex} swatch={profile.swatch} portrait={portrait} />
        {active && <Check className="drape-check" aria-hidden="true" size={22} strokeWidth={2.6} />}
      </button>
      {picker ? (
        <label className="picker-link drape-name">
          <span>{name}</span>
          <ChevronDown size={15} />
          <select
            aria-label={t(side === 'left' ? 'fabric.left' : 'fabric.right')}
            value={fabric.id ?? ''}
            onChange={(e) => choose(e.currentTarget.value)}
          >
            <option value="">
              {fabric.sampled
                ? t('fabric.sample')
                : t(side === 'left' ? 'fabric.suggestPiece' : 'fabric.suggestShade')}
            </option>
            {options.map(({ piece, id, accent, hex }) => (
              <option key={id} value={id}>
                {piece.name}
                {accent ? t('fabric.accent', { color: labelFor(colorInfo(hex).name) }) : ''}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <div className="drape-name">
          <span>{name}</span>
        </div>
      )}
      <div className="drape-label">{t('color.contrast', { level: contrast })}</div>
      <div className="drape-shade">
        {piece ? description : fabric.sampled ? hex.toUpperCase() : t('fabric.example')}
      </div>
    </div>
  )
}

// Only default suggestions need to be wearable with today's look. People
// can also explicitly compare a top with a dress without releasing a lock.
function pairOptions(wardrobe: Wardrobe, profile: ColorProfile) {
  const current = currentPieces(wardrobe)
  // Default rankings depend on the main fabric. An explicit accent can
  // be draped on either side, including beside its own main fabric.
  const options = wardrobe.closet.filter(nearFace).flatMap((piece) =>
    (piece.colors ?? []).map((hex, index) => ({
      id: index === 0 ? piece.id : `${piece.id}:accent`,
      accent: index !== 0,
      hex,
      piece,
    })),
  )
  const eligible = options.filter(
    ({ piece, accent }) =>
      !accent &&
      canSuggest(
        wardrobe,
        current.find((item) => item.category === piece.category),
        piece,
      ),
  )
  eligible.sort(
    (a, b) =>
      Number(a.piece.category === 'hat') - Number(b.piece.category === 'hat') ||
      (faceScore(b.piece, profile) ?? 0) - (faceScore(a.piece, profile) ?? 0),
  )
  const now =
    eligible.find((item) => item.piece.id === (wardrobe.outfit.dress ?? wardrobe.outfit.top)) ??
    eligible.find((item) => item.piece.id === wardrobe.outfit.hat)
  const examples = referenceColors(profile)
  return { options, eligible, now, examples }
}

export function FabricComparison({
  profile,
  portrait,
  wardrobe,
  selection,
  change,
  preview,
  pair,
  disabled,
}: Props) {
  const { options, eligible, now, examples } = useMemo(
    () => pairOptions(wardrobe, profile),
    [wardrobe, profile],
  )
  const { hide, left = '', right = '', side } = selection
  const first: Fabric = options.find((o) => o.id === left) ??
    now ??
    eligible[0] ?? { hex: examples.find((hex) => hex !== right) ?? examples[0] }
  const swatches = examples.filter((hex) => hex !== first.hex)
  const main = first.accent ? options.find((item) => item.id === first.piece?.id) : undefined
  const alternative = main ?? eligible.find((o) => o.hex !== first.hex)
  const example = { hex: swatches.at(-1) ?? examples[0] }
  const sampled = !!selection.sample && selection.sample === right
  const paint = sampled || examples.includes(right)
  const second: Fabric = paint
    ? { hex: right, sampled }
    : (options.find((o) => o.id === right && o.id !== first.id) ?? alternative ?? example)
  const active =
    (side === 'right' && right.startsWith('#') && !paint ? undefined : side) ??
    (second.piece && second.piece === eligible[0]?.piece ? 'right' : 'left')
  const subject = active === 'left' ? first : second
  const feature = subject.piece
  const exploring = active === 'right' && !feature && paint
  const choice = exploring
    ? closestFabric(
        eligible.map((item) => item.piece),
        right,
      )
    : feature
  const contrast = contrastWithSkin(subject.hex, profile)
  const fits = contrast === targetContrast(profile)
  const exampleHex = !fits && feature ? contrastExample(profile, swatches) : undefined
  const recommendation = subject.accent
    ? t('fabric.accentContrast', { level: term(contrast) })
    : exploring
      ? t('fabric.similar')
      : !fits
        ? t('color.contrast', { level: labelFor(contrast) })
        : side || left || right
          ? t('guide.closet')
          : t('fabric.target', { level: term(profile.effect) })
  const conflict = planConflict(wardrobe, choice)
  function choose(side: Side, id: string) {
    change({ ...selection, [side]: id, side: id ? side : undefined })
  }
  return (
    <div className="fabric-comparison">
      <div className="between">
        <span className="eyebrow">{t('fabric.compare')}</span>
        {portrait && (
          <button
            type="button"
            className="show-photo"
            onClick={() => change({ ...selection, hide: !hide })}
          >
            {hide ? <Eye size={16} /> : <EyeOff size={16} />}
            {hide ? t('fabric.show') : t('fabric.hide')}
          </button>
        )}
      </div>
      <div className="drape-pair" aria-live="polite">
        <Drape
          side="left"
          active={active === 'left'}
          explain={() => change({ ...selection, side: 'left' })}
          fabric={first}
          portrait={hide ? undefined : portrait}
          profile={profile}
          options={options.filter((o) => o.id !== second.id)}
          choose={(id) => choose('left', id)}
        />
        <Drape
          side="right"
          active={active === 'right'}
          explain={() => change({ ...selection, side: 'right' })}
          fabric={second}
          portrait={hide ? undefined : portrait}
          profile={profile}
          options={options.filter((o) => o.id !== first.id)}
          choose={(id) => choose('right', id)}
        />
      </div>
      {conflict ? (
        <p className="hint" role="status">
          {conflict}
        </p>
      ) : choice ? (
        <div className="personal-plan">
          <span className="plan-photo">
            <Photo piece={choice} />
          </span>
          <span>
            <span className="eyebrow">{recommendation}</span>
            <strong>{choice.name}</strong>
            <button
              type="button"
              disabled={disabled}
              className="plan-link"
              onClick={() => preview(choice)}
              aria-label={t('fabric.previewWith', { name: choice.name })}
              aria-description={recommendation}
            >
              {t('fabric.preview')} <ArrowUpRight size={15} />
            </button>
          </span>
        </div>
      ) : exploring && options.length ? (
        <p className="hint" role="status">
          {t('fabric.none')}
        </p>
      ) : null}
      {exploring && pairingRoles(wardrobe).length > 0 && (
        <button type="button" disabled={disabled} className="note-link try-pair" onClick={pair}>
          {t('fabric.pair')} <ArrowUpRight size={15} />
        </button>
      )}
      <FabricNotes
        profile={profile}
        hex={subject.hex}
        name={
          subject.accent && feature ? t('color.accentIn', { name: feature.name }) : feature?.name
        }
        main={subject.accent ? feature?.colors?.[0] : undefined}
      />
      {exampleHex && (
        <button
          type="button"
          className="note-link contrast-example"
          onClick={() => choose('right', exampleHex)}
        >
          <i className="example-dot" aria-hidden="true" style={{ backgroundColor: exampleHex }} />
          {t('fabric.tryExample', { level: term(profile.effect) })} <ArrowUpRight size={15} />
        </button>
      )}
      <div className="comparison-label">
        <span className="eyebrow">{t('fabric.tryShade')}</span>
        {(left || right || side) && (
          <button
            type="button"
            onClick={() => {
              change({ hide })
            }}
          >
            {t('fabric.reset')}
          </button>
        )}
      </div>
      <div className="shade-tray">
        {examples.map((hex) => (
          <button
            key={hex}
            type="button"
            disabled={first.hex === hex}
            aria-label={t('fabric.compareShade', { color: term(colorInfo(hex).name), hex })}
            aria-pressed={subject.hex === hex}
            onClick={() => choose('right', right === hex ? '' : hex)}
            style={{ backgroundColor: hex }}
          />
        ))}
      </div>
    </div>
  )
}
