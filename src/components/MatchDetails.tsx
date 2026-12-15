import { ArrowUpRight, CalendarDays } from 'lucide-react'
import { useState } from 'react'
import { matchNotes, suggestSwap, swapReason } from '../domain/advice'
import type { Lesson } from '../domain/harmony'
import { labels, titleCase } from '../domain/labels'
import { type Match, weights } from '../domain/matching'
import { sampleId } from '../domain/pairings'
import { explainPalette, type PaletteChoice } from '../domain/palette'
import { nearFace } from '../domain/personal'
import { planLabel } from '../domain/plan'
import type { Piece, Wardrobe } from '../domain/types'
import { currentPieces } from '../domain/wardrobe'
import { samples } from '../domain/wheel'
import { Dialog } from './Dialog'
import { PersonalFabric } from './FabricNotes'
import { MyColorsLink } from './MyColors'
import { ExplorePalette, PaletteControls } from './OutfitPalette'
import { Photo } from './Photo'
import { FindShade, PieceSwatches } from './PieceSwatches'

interface Props {
  personalize: () => void
  findShade: (hex: string) => void
  plan: () => void
  explore: (lesson?: Lesson, anchor?: string) => void
  score: Match
  wardrobe: Wardrobe
  swap: (piece: Piece) => void
  prefer: (palette: PaletteChoice) => void
  close: () => void
}

function Swap({ wardrobe, swap }: Pick<Props, 'wardrobe' | 'swap'>) {
  const suggestion = suggestSwap(wardrobe)
  if (!suggestion) {
    const { closet, outfit, locks } = wardrobe
    const alternatives = closet.filter(
      (piece) => outfit[piece.category] && piece.id !== outfit[piece.category],
    )
    return (
      <p className="hint">
        {!alternatives.length
          ? 'Add another piece in one of these categories to compare a swap.'
          : alternatives.every((p) => locks.includes(p.category))
            ? 'Unlock a piece to compare it with another in your closet.'
            : 'No single swap improves this match with your current preferences and locks.'}
      </p>
    )
  }
  const { piece, total } = suggestion
  return (
    <>
      <button className="suggestion" type="button" onClick={() => swap(piece)}>
        <span className="suggestion-photo">
          <Photo piece={piece} />
        </span>
        <span>
          <span className="eyebrow">
            Swap {labels[piece.category]} · {total}% match
          </span>
          <span className="suggestion-title">{piece.name}</span>
          <PieceSwatches colors={piece.colors} />
        </span>
        <ArrowUpRight size={18} />
      </button>
      <p className="swap-why">{swapReason(wardrobe, piece)}</p>
    </>
  )
}

export function MatchDetails({
  score,
  wardrobe,
  swap,
  close,
  prefer,
  explore,
  personalize,
  findShade,
  plan,
}: Props) {
  const pieces = currentPieces(wardrobe)
  const { preferences } = wardrobe
  const worn = pieces.find((p) => p.category !== 'hat' && nearFace(p)) ?? pieces.find(nearFace)
  const info = matchNotes(pieces, preferences)
  const colors = samples(pieces)
  const [focus, choose] = useState<string>()
  const selected = colors.find((color) => sampleId(color) === focus)
  const face = selected && nearFace(selected.piece) ? selected.piece : worn
  const accent = face === selected?.piece && selected?.accent
  const faceHex = accent ? selected?.shade.hex : face?.colors?.[0]
  const finding = explainPalette(
    pieces,
    preferences,
    undefined,
    selected ? { id: selected.piece.id, accent: selected.accent } : undefined,
  )
  const palette = preferences.palette ?? 'quiet'
  return (
    <Dialog
      title={`${score.total}% match`}
      close={close}
      action={<MyColorsLink profile={wardrobe.profile} open={personalize} />}
    >
      <div className="breakdown">
        {finding && <PaletteControls palette={palette} prefer={prefer} />}
        {!!colors.length && <ExplorePalette entries={colors} selected={selected} choose={choose} />}
        <div aria-live="polite">
          <h3>{finding?.title ?? score.reason}</h3>
          {finding && <p className="style-note">{finding.detail}</p>}
          <Swap wardrobe={wardrobe} swap={swap} />
          <div className="shade-actions">
            {finding && (
              <button
                className="note-link"
                type="button"
                onClick={() =>
                  explore(
                    finding.kind === 'mixed' ? 'contrast' : finding.kind,
                    sampleId(selected ?? finding.first),
                  )
                }
              >
                Explore in The Edit <ArrowUpRight size={16} />
              </button>
            )}
            {selected && <FindShade sample={selected} closet={wardrobe.closet} find={findShade} />}
          </div>
        </div>
        {face && faceHex && (
          <PersonalFabric
            profile={wardrobe.profile}
            hex={faceHex}
            name={accent ? `The accent in ${face.name}` : face.name}
            open={personalize}
          />
        )}
        <button className="wide button outline plan-action" type="button" onClick={plan}>
          <CalendarDays size={16} /> {planLabel(preferences) || 'Plan a look'}
        </button>
        <details className="why-score" open={!finding}>
          <summary>How this match is scored</summary>
          <p className="hint">
            A styling guide based on the pieces and preferences you chose. Each pair contributes
            equally.{' '}
            {wardrobe.profile && face
              ? 'Your color score also considers the contrast you chose for tops, dresses and hats.'
              : ''}
          </p>
          {(['style', 'color', 'weather'] as const).map((key) => (
            <div key={key} className="factor">
              <div className="between">
                <span className="eyebrow">
                  {titleCase(key)} · {weights[key]}% weight
                </span>
                <strong>{score[key]}%</strong>
              </div>
              <div className="meter">
                <span style={{ width: `${score[key]}%` }} />
              </div>
              <p>
                {key === 'color' && finding
                  ? `${palette === 'quiet' ? 'Similar hues and gentle changes in lightness' : 'Light–dark differences and complementary hues'} score higher. A garment’s main color carries more weight than its accent.${pieces.some((p) => !p.colors) ? ' Pieces without swatches use tone tags.' : ''}`
                  : info[key]}
              </p>
            </div>
          ))}
        </details>
      </div>
    </Dialog>
  )
}
