import { ArrowUpRight, ChevronDown, Eye, EyeOff } from 'lucide-react'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { canSuggest } from '../domain/advice'
import { colorInfo } from '../domain/color'
import { titleCase } from '../domain/labels'
import {
  closestFabric,
  contrastWithSkin,
  faceScore,
  frameNote,
  nearFace,
  referenceColors,
} from '../domain/personal'
import { planConflict } from '../domain/plan'
import type { ColorProfile, Piece, Wardrobe } from '../domain/types'
import { currentPieces } from '../domain/wardrobe'
import { Photo } from './Photo'

export interface Comparison {
  hide?: boolean
  left?: string
  right?: string
  side?: Side
}

interface Props {
  selection: Comparison
  change: (next: Comparison) => void
  preview: (piece: Piece) => void
  disabled: boolean
  wardrobe: Wardrobe
  profile: ColorProfile
  portrait?: HTMLCanvasElement
}
interface Fabric {
  hex: string
  piece?: Piece
}
function Miniature({ source }: { source: HTMLCanvasElement }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    canvas.width = source.width
    canvas.height = source.height
    canvas.getContext('2d')?.drawImage(source, 0, 0)
    return () => {
      canvas.width = canvas.height = 0
    }
  }, [source])
  return <canvas ref={ref} />
}

type Side = 'left' | 'right'
interface Option extends Fabric {
  piece: Piece
}
function Drape({
  fabric,
  portrait,
  profile,
  side,
  options,
  choose,
}: {
  fabric: Fabric
  portrait?: HTMLCanvasElement
  profile: ColorProfile
  side: Side
  options: Option[]
  choose: (id: string) => void
}) {
  const { hex, piece } = fabric
  const description = titleCase(colorInfo(hex).name)
  const name = piece?.name ?? description
  const contrast = titleCase(contrastWithSkin(hex, profile))
  const picker = options.some((o) => o.piece !== piece)
  return (
    <div className="drape">
      <div
        className="drape-photo"
        style={{ backgroundColor: hex }}
        role="img"
        aria-label={`${portrait ? 'Your photo' : 'Your skin swatch'} against ${description} ${hex}`}
      >
        {portrait ? (
          <Miniature source={portrait} />
        ) : (
          <i style={{ backgroundColor: profile.swatch }} />
        )}
      </div>
      {picker ? (
        <label className="picker-link drape-name">
          <span>{name}</span>
          <ChevronDown size={15} />
          <select
            aria-label={`Compare ${side} fabric`}
            value={piece?.id ?? ''}
            onChange={(e) => choose(e.currentTarget.value)}
          >
            <option value="">Suggested {side === 'left' ? 'piece' : 'shade'}</option>
            {options.map(({ piece }) => (
              <option key={piece.id} value={piece.id}>
                {piece.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <div className="drape-name">
          <span>{name}</span>
        </div>
      )}
      <div className="drape-label">{contrast} contrast</div>
      <div className="drape-shade">{piece ? description : 'Example'}</div>
    </div>
  )
}

// Only default suggestions need to be wearable with today's look. People
// can also explicitly compare a top with a dress without releasing a lock.
function pairOptions(wardrobe: Wardrobe, profile: ColorProfile) {
  const current = currentPieces(wardrobe)
  const options = wardrobe.closet
    .filter(nearFace)
    .map((piece) => ({ hex: piece.colors?.[0] ?? '', piece }))
  const eligible = options.filter(({ piece }) =>
    canSuggest(
      wardrobe,
      current.find((item) => item.category === piece.category),
      piece,
    ),
  )
  eligible.sort((a, b) => (faceScore(b.piece, profile) ?? 0) - (faceScore(a.piece, profile) ?? 0))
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
  disabled,
}: Props) {
  const { options, eligible, now, examples } = useMemo(
    () => pairOptions(wardrobe, profile),
    [wardrobe, profile],
  )
  const { hide, left = '', right = '', side } = selection
  const first: Fabric = options.find((o) => o.piece.id === left) ??
    now ??
    eligible[0] ?? { hex: examples[0] }
  const swatches = examples.filter((hex) => hex !== first.hex)
  const alternative = eligible.find((o) => o.hex !== first.hex)
  const example = { hex: swatches.at(-1) ?? examples[0] }
  const second: Fabric = swatches.includes(right)
    ? { hex: right }
    : (options.find((o) => o.piece.id === right && o.piece !== first.piece) ??
      alternative ??
      example)
  const feature =
    side === 'left' ? first.piece : side === 'right' ? second.piece : eligible[0]?.piece
  const exploring = side === 'right' && swatches.includes(right)
  const choice = exploring
    ? closestFabric(
        eligible.map((item) => item.piece),
        right,
      )
    : feature
  const conflict = planConflict(wardrobe, choice)
  const note = feature
    ? frameNote(feature, profile)
    : profile.effect === 'bold'
      ? 'Choose a clear step in lightness or a distinct hue for stronger contrast.'
      : profile.effect === 'soft'
        ? 'Look for colors close in lightness and intensity to your swatch.'
        : 'Choose a visible but gentle change of color or lightness.'
  function choose(side: Side, id: string) {
    change({ ...selection, [side]: id, side: id ? side : undefined })
  }
  return (
    <div className="fabric-comparison">
      <div className="between">
        <span className="eyebrow">Near your face</span>
        {portrait && (
          <button
            type="button"
            className="show-photo"
            onClick={() => change({ ...selection, hide: !hide })}
          >
            {hide ? <Eye size={16} /> : <EyeOff size={16} />}
            {hide ? 'Show photo' : 'Hide photo'}
          </button>
        )}
      </div>
      <div className="drape-pair" aria-live="polite">
        <Drape
          side="left"
          fabric={first}
          portrait={hide ? undefined : portrait}
          profile={profile}
          options={options.filter((o) => o.piece !== second.piece)}
          choose={(id) => choose('left', id)}
        />
        <Drape
          side="right"
          fabric={second}
          portrait={hide ? undefined : portrait}
          profile={profile}
          options={options.filter((o) => o.piece !== first.piece)}
          choose={(id) => choose('right', id)}
        />
      </div>
      <p className="frame-note">{note}</p>
      <div className="comparison-label">
        <span className="eyebrow">Try a shade</span>
        {(left || right) && (
          <button
            type="button"
            onClick={() => {
              change({ hide })
            }}
          >
            Reset comparison
          </button>
        )}
      </div>
      <div className="shade-tray">
        {examples.map((hex) => (
          <button
            key={hex}
            type="button"
            disabled={first.hex === hex}
            aria-label={`Compare ${colorInfo(hex).name} ${hex}`}
            aria-pressed={second.hex === hex}
            onClick={() => choose('right', right === hex ? '' : hex)}
            style={{ backgroundColor: hex }}
          />
        ))}
      </div>
      {conflict ? (
        <p className="hint" role="status">
          {conflict}
        </p>
      ) : choice ? (
        <button
          type="button"
          disabled={disabled}
          className="personal-plan"
          onClick={() => preview(choice)}
          aria-label={`Preview a look with ${choice.name}`}
        >
          <span className="plan-photo">
            <Photo piece={choice} />
          </span>
          <span>
            <span className="eyebrow">
              {exploring ? 'Similar in your closet' : 'From your closet'}
            </span>
            <strong>{choice.name}</strong>
            <span className="plan-link">
              Preview a look <ArrowUpRight size={15} />
            </span>
          </span>
        </button>
      ) : exploring && options.length ? (
        <p className="hint" role="status">
          No close match for this shade among the pieces available for your look.
        </p>
      ) : null}
    </div>
  )
}
