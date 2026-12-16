import { ArrowLeftRight, Download, LayoutGrid, PanelsTopLeft, Undo2 } from 'lucide-react'
import { type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { type Box, boardChoices, boardSize, type Layout } from '../domain/board'
import { term } from '../domain/labels'
import { match } from '../domain/matching'
import { explainPalette } from '../domain/palette'
import type { Category, Look, Piece, Wardrobe } from '../domain/types'
import { currentPieces, savedLook } from '../domain/wardrobe'
import { locale, t } from '../i18n'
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
      aria-label={t('board.change', { category: term(piece.category), name: piece.name })}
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
  const language = locale()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [slots, setSlots] = useState<ReturnType<typeof paintBoard>>([])
  const [error, setError] = useState<'' | 'board.failed' | 'board.downloadFailed'>('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const missing = photos && pieces.some((p) => p.photo && !photos.has(p.photo))
  useLayoutEffect(() => {
    if (!photos || !canvas.current) return
    try {
      setSlots(paintBoard(canvas.current, pieces, photos, { paper, layout, title, language }))
      setError('')
      setFailed(false)
    } catch {
      setFailed(true)
      setError('board.failed')
    }
  }, [pieces, photos, paper, layout, title, language])
  async function download() {
    if (!canvas.current || !photos || busy || failed) return
    setBusy(true)
    setError('')
    try {
      await downloadBoard(canvas.current)
    } catch {
      setError('board.downloadFailed')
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
          aria-label={`${title}${t('list.period')}${pieces.map((p) => p.name).join(t('list.separator'))}`}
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
          {t('board.missing')}
        </p>
      )}
      {error && (
        <p className="problem" role="alert">
          {t(error)}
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
          {busy ? t('common.preparing') : t('board.download')}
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
    t('board.default')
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
      title={t('board.title')}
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
            {t('common.reset')}
          </button>
        )
      }
    >
      {conflict ? (
        <div className="confirm-body">
          <p role="alert">{t('board.changed')}</p>
          <button type="button" onClick={close} className="button solid wide">
            {t('common.ok')}
          </button>
        </div>
      ) : (
        <div className="board-body" data-adjustable={swappable.length > 0}>
          <div className="board-tools between">
            <fieldset aria-label={t('board.arrangement')}>
              <button
                type="button"
                aria-pressed={layout === 'spread'}
                onClick={() => setLayout('spread')}
              >
                <PanelsTopLeft size={16} />
                {t('board.spread')}
              </button>
              <button
                type="button"
                aria-pressed={layout === 'grid'}
                onClick={() => setLayout('grid')}
              >
                <LayoutGrid size={16} />
                {t('board.grid')}
              </button>
            </fieldset>
            <fieldset aria-label={t('board.background')}>
              {(Object.keys(papers) as Paper[]).map((tone) => (
                <button
                  type="button"
                  key={tone}
                  title={t(`paper.${tone}`)}
                  aria-label={t(`paper.${tone}`)}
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
                  {t('board.apply')}
                </button>
              )
            }
          >
            <div className="board-readout">
              {swappable.length > 0 && <p className="hint">{t('board.swapHint')}</p>}
              <div aria-live="polite" aria-atomic="true">
                {score && <strong>{t('board.match', { score: score.total })} </strong>}
                {pieces.map((p) => p.name).join(' · ')}
                {finding && <p className="board-insight">{finding.detail}</p>}
              </div>
            </div>
            <details className="board-caption">
              <summary>{t('board.caption')}</summary>
              <label className="field">
                <span className="sr-only">{t('board.caption')}</span>
                <input
                  type="text"
                  maxLength={80}
                  value={caption ?? label}
                  onChange={(event) => editCaption(event.target.value)}
                />
              </label>
              <p className="hint">{t('board.captionHint')}</p>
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
