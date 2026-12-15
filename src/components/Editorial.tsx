import { ArrowLeft, ArrowRight, ArrowUpRight, ChevronDown } from 'lucide-react'
import { type ReactNode, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { guides } from '../domain/guides'
import { describe as describeFinding, findingSamples } from '../domain/harmony'
import { numberTag, titleCase } from '../domain/labels'
import { guidePairings, type Pairing, sampleId, styleColors } from '../domain/pairings'
import type { Piece, Wardrobe } from '../domain/types'
import { currentPieces } from '../domain/wardrobe'
import type { Sample } from '../domain/wheel'
import { Dialog } from './Dialog'
import { GuideDiagram } from './GuideDiagram'
import { LiveSpread } from './LiveSpread'
import { MyColorsLink } from './MyColors'
import { Photo } from './Photo'
import { useSwipe } from './useSwipe'

interface GuideProps {
  index: number
  setIndex: (index: number) => void
}
interface Props extends GuideProps {
  wardrobe: Wardrobe
}
function Guide({
  index,
  setIndex,
  photo,
  children,
  compact = false,
}: GuideProps & { photo?: ReactNode; children: ReactNode; compact?: boolean }) {
  const guide = guides[index]
  const step = (direction: 1 | -1) => setIndex((index + direction + guides.length) % guides.length)
  const swipe = useSwipe(step)
  return (
    <section className="editorial" aria-label="Color notes" {...swipe}>
      {photo}
      <div className="guide-body">
        <div className="between">
          <span className="eyebrow">
            Color notes &nbsp; {numberTag(index + 1)} / {numberTag(guides.length)}
          </span>
          <div className="cover-controls" data-fixed>
            <button type="button" aria-label="Previous guide" onClick={() => step(-1)}>
              <ArrowLeft size={18} />
            </button>
            <button type="button" aria-label="Next guide" onClick={() => step(1)}>
              <ArrowRight size={18} />
            </button>
          </div>
        </div>
        <div className="guide-heading" data-fixed>
          <h2 aria-live="polite">{guide.title}</h2>
          {!compact && (
            <>
              <ChevronDown size={20} />
              <select
                aria-label="Styling guide"
                value={guide.kind}
                onChange={(event) => setIndex(event.currentTarget.selectedIndex)}
              >
                {guides.map((item) => (
                  <option value={item.kind} key={item.kind}>
                    {item.title}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
        {children}
      </div>
    </section>
  )
}
const wide = window.matchMedia('(min-width: 900px) and (min-height: 551px)')
function subscribeToWidth(refresh: () => void) {
  wide.addEventListener('change', refresh)
  return () => wide.removeEventListener('change', refresh)
}

export function Editorial({
  index,
  setIndex,
  preview,
  ...spread
}: Props & {
  preview: () => void
  board: () => void
  explain: () => void
  view: (piece: Piece) => void
}) {
  const visible = useSyncExternalStore(subscribeToWidth, () => wide.matches)
  if (!visible) return null
  return (
    <Guide index={index} setIndex={setIndex} compact photo={<LiveSpread {...spread} />}>
      <button type="button" className="view-edit eyebrow" onClick={preview}>
        Read The Edit <ArrowUpRight size={16} />
      </button>
    </Guide>
  )
}

function colorLabel(sample: Sample) {
  return `${sample.piece.name} · ${titleCase(sample.shade.name)}${sample.accent ? ' accent' : ''}`
}
function StartWith({
  all,
  base,
  change,
}: {
  all: Sample[]
  base?: Sample
  change: (id: string) => void
}) {
  return (
    <div className="start-choice">
      <span className="eyebrow">Start with</span>
      <span className="picker-link">
        {base && <span className="color-chip" style={{ backgroundColor: base.shade.hex }} />}
        <span>{base ? colorLabel(base) : 'This look'}</span>
        <ChevronDown size={16} />
        <select
          aria-label="Start with"
          value={base ? sampleId(base) : ''}
          onChange={(event) => change(event.currentTarget.value)}
        >
          <option value="">This look</option>
          {all.map((sample) => (
            <option key={sampleId(sample)} value={sampleId(sample)}>
              {colorLabel(sample)}
            </option>
          ))}
        </select>
      </span>
    </div>
  )
}

function Pieces({ pieces, idea }: { pieces: Piece[]; idea?: Pairing }) {
  const colors = idea ? findingSamples(idea.finding) : []
  return (
    <div className="edit-pieces">
      {pieces.map((piece) => {
        const sample = colors.find((sample) => sample.piece === piece)
        return (
          <div key={piece.id}>
            <div>
              <Photo piece={piece} />
            </div>
            <span className="guide-name">{piece.name}</span>
            {sample && (
              <span className="guide-color">
                <i style={{ backgroundColor: sample.shade.hex }} />
                {titleCase(sample.shade.name)}
                {sample.accent ? ' accent' : ''}
              </span>
            )}
          </div>
        )
      })}
    </div>
  )
}
function PairingPreview({
  idea,
  current,
  apply,
  more,
}: {
  idea: Pairing
  current: Piece[]
  apply: (idea: Pairing) => Promise<void>
  more: ReactNode
}) {
  const [busy, setBusy] = useState(false)
  const { changes, finding } = idea
  const pieces = findingSamples(finding).map((sample) => sample.piece)
  async function tryLook() {
    setBusy(true)
    try {
      await apply(idea)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="between">
        <span className="eyebrow">{changes.length ? 'From your closet' : 'In your look'}</span>
        {more}
      </div>
      <div aria-live="polite">
        <Pieces pieces={pieces} idea={idea} />
        <p className="edit-note">{describeFinding(finding)}</p>
        {changes.length > 0 && (
          <div className="pairing-changes">
            {changes.map((piece) => (
              <div key={piece.id}>
                <span>{current.find((item) => item.category === piece.category)?.name}</span>
                <span className="sr-only">Swap for</span>
                <ArrowRight size={15} />
                <strong>{piece.name}</strong>
              </div>
            ))}
          </div>
        )}
      </div>
      {changes.length > 0 && (
        <button type="button" className="button solid wide" disabled={busy} onClick={tryLook}>
          Try this pairing
        </button>
      )}
    </>
  )
}

interface PreviewProps extends Props {
  personalize: (anchor?: string) => void
  close: () => void
  anchor?: string
  error: string
  apply: (idea: Pairing) => Promise<void>
}
export function EditPreview({
  wardrobe,
  index,
  setIndex,
  close,
  anchor,
  personalize,
  error,
  apply,
}: PreviewProps) {
  const [start, setStart] = useState(anchor)
  const [cursor, move] = useState(0)
  const body = useRef<HTMLDivElement>(null)
  const current = currentPieces(wardrobe)
  const all = useMemo(() => styleColors(wardrobe), [wardrobe])
  const guide = guides[index]
  const base = all.find((s) => sampleId(s) === start)
  const ideas = useMemo(
    () => guidePairings(wardrobe, guide.kind, start, all),
    [wardrobe, guide, start, all],
  )
  const idea = ideas[cursor] ?? ideas[0]
  const another = useMemo(
    () =>
      ideas.length || !all.length
        ? -1
        : guides.findIndex(
            (item) =>
              item.kind !== guide.kind && guidePairings(wardrobe, item.kind, start, all).length,
          ),
    [wardrobe, guide, ideas, start, all],
  )
  function show(next: number) {
    setIndex(next)
    move(0)
    body.current?.closest('dialog')?.scrollTo(0, 0)
  }
  return (
    <Dialog
      title="The Edit"
      className="editorial-sheet"
      close={close}
      action={<MyColorsLink profile={wardrobe.profile} open={() => personalize(start)} />}
    >
      <div ref={body}>
        <Guide index={index} setIndex={show}>
          <GuideDiagram
            key={`${guide.kind}-${start ?? 'look'}`}
            kind={guide.kind}
            finding={idea?.finding}
            base={base?.shade}
          />
          <p>{guide.text}</p>
        </Guide>
        <div className="edit-body">
          {!!all.length && (
            <StartWith
              base={base}
              all={all}
              change={(id) => {
                setStart(id || undefined)
                move(0)
              }}
            />
          )}
          {idea ? (
            <PairingPreview
              idea={idea}
              current={current}
              apply={apply}
              more={
                ideas.length > 1 && (
                  <button
                    className="next-pair"
                    type="button"
                    aria-label="Next pairing"
                    onClick={() => move((cursor + 1) % ideas.length)}
                  >
                    {ideas.indexOf(idea) + 1} / {ideas.length} <ArrowRight size={16} />
                  </button>
                )
              }
            />
          ) : (
            <>
              {!!current.length && (
                <>
                  <span className="eyebrow">In your look</span>
                  <Pieces pieces={current} />
                </>
              )}
              <p className="hint">
                {!all.length
                  ? current.length
                    ? 'Edit a piece to give it a color, then see it here.'
                    : 'Add colors to your pieces to see pairings here.'
                  : start && !base
                    ? 'That color is no longer available. Choose another starting point.'
                    : 'No pairing for this guide with your current pieces, locks and weather.'}
              </p>
              {another !== -1 && (
                <button className="note-link" type="button" onClick={() => show(another)}>
                  See {guides[another].title} <ArrowUpRight size={16} />
                </button>
              )}
            </>
          )}
          {error && (
            <p className="problem" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
    </Dialog>
  )
}
