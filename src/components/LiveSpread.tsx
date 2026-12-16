import { ArrowUpRight, Maximize2 } from 'lucide-react'
import { labelFor, term } from '../domain/labels'
import { canSave } from '../domain/outfit'
import { contrastWithSkin, nearFace } from '../domain/personal'
import type { Piece, Wardrobe } from '../domain/types'
import { currentPieces } from '../domain/wardrobe'
import { samples } from '../domain/wheel'
import { t } from '../i18n'
import { Photo } from './Photo'

interface Props {
  wardrobe: Wardrobe
  board: () => void
  explain: () => void
  view: (piece: Piece) => void
}

// Leave a long column for a dress or bottom. A cap goes above it and
// shoes below the top. A partial outfit uses the same space without gaps.
function columns(pieces: Piece[]) {
  if (pieces.length < 3) return pieces.map((piece) => [piece])
  const anchor = pieces.find((p) => p.category === 'dress' || p.category === 'bottom')
  if (!anchor || anchor.category === 'dress') {
    const left = anchor ?? pieces[1]
    return [[left], pieces.filter((p) => p !== left)]
  }
  const right = pieces.filter((p) => p === anchor || (pieces.length === 4 && p.category === 'hat'))
  return [pieces.filter((p) => !right.includes(p)), right]
}

export function LiveSpread({ wardrobe, board, explain, view }: Props) {
  const pieces = currentPieces(wardrobe)
  if (!pieces.length) return null
  const { profile } = wardrobe
  const palette = samples(pieces)
  const subject = pieces.find((p) => nearFace(p) && p.category !== 'hat') ?? pieces.find(nearFace)
  const main = subject?.colors?.[0]
  const note =
    profile && main
      ? t('palette.nearFace', { level: labelFor(contrastWithSkin(main, profile)) })
      : t('palette.title')
  const labels = palette.map(({ piece, shade, accent }) =>
    t('color.piece', {
      name: piece.name,
      color: accent ? t('color.detail', { color: term(shade.name) }) : term(shade.name),
    }),
  )
  const complete = canSave(pieces)
  return (
    <div className="live-spread">
      <button
        className="spread-preview"
        type="button"
        aria-label={complete ? t('board.open') : t('board.inspect', { name: pieces[0].name })}
        onClick={complete ? board : () => view(pieces[0])}
      >
        <span className="spread-still">
          {columns(pieces).map((column) => (
            <span className="spread-column" key={column.map((piece) => piece.category).join('-')}>
              {column.map((piece) => (
                <span className="spread-cell" key={piece.id} data-category={piece.category}>
                  <Photo piece={piece} alt={piece.name} />
                </span>
              ))}
            </span>
          ))}
        </span>
        <Maximize2 size={17} />
      </button>
      {!!palette.length && (
        <button
          className="spread-palette"
          type="button"
          data-fixed
          aria-label={[t('palette.title'), note !== t('palette.title') ? note : null, ...labels]
            .filter(Boolean)
            .join(t('list.period'))}
          onClick={pieces.length > 1 ? explain : () => view(pieces[0])}
        >
          <span className="spread-paints" aria-hidden="true">
            {palette.map(({ piece, shade, accent }, i) => (
              <i
                key={piece.id + accent}
                data-accent={accent}
                title={labels[i]}
                style={{ backgroundColor: shade.hex }}
              />
            ))}
          </span>
          <span>{note}</span>
          <ArrowUpRight size={15} />
        </button>
      )}
    </div>
  )
}
