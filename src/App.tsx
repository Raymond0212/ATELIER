import { Bookmark, BookOpen, Plus, Settings2, Shirt, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { FirstPiece } from './components/Capture'
import { Closet } from './components/Closet'
import { Dialog } from './components/Dialog'
import { Editorial, EditPreview } from './components/Editorial'
import { ExportSelection } from './components/ExportSelection'
import { Lookbook } from './components/Lookbook'
import { ManageCloset } from './components/ManageCloset'
import { MyColors } from './components/MyColors'
import { type Page, usePage } from './components/navigation'
import { OrganizeDialog } from './components/OrganizeDialog'
import { PieceDetail } from './components/PieceDetail'
import { PieceForm } from './components/PieceForm'
import { PlanLook } from './components/PlanLook'
import { lookTitle, RenameLook, Saved } from './components/Saved'
import { isEarlierLook } from './domain/collection'
import { guideIndex } from './domain/guides'
import type { Lesson } from './domain/harmony'
import { samePiece } from './domain/identity'
import type { Organize } from './domain/organize'
import { applyPairing, type Pairing } from './domain/pairings'
import { defaultFilter, reveal } from './domain/search'
import type { Category, Look, Piece, Wardrobe } from './domain/types'
import {
  currentPieces,
  putPiece,
  removePiece,
  restoreBookmark,
  wearLook,
  wearPiece,
} from './domain/wardrobe'
import { type Session, useWardrobe } from './storage/session'

type ColorOrigin = { kind: 'editorial'; anchor?: string } | { kind: 'manage' } | { kind: 'match' }
type Overlay =
  | { kind: 'form'; category: Category; piece?: Piece; files?: File[] }
  | { kind: 'detail'; piece: Piece }
  | { kind: 'plan'; piece?: Piece }
  | { kind: 'delete'; piece: Piece }
  | ColorOrigin
  | { kind: 'colors'; origin: ColorOrigin }
  | { kind: 'export'; items: Piece[]; archived: boolean }
  | { kind: 'organize'; operation: Organize['kind']; items: Piece[] }
  | { kind: 'forget'; look: Look }
  | { kind: 'rename'; look: Look }

type Notice = {
  text: string
  removed?: Look
  savedId?: string
  change?: { before: Wardrobe; after: Wardrobe }
}
const pages = [
  { key: 'lookbook', label: 'Lookbook', Icon: BookOpen },
  { key: 'closet', label: 'Closet', Icon: Shirt },
  { key: 'saved', label: 'Saved', Icon: Bookmark },
] as const

export function App({ session }: { session: Session }) {
  const { page, visit } = usePage()
  const [filter, setFilter] = useState(defaultFilter)
  const [archiveMode, setArchiveMode] = useState(false)
  const [selected, select] = useState<Piece[] | null>(null)
  const [overlay, setOverlay] = useState<Overlay | null>(null)
  const [index, setIndex] = useState(0)
  const [toast, setToast] = useState<Notice | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const main = useRef<HTMLElement>(null)
  const notify = useCallback((text: string, action?: Omit<Notice, 'text'>) => {
    setToast({ text, ...action })
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(null), action ? 7000 : 2100)
  }, [])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const { wardrobe, committed, write, error, clearError } = useWardrobe(session, notify)
  const storedLooks = committed.saved
  const { closet, saved, archived = [] } = wardrobe
  // A second tab can archive a piece while the explanation is open.
  // Retire that sheet so it cannot reappear on a later undo.
  useEffect(() => {
    if (overlay?.kind === 'match' && currentPieces(wardrobe).length < 2) setOverlay(null)
  }, [overlay, wardrobe])
  // A user may keep swiping while the notice is visible. Always name the
  // actual saved snapshot, even if the next outfit is already on screen.
  const justSaved =
    toast?.savedId && storedLooks.find((look) => look.id === toast.savedId && !look.name)
  const browsingArchive = archiveMode && !!archived.length
  const original = overlay && 'piece' in overlay ? overlay.piece : null
  const conflict =
    original && !closet.some((p) => samePiece(p, original))
      ? 'This piece changed in another window. Close this panel to see the latest closet.'
      : ''
  const counts = {
    closet: closet.length,
    saved: storedLooks.filter((item) => !isEarlierLook(item)).length,
  }
  // Whole-batch undo is safe only while its exact write is still current.
  const undo =
    toast?.change?.after === wardrobe
      ? toast.change.before
      : toast?.removed && restoreBookmark(wardrobe, toast.removed)
  function openArchive(show: boolean) {
    setArchiveMode(show)
    select(null)
    setFilter(defaultFilter)
    main.current?.scrollTo(0, 0)
  }
  function review(operation: Organize['kind'], items: Piece[]) {
    setOverlay({ kind: 'organize', operation, items })
  }
  async function organize(next: Wardrobe, label: string) {
    if (!(await write(next))) return false
    select(null)
    if (browsingArchive && !next.archived?.length) openArchive(false)
    close()
    notify(label, { change: { before: wardrobe, after: next } })
    return true
  }
  function navigate(to: Page) {
    select(null)
    if (to !== 'closet' && archiveMode) openArchive(false)
    if (to !== page) setToast(null)
    visit(to)
    setOverlay(null)
    main.current?.scrollTo(0, 0)
  }
  function findShade(near: string) {
    setFilter({ ...defaultFilter, near })
    setArchiveMode(false)
    navigate('closet')
  }
  function add(category: Category) {
    select(null)
    setOverlay({ kind: 'form', category })
  }
  function personalize(origin: ColorOrigin) {
    setOverlay({ kind: 'colors', origin })
  }
  function view(piece: Piece) {
    setOverlay({ kind: 'detail', piece })
  }
  function close() {
    setOverlay(null)
    clearError()
  }
  function explore(lesson?: Lesson, anchor?: string) {
    if (lesson) setIndex(guideIndex(lesson))
    setOverlay({ kind: 'editorial', anchor })
  }
  async function applyPlan(next: Wardrobe) {
    if (await write(next)) {
      navigate('lookbook')
      notify('Look applied', { change: { before: wardrobe, after: next } })
    }
  }
  async function tryPairing(idea: Pairing) {
    const next = applyPairing(wardrobe, idea)
    if (next === wardrobe) {
      close()
      notify('Your closet changed. Review the pairing again.')
    } else if (await write(next)) {
      navigate('lookbook')
      notify('Pairing applied', { change: { before: wardrobe, after: next } })
    }
  }
  async function save(piece: Piece, photos?: Map<string, Blob>) {
    const editing = overlay?.kind === 'form' && !!overlay.piece
    if (
      await write(putPiece(wardrobe, piece), {
        photos,
        message: editing ? 'Piece updated' : 'Added to Closet',
      })
    ) {
      if (page === 'closet') {
        setArchiveMode(false)
        const next = reveal(filter, piece)
        setFilter(next)
        if (!editing || next !== filter) main.current?.scrollTo(0, 0)
      }
      return true
    }
    return false
  }
  async function wear(look: Look) {
    if (await write(wearLook(wardrobe, look))) {
      navigate('lookbook')
      notify('Look ready')
    }
  }
  async function selectPiece(category: Category, id: string | null) {
    if (wardrobe.outfit[category] === id) return navigate('lookbook')
    const next = wearPiece(wardrobe, category, id)
    if (next !== wardrobe && (await write(next))) navigate('lookbook')
  }
  async function remove() {
    if (overlay?.kind === 'delete') {
      if (await write(removePiece(wardrobe, overlay.piece.id), { message: 'Removed from Closet' }))
        close()
    }
    if (overlay?.kind === 'forget') {
      if (
        await write(
          { ...wardrobe, saved: saved.filter((item) => item.id !== overlay.look.id) },
          { message: 'Look removed' },
        )
      )
        close()
    }
  }

  return (
    <div className="app" data-page={page}>
      <header className="masthead">
        <button type="button" className="brand" onClick={() => navigate('lookbook')}>
          ATELIER
        </button>
        <div className="header-actions" data-empty={closet.length === 0}>
          {page === 'closet' && (
            <button
              className="icon-button manage-button"
              type="button"
              aria-label="Manage closet"
              title="Manage closet"
              onClick={() => setOverlay({ kind: 'manage' })}
            >
              <Settings2 size={20} />
            </button>
          )}
          {page === 'lookbook' && (
            <button
              type="button"
              className="open-edit eyebrow"
              aria-label="Open The Edit"
              onClick={() => setOverlay({ kind: 'editorial' })}
            >
              <span aria-hidden="true" className="palette-icon" />
              The Edit
            </button>
          )}
          <button
            type="button"
            className="button outline add"
            aria-label="Add piece"
            onClick={() =>
              add(page === 'closet' && filter.category !== 'all' ? filter.category : 'top')
            }
          >
            <Plus size={17} />
            <span>
              Add<span className="more"> piece</span>
            </span>
          </button>
        </div>
      </header>
      <nav className="navigation" aria-label="Main">
        {pages.map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            className="nav-link eyebrow"
            onClick={() => navigate(key)}
            aria-current={page === key ? 'page' : undefined}
            aria-label={key === 'lookbook' ? label : `${label} (${counts[key]})`}
          >
            <Icon size={20} />
            <span>
              {label}
              {key !== 'lookbook' && <span className="nav-count"> ({counts[key]})</span>}
            </span>
          </button>
        ))}
      </nav>
      {session.temporary && (
        <p role="alert" className="storage-warning">
          {session.damaged
            ? 'Temporary closet. Your original data is untouched. Restore a backup in Manage closet.'
            : 'Device storage is unavailable. Changes will last only in this tab.'}
        </p>
      )}
      <main ref={main}>
        {page === 'lookbook' && !closet.length && (
          <FirstPiece
            manual={() => add('top')}
            archived={
              archived.length
                ? () => {
                    navigate('closet')
                    openArchive(true)
                  }
                : undefined
            }
            onFiles={(files) => setOverlay({ kind: 'form', category: 'top', files })}
          />
        )}
        {page === 'lookbook' && !!closet.length && (
          <div className="spread">
            <Editorial
              wardrobe={wardrobe}
              index={index}
              setIndex={setIndex}
              preview={() => setOverlay({ kind: 'editorial' })}
            />
            <Lookbook
              findShade={findShade}
              explain={overlay?.kind === 'match'}
              plan={() => setOverlay({ kind: 'plan' })}
              setExplain={(open) => setOverlay(open ? { kind: 'match' } : null)}
              personalize={() => personalize({ kind: 'match' })}
              wardrobe={wardrobe}
              explore={explore}
              committed={committed}
              write={write}
              view={view}
              add={add}
              notify={notify}
            />
          </div>
        )}
        {page === 'closet' && (
          <Closet
            pieces={browsingArchive ? archived : closet}
            view={view}
            add={add}
            filter={filter}
            change={(next) => {
              setFilter(next)
              main.current?.scrollTo(0, 0)
            }}
            archiveCount={archived.length}
            archived={browsingArchive}
            switchList={() => openArchive(!browsingArchive)}
            selected={selected}
            select={select}
            organize={review}
            transfer={(items) => setOverlay({ kind: 'export', items, archived: browsingArchive })}
          />
        )}
        {page === 'saved' && (
          <Saved
            wardrobe={{ ...wardrobe, saved: storedLooks }}
            wear={wear}
            rename={(look) => setOverlay({ kind: 'rename', look })}
            forget={(look) => setOverlay({ kind: 'forget', look })}
            explore={() => navigate('lookbook')}
          />
        )}
      </main>
      <div className="toast" role="status" aria-live="polite" data-action={!!undo || !!justSaved}>
        {toast?.text}
        {justSaved && (
          <button
            type="button"
            className="eyebrow"
            onClick={() => {
              setToast(null)
              setOverlay({ kind: 'rename', look: justSaved })
            }}
          >
            Name look
          </button>
        )}
        {undo && (
          <button
            type="button"
            className="eyebrow"
            onClick={() => {
              notify('Undoing…')
              void write(undo, {
                afterCommit: true,
                message: toast?.change ? 'Changes undone' : 'Look restored',
              })
            }}
          >
            Undo
          </button>
        )}
      </div>
      {error && !overlay && (
        <div role="alert" className="toast error">
          {error}
          <button type="button" className="icon-button" onClick={clearError} aria-label="Dismiss">
            <X size={17} />
          </button>
        </div>
      )}
      {overlay?.kind === 'export' && (
        <ExportSelection
          wardrobe={wardrobe}
          selected={overlay.items}
          archived={overlay.archived}
          close={close}
          finish={() => {
            close()
            select(null)
            notify('Selection exported')
          }}
        />
      )}
      {overlay?.kind === 'organize' && (
        <OrganizeDialog
          operation={overlay.operation}
          items={overlay.items}
          wardrobe={wardrobe}
          commit={organize}
          close={close}
          error={error}
        />
      )}
      {overlay?.kind === 'manage' && (
        <ManageCloset
          personalize={() => personalize({ kind: 'manage' })}
          wardrobe={wardrobe}
          write={write}
          close={close}
          error={error}
          temporary={session.temporary}
          damaged={session.damaged}
          merge={async ({ wardrobe: next, photos }) => {
            if (await write(next, { photos })) {
              close()
              notify('New items added', { change: { before: wardrobe, after: next } })
            }
          }}
        />
      )}
      {overlay?.kind === 'editorial' && (
        <EditPreview
          personalize={(anchor) => personalize({ kind: 'editorial', anchor })}
          apply={tryPairing}
          anchor={overlay.anchor}
          error={error}
          index={index}
          setIndex={setIndex}
          wardrobe={wardrobe}
          close={close}
        />
      )}
      {overlay?.kind === 'colors' && (
        <MyColors
          wardrobe={wardrobe}
          wear={applyPlan}
          close={() => {
            clearError()
            setOverlay(overlay.origin)
          }}
          error={error}
          save={async (profile) => {
            if (await write({ ...wardrobe, profile })) setOverlay(overlay.origin)
          }}
        />
      )}
      {overlay?.kind === 'rename' && (
        <RenameLook
          look={overlay.look}
          close={close}
          error={error}
          changed={
            !storedLooks.some(
              (item) => item.id === overlay.look.id && item.name === overlay.look.name,
            )
          }
          rename={async (name) => {
            const next = {
              ...wardrobe,
              saved: saved.map((item) => (item.id === overlay.look.id ? { ...item, name } : item)),
            }
            if (await write(next, { message: 'Look renamed' })) close()
          }}
        />
      )}
      {overlay?.kind === 'form' && (
        <PieceForm
          existing={closet}
          files={overlay.files}
          category={overlay.category}
          piece={overlay.piece}
          save={save}
          conflict={conflict}
          close={close}
          error={error}
        />
      )}
      {conflict && overlay?.kind !== 'form' && (
        <Dialog title="Closet updated" close={close}>
          <div className="confirm-body">
            <p role="alert">{conflict}</p>
            <button type="button" className="button solid wide" onClick={close}>
              Got it
            </button>
          </div>
        </Dialog>
      )}
      {!conflict && overlay?.kind === 'plan' && (
        <PlanLook
          wardrobe={wardrobe}
          anchor={overlay.piece}
          filters={
            page === 'closet'
              ? {
                  ...(filter.occasion && { occasion: filter.occasion }),
                  ...(filter.season && { season: filter.season }),
                }
              : undefined
          }
          wear={applyPlan}
          error={error}
          close={close}
        />
      )}
      {!conflict && overlay?.kind === 'detail' && (
        <PieceDetail
          findShade={findShade}
          piece={overlay.piece}
          wardrobe={wardrobe}
          error={error}
          place={page === 'lookbook' ? 'lookbook' : 'closet'}
          close={close}
          edit={() =>
            setOverlay({ kind: 'form', category: overlay.piece.category, piece: overlay.piece })
          }
          explore={(anchor) => explore('tonal', anchor)}
          plan={() => setOverlay({ kind: 'plan', piece: overlay.piece })}
          choose={(item) => selectPiece(overlay.piece.category, item?.id ?? null)}
          archive={() => review('archive', [overlay.piece])}
          remove={() => setOverlay({ kind: 'delete', piece: overlay.piece })}
        />
      )}
      {!conflict && (overlay?.kind === 'delete' || overlay?.kind === 'forget') && (
        <Dialog
          title={overlay.kind === 'delete' ? 'Remove piece?' : 'Remove saved look?'}
          close={close}
          className="confirm"
        >
          <div className="confirm-body">
            {overlay.kind === 'delete' ? (
              <p>
                Remove <strong>{overlay.piece.name}</strong> from your closet?{' '}
                {saved.some((look) => look.pieces.some((p) => p.id === overlay.piece.id))
                  ? 'It will stay in your saved looks.'
                  : 'This cannot be undone.'}
              </p>
            ) : (
              <p>
                Remove <strong>{lookTitle(overlay.look)}</strong> from Saved? The pieces in your
                closet will stay there.
              </p>
            )}
            {error && (
              <p className="problem" role="alert">
                {error}
              </p>
            )}
            <div className="form-end">
              <button type="button" className="button plain" onClick={close}>
                Cancel
              </button>
              <button type="button" className="button solid" onClick={remove}>
                {overlay.kind === 'delete' ? 'Remove from Closet' : 'Remove look'}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  )
}
