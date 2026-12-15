import { ArrowRight, ChevronLeft, ChevronRight, LockKeyhole, Pin } from 'lucide-react'
import { useMemo, useState } from 'react'
import { matchNotes } from '../domain/advice'
import { labels, numberTag, titleCase } from '../domain/labels'
import { match } from '../domain/matching'
import { explainPalette } from '../domain/palette'
import { frameNote, nearFace } from '../domain/personal'
import { coverage, planConflict, planOutfits } from '../domain/plan'
import { occasions, type Piece, type Preferences, seasons, type Wardrobe } from '../domain/types'
import { currentPieces } from '../domain/wardrobe'
import { Dialog } from './Dialog'
import { Dropdown } from './Dropdown'
import { OutfitPalette, PaletteControls } from './OutfitPalette'
import { Photo } from './Photo'

interface Props {
  wardrobe: Wardrobe
  anchor?: Piece
  saveColors?: boolean
  filters?: Pick<Preferences, 'season' | 'occasion'>
  close: () => void
  wear: (next: Wardrobe) => Promise<void>
  error: string
}

function WhyPlan({ look, pieces, focus }: { look: Wardrobe; pieces: Piece[]; focus?: Piece }) {
  const { preferences, profile } = look
  const { weather } = preferences
  const finding = explainPalette(pieces, preferences, undefined, focus)
  const face =
    focus && nearFace(focus)
      ? focus
      : (pieces.find((p) => p.category !== 'hat' && nearFace(p)) ?? pieces.find(nearFace))
  const opposite = pieces.filter(
    (p) => weather !== 'all' && weather !== 'mild' && p.weather !== 'mild' && p.weather !== weather,
  )
  return (
    <div className="why-plan">
      {finding ? (
        <>
          <h3>{finding.title}</h3>
          <p>{finding.detail}</p>
        </>
      ) : focus && !focus.colors?.length && pieces.length > 1 ? (
        <p>
          “{focus.name}” uses its {focus.tone} tone tag. Add a swatch to compare its exact color.
        </p>
      ) : pieces.length > 1 ? (
        <p>{matchNotes(pieces, preferences).color}</p>
      ) : (
        <p>Add another category to see how its colors work with this piece.</p>
      )}
      {face && profile && <p>{frameNote(face, profile)}</p>}
      {coverage(pieces, preferences).map(({ tag, matches, untagged, other }) => (
        <p className="plan-coverage" key={tag}>
          <strong>{titleCase(tag)}</strong> · {matches} of {pieces.length} tagged
          {untagged > 0 && ` · ${untagged} untagged`}
          {other > 0 && ` · ${other} tagged differently`}
        </p>
      ))}
      {opposite.map((p) => (
        <p className="plan-coverage" key={p.id}>
          “{p.name}” is tagged for {p.weather} weather. Check it for this {weather} day.
        </p>
      ))}
    </div>
  )
}

export function PlanLook({ wardrobe, anchor, filters, close, wear, error, saveColors }: Props) {
  const [prefs, setPrefs] = useState<Preferences>(() => ({ ...wardrobe.preferences, ...filters }))
  const [index, move] = useState(0)
  const [busy, setBusy] = useState(false)
  const looks = useMemo(() => planOutfits(wardrobe, prefs, anchor), [wardrobe, prefs, anchor])
  const current = index < looks.length ? index : 0
  const look = looks[current]
  const pieces = look ? currentPieces(look) : []
  const score = match(pieces, prefs, wardrobe.profile)
  const changed = pieces.find((p) => p.id !== looks[0].outfit[p.category])
  const previous =
    changed && wardrobe.closet.find((p) => p.id === looks[0].outfit[changed.category])
  const conflict = planConflict(wardrobe, anchor)
  const hasTags = wardrobe.closet.some((p) => p.seasons?.length || p.occasions?.length)
  function update(fields: Partial<Preferences>) {
    setPrefs({ ...prefs, ...fields })
    move(0)
  }
  async function apply() {
    if (!look || busy) return
    setBusy(true)
    try {
      await wear(look)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      title="Plan a look"
      close={() => {
        if (!busy) close()
      }}
      className="plan-sheet"
    >
      {conflict || !look || !pieces.length ? (
        <div className="confirm-body">
          <p role="alert">{conflict || 'Add a piece to plan a look.'}</p>
          <button type="button" className="button solid wide" onClick={close}>
            Got it
          </button>
        </div>
      ) : (
        <div className="plan-body">
          {anchor && (
            <p className="plan-anchor">
              <Pin size={15} />
              <span>
                Built around <strong>{anchor.name}</strong>
              </span>
            </p>
          )}
          {(hasTags || prefs.occasion || prefs.season) && (
            <div className="plan-tags">
              <Dropdown
                title="Occasion"
                name="occasion"
                value={prefs.occasion ?? 'any'}
                options={['any', ...occasions] as const}
                change={(occasion) =>
                  update({ occasion: occasion === 'any' ? undefined : occasion })
                }
              />
              <Dropdown
                title="Season"
                name="season"
                value={prefs.season ?? 'any'}
                options={['any', ...seasons] as const}
                change={(season) => update({ season: season === 'any' ? undefined : season })}
              />
            </div>
          )}
          {wardrobe.closet.some((p) => p.colors?.length) && (
            <PaletteControls
              palette={prefs.palette ?? 'quiet'}
              prefer={(palette) => update({ palette })}
            />
          )}
          <div className="plan-switch between">
            <div>
              <span className="eyebrow">
                {current === 0 ? 'Best fit' : `Option ${current + 1}`}
                {score && ` · ${score.total}% match`}
              </span>
              <p>
                {prefs.weather === 'all'
                  ? 'Any temperature'
                  : `${titleCase(prefs.weather)} weather`}{' '}
                · {prefs.style === 'all' ? 'All styles' : titleCase(prefs.style)}
              </p>
            </div>
            {looks.length > 1 && (
              <div className="plan-pages">
                <button
                  type="button"
                  aria-label="Previous outfit"
                  className="icon-button"
                  onClick={() => move((current + looks.length - 1) % looks.length)}
                >
                  <ChevronLeft size={17} />
                </button>
                <span aria-live="polite">
                  {numberTag(current + 1)} / {numberTag(looks.length)}
                </span>
                <button
                  type="button"
                  aria-label="Next outfit"
                  className="icon-button"
                  onClick={() => move((current + 1) % looks.length)}
                >
                  <ChevronRight size={17} />
                </button>
              </div>
            )}
          </div>
          <div aria-live="polite" aria-atomic="true">
            <div className="plan-pieces">
              {pieces.map((piece) => (
                <div key={piece.id}>
                  <div className="plan-photo">
                    <Photo piece={piece} alt={piece.name} />
                    {look.locks.includes(piece.category) && (
                      <span className="plan-lock">
                        <LockKeyhole size={13} />
                        <span className="sr-only">{labels[piece.category]} locked</span>
                      </span>
                    )}
                  </div>
                  <span>{piece.name}</span>
                </div>
              ))}
            </div>
            <OutfitPalette pieces={pieces} />
            {changed && previous && (
              <p className="plan-change">
                {previous.name}
                <span className="sr-only">replaced with</span>
                <ArrowRight size={13} /> <strong>{changed.name}</strong>
              </p>
            )}
            <WhyPlan look={look} pieces={pieces} focus={changed ?? anchor} />
            {saveColors && (
              <p className="hint save-colors-note">
                Using this look saves your skin swatch and preferences on this device. Your
                reference photo is discarded.
              </p>
            )}
          </div>
          {error && (
            <p role="alert" className="problem">
              {error}
            </p>
          )}
          <div className="form-end">
            <button className="button plain" type="button" disabled={busy} onClick={close}>
              Cancel
            </button>
            <button
              className="button solid"
              type="button"
              disabled={busy}
              onClick={() => void apply()}
            >
              {saveColors ? 'Save colors & use look' : 'Use this look'}
            </button>
          </div>
        </div>
      )}
    </Dialog>
  )
}
