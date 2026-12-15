import {
  ChevronLeft,
  ChevronRight,
  Hourglass,
  LockKeyhole,
  LockKeyholeOpen,
  Plus,
} from 'lucide-react'
import { useState } from 'react'
import { labels, numberTag, titleCase } from '../domain/labels'
import { contrastWithSkin, nearFace } from '../domain/personal'
import type { Category, ColorProfile, Piece } from '../domain/types'
import { Photo } from './Photo'
import { PieceSwatches } from './PieceSwatches'
import { useSwipe } from './useSwipe'

interface Props {
  category: Category
  pool: Piece[]
  profile?: ColorProfile
  selected: string | null
  locked: boolean
  lockPending: boolean
  lock: () => void
  turn: (direction: 1 | -1) => void
  view: (piece: Piece) => void
  add: () => void
}

export function GarmentRow({
  category,
  pool,
  selected,
  profile,
  locked,
  lockPending,
  lock,
  turn,
  view,
  add,
}: Props) {
  const index = pool.findIndex((piece) => piece.id === selected)
  const piece = pool[index]
  const main = piece?.colors?.[0]
  const contrast = profile && main && nearFace(piece) ? contrastWithSkin(main, profile) : undefined
  const label = labels[category]
  const canMove = pool.length > 1 && !locked
  const [direction, setDirection] = useState<1 | -1 | null>(null)
  function move(step: 1 | -1) {
    if (!canMove || !piece) return
    setDirection(step)
    turn(step)
  }
  const handlers = useSwipe(move, canMove && !!piece)
  const arrow = (step: 1 | -1) => {
    const Icon = step === 1 ? ChevronRight : ChevronLeft
    const name = (step === 1 ? 'Next ' : 'Previous ') + category
    const neighbor = pool[(index + step + pool.length) % pool.length]
    return (
      <button
        type="button"
        className={`turn ${step === 1 ? 'forward' : 'back'}`}
        aria-label={name}
        onClick={() => move(step)}
        disabled={!canMove}
      >
        {canMove && (
          <>
            <span key={neighbor.id} className="peek">
              <Photo piece={neighbor} lazy />
            </span>
            <Icon size={19} aria-hidden="true" />
          </>
        )}
      </button>
    )
  }
  return (
    <section className="slot" data-category={category} aria-label={label} {...handlers}>
      {piece ? (
        <>
          <label className="slot-meta" htmlFor={`view-${category}`}>
            <span className="eyebrow category-name">{label}</span>
            <span className="piece-name">{piece.name}</span>
            <PieceSwatches colors={piece.colors} />
            {contrast && (
              <span className="skin-effect" id={`effect-${category}`}>
                {titleCase(contrast)} contrast<span className="sr-only"> near your face</span>
              </span>
            )}
          </label>
          <div className="runway" data-direction={direction}>
            {arrow(-1)}
            <button
              className="current"
              id={`view-${category}`}
              type="button"
              aria-label={`View ${piece.name}`}
              aria-describedby={contrast ? `effect-${category}` : undefined}
              onClick={() => view(piece)}
              onKeyDown={(event) => {
                if (canMove && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
                  event.preventDefault()
                  move(event.key === 'ArrowLeft' ? -1 : 1)
                }
              }}
            >
              <span
                key={piece.id}
                className="current-photo"
                onAnimationEnd={(event) => {
                  if (event.target === event.currentTarget && direction) setDirection(null)
                }}
              >
                <Photo piece={piece} priority={category === 'top' || category === 'dress'} />
              </span>
            </button>
            {arrow(1)}
          </div>
          <div className="slot-tools">
            <span className="position" aria-hidden="true">
              {numberTag(index + 1)} <span>/</span> {numberTag(pool.length)}
            </span>
            <button
              data-fixed
              type="button"
              className="lock icon-button"
              aria-busy={lockPending}
              disabled={lockPending}
              aria-pressed={lockPending ? !locked : locked}
              aria-label={
                (lockPending
                  ? locked
                    ? 'Locking '
                    : 'Unlocking '
                  : locked
                    ? 'Unlock '
                    : 'Lock ') + category
              }
              title={
                lockPending
                  ? 'Saving lock…'
                  : locked
                    ? 'Unlock this piece'
                    : 'Keep this piece in place'
              }
              onClick={lock}
            >
              {lockPending ? (
                <Hourglass size={17} />
              ) : locked ? (
                <LockKeyhole size={17} />
              ) : (
                <LockKeyholeOpen size={17} />
              )}
            </button>
          </div>
          <span className="sr-only" aria-live="polite">
            {piece.name}, {index + 1} of {pool.length}
          </span>
        </>
      ) : (
        <button
          type="button"
          className="empty-slot eyebrow"
          onClick={pool.length ? () => turn(1) : add}
        >
          <Plus size={17} />
          {pool.length ? 'Include' : 'Add'} {label}
        </button>
      )}
    </section>
  )
}
