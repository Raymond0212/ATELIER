import { ArrowLeftRight, Download, LayoutGrid, PanelsTopLeft, Undo2 } from 'lucide-react'
import { type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { type Box, boardChoices, boardSize, type Layout } from '../domain/board'
import { match } from '../domain/matching'
import { explainPalette } from '../domain/palette'
import type { Category, Look, Piece, Wardrobe } from '../domain/types'
import { currentPieces, savedLook } from '../domain/wardrobe'
import {
  type BoardPhoto,
  boardFonts,
  boardPhoto,
  downloadBoard,
  type Paper,
  paintBoard,
  papers,
} from '../photo/board'
import { useStorage } from '../storage/session'
import { Dialog } from './Dialog'
import { studioPhoto } from './Photo'
import { useSwipe } from './useSwipe'

interface Props {
  wardrobe: Wardrobe
  saved?: Look
  close: () => void
  apply: (next: Wardrobe) => Promise<void>
  error: string
}

// Keep decoded images only for the current composition. Changes to the
// background, layout or title don't read IndexedDB or decode the photos again.
function useArtwork(pieces: Piece[]) {
  const storage = useStorage()
  const cache = useRef(new Map<string, Promise<BoardPhoto>>())
  const [ready, setReady] = useState<{ pieces: Piece[]; photos: Map<string, BoardPhoto> }>()
  useEffect(() => {
    let current = true
    async function read(key: string) {
      const path = studioPhoto(key)
      const blob = path ? await (await fetch(path)).blob() : await storage.photo(key)
      if (!blob) throw new Error()
      return boardPhoto(blob)
    }
    const keys = new Set(pieces.flatMap((p) => (p.photo ? [p.photo] : [])))
    for (const key of cache.current.keys()) if (!keys.has(key)) cache.current.delete(key)
    async function prepare() {
      const photos = new Map<string, BoardPhoto>()
      await Promise.all([
        boardFonts(),
        ...Array.from(keys, async (key) => {
          const asset = cache.current.get(key) ?? read(key)
          cache.current.set(key, asset)
          try {
            photos.set(key, await asset)
          } catch {
            // Missing photos use a visibly labeled fabric card.
          }
        }),
      ])
      if (current) setReady({ pieces, photos })
    }
    void prepare()
    return () => {
      current = false
    }
  }, [storage, pieces])
  return ready?.pieces === pieces ? ready.photos : null
}

function SwapArea({ piece, box, turn }: { piece: Piece; box: Box; turn: (step: 1 | -1) => void }) {
  const swipe = useSwipe(turn)
  return (
    <button
      type="button"
      className="board-swap"
      aria-label={`Change ${piece.category}, now ${piece.name}`}
      style={{
        left: `${(box.x / boardSize.width) * 100}%`,
        top: `${(box.y / boardSize.height) * 100}%`,
        width: `${(box.w / boardSize.width) * 100}%`,
        height: `${(box.h / boardSize.height) * 100}%`,
      }}
      {...swipe}
      onClick={() => turn(1)}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault()
          turn(event.key === 'ArrowRight' ? 1 : -1)
        }
      }}
    >
      <span>
        <ArrowLeftRight size={15} />
      </span>
    </button>
  )
}

function BoardArt({
  pieces,
  paper,
  layout,
  title,
  swappable,
  turn,
  children,
  action,
}: {
  children: ReactNode
  action: ReactNode
  pieces: Piece[]
  paper: Paper
  layout: Layout
  title: string
  swappable: Category[]
  turn: (piece: Piece, direction: 1 | -1) => void
}) {
  const photos = useArtwork(pieces)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [slots, setSlots] = useState<ReturnType<typeof paintBoard>>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const missing = photos && pieces.some((p) => p.photo && !photos.has(p.photo))
  useLayoutEffect(() => {
    if (!photos || !canvas.current) return
    try {
      setSlots(paintBoard(canvas.current, pieces, photos, { paper, layout, title }))
      setError('')
      setFailed(false)
    } catch {
      setFailed(true)
      setError('The board could not be drawn. Close it and try again.')
    }
  }, [pieces, photos, paper, layout, title])
  async function download() {
    if (!canvas.current || !photos || busy || failed) return
    setBusy(true)
    setError('')
    try {
      await downloadBoard(canvas.current)
    } catch {
      setError('The image could not be saved. Try again or check your device storage.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div
        className="board-art"
        style={{ backgroundColor: papers[paper].base }}
        aria-busy={!photos}
      >
        <canvas
          ref={canvas}
          role="img"
          width={boardSize.width}
          height={boardSize.height}
          aria-label={`${title}. ${pieces.map((p) => p.name).join(', ')}`}
        />
        {!failed &&
          slots.map(({ category, cell }) => {
            const piece = pieces.find((p) => p.category === category)
            return piece && swappable.includes(category) ? (
              <SwapArea
                key={category}
                piece={piece}
                box={cell}
                turn={(step) => turn(piece, step)}
              />
            ) : null
          })}
      </div>
      {children}
      {missing && (
        <p className="hint" role="status">
          A missing photo is shown as a fabric swatch.
        </p>
      )}
      {error && (
        <p className="problem" role="alert">
          {error}
        </p>
      )}
      <div className="board-footer">
        <button
          type="button"
          className="button outline board-download"
          disabled={!photos || failed || busy}
          onClick={() => void download()}
        >
          <Download size={16} />
          {busy ? 'Preparing…' : 'Download image'}
        </button>
        {action}
      </div>
    </>
  )
}

export function OutfitBoard({ wardrobe, saved, close, apply, error }: Props) {
  const [base] = useState(wardrobe)
  const [draft, change] = useState(base.outfit)
  const [paper, setPaper] = useState<Paper>('Linen')
  const [layout, setLayout] = useState<Layout>('spread')
  const [busy, setBusy] = useState(false)
  const [caption, editCaption] = useState<string>()
  const original = useMemo(() => saved?.pieces ?? currentPieces(base), [saved, base])
  const options = useMemo(
    () => new Map(original.map((p) => [p.category, saved ? [p] : boardChoices(base, p)])),
    [base, original, saved],
  )
  const swappable = original
    .filter((p) => (options.get(p.category)?.length ?? 0) > 1)
    .map((p) => p.category)
  const pieces = useMemo(
    () => saved?.pieces ?? currentPieces({ ...base, outfit: draft }),
    [base, draft, saved],
  )
  const changed = !saved && pieces.some((p) => p.id !== base.outfit[p.category])
  const preferences = saved?.preferences ?? base.preferences
  const score = match(pieces, preferences, base.profile)
  const finding = explainPalette(pieces, preferences)
  const label =
    saved?.name ||
    (!changed && savedLook(base)?.name) ||
    finding?.title ||
    score?.reason ||
    'My look'
  const conflict = base !== wardrobe
  function turn(piece: Piece, step: 1 | -1) {
    const pool = options.get(piece.category)
    if (!pool?.length || busy) return
    const index = pool.findIndex((item) => item.id === piece.id)
    const next = pool[(index + step + pool.length) % pool.length]
    change({ ...draft, [piece.category]: next.id })
  }
  async function applyChanges() {
    if (!changed || busy || conflict) return
    setBusy(true)
    try {
      await apply({ ...base, outfit: draft })
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      title="Outfit board"
      close={() => {
        if (!busy) close()
      }}
      className="board-sheet"
      action={
        changed &&
        !conflict && (
          <button
            type="button"
            className="board-reset"
            onClick={() => change(base.outfit)}
            disabled={busy}
          >
            <Undo2 size={15} />
            Reset
          </button>
        )
      }
    >
      {conflict ? (
        <div className="confirm-body">
          <p role="alert">Your closet changed. Reopen the board to see the latest pieces.</p>
          <button type="button" onClick={close} className="button solid wide">
            Got it
          </button>
        </div>
      ) : (
        <div className="board-body" data-adjustable={swappable.length > 0}>
          <div className="board-tools between">
            <fieldset aria-label="Arrangement">
              <button
                type="button"
                aria-pressed={layout === 'spread'}
                onClick={() => setLayout('spread')}
              >
                <PanelsTopLeft size={16} />
                Spread
              </button>
              <button
                type="button"
                aria-pressed={layout === 'grid'}
                onClick={() => setLayout('grid')}
              >
                <LayoutGrid size={16} />
                Grid
              </button>
            </fieldset>
            <fieldset aria-label="Background">
              {(Object.keys(papers) as Paper[]).map((tone) => (
                <button
                  type="button"
                  key={tone}
                  title={tone}
                  aria-label={tone}
                  aria-pressed={paper === tone}
                  onClick={() => setPaper(tone)}
                >
                  <span className="board-paper" style={{ backgroundColor: papers[tone].base }} />
                </button>
              ))}
            </fieldset>
          </div>
          <BoardArt
            pieces={pieces}
            paper={paper}
            layout={layout}
            title={caption ?? label}
            swappable={swappable}
            turn={turn}
            action={
              changed && (
                <button
                  type="button"
                  className="button solid"
                  onClick={() => void applyChanges()}
                  disabled={busy}
                >
                  Use changes
                </button>
              )
            }
          >
            <div className="board-readout">
              {swappable.length > 0 && (
                <p className="hint">Tap or swipe a marked piece to try a swap.</p>
              )}
              <div aria-live="polite" aria-atomic="true">
                {score && <strong>{score.total}% match · </strong>}
                {pieces.map((p) => p.name).join(' · ')}
                {finding && <p className="board-insight">{finding.detail}</p>}
              </div>
            </div>
            <details className="board-caption">
              <summary>Image title</summary>
              <label className="field">
                <span className="sr-only">Image title</span>
                <input
                  type="text"
                  maxLength={80}
                  value={caption ?? label}
                  onChange={(event) => editCaption(event.target.value)}
                />
              </label>
              <p className="hint">
                Leave blank to hide the title. The image includes only the board above.
              </p>
            </details>
            {error && (
              <p role="alert" className="problem">
                {error}
              </p>
            )}
          </BoardArt>
        </div>
      )}
    </Dialog>
  )
}
