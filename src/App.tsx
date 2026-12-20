import { Bookmark, BookOpen, CalendarDays, Plus, Settings2, Shirt, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { UpdatePrompt } from './components/AppUpdates'
import { Calendar } from './components/Calendar'
import { FirstPiece } from './components/Capture'
import { Closet } from './components/Closet'
import { Dialog } from './components/Dialog'
import { Editorial, EditPreview } from './components/Editorial'
import { EditPhotos } from './components/EditPhotos'
import { ExportSelection } from './components/ExportSelection'
import { Insights } from './components/Insights'
import { Laundry } from './components/Laundry'
import { Lookbook } from './components/Lookbook'
import { ManageCloset } from './components/ManageCloset'
import { MyColors, MyColorsLink } from './components/MyColors'
import { type Page, usePage } from './components/navigation'
import { OrganizeDialog } from './components/OrganizeDialog'
import { OutfitBoard } from './components/OutfitBoard'
import { Packing } from './components/Packing'
import { PieceDetail } from './components/PieceDetail'
import { PieceForm } from './components/PieceForm'
import { PlanLook } from './components/PlanLook'
import { lookTitle, RenameLook, Saved } from './components/Saved'
import { TodayButton, TodayReview } from './components/Today'
import { useCalendar } from './components/useCalendar'
import { WeekPlanner } from './components/WeekPlanner'
import { calendarDay, currentLook, firstOpenDay, wearStats } from './domain/calendar'
import { isEarlierLook } from './domain/collection'
import { guideIndex } from './domain/guides'
import type { Lesson } from './domain/harmony'
import { samePiece } from './domain/identity'
import type { LaundryOperation, Organize } from './domain/organize'
import { applyPairing, type Pairing } from './domain/pairings'
import { explainPalette } from './domain/palette'
import { laundryInLook } from './domain/references'
import { defaultFilter, reveal } from './domain/search'
import { recordToday, type TodayChoice, todayAction } from './domain/today'
import type { CalendarEntry, Category, Look, Piece, Wardrobe } from './domain/types'
import {
  currentPieces,
  putPiece,
  removePiece,
  restoreBookmark,
  wearLook,
  wearPiece,
} from './domain/wardrobe'
import { locale, t } from './i18n'
import { useLanguage } from './i18n/browser'
import { reloadNotice, useUnloadWarning } from './pwa/activation'
import { useAppUpdates } from './pwa/useAppUpdates'
import { type Session, useWardrobe, type WardrobeChange } from './storage/session'

type ColorOrigin =
  | { kind: 'editorial'; anchor?: string }
  | { kind: 'manage' }
  | { kind: 'match' }
  | { kind: 'detail'; piece: Piece; selectedSample?: string }
type Overlay =
  | { kind: 'form'; category: Category; piece?: Piece; files?: File[] }
  | { kind: 'photos'; items: Piece[] }
  | { kind: 'plan'; piece?: Piece }
  | { kind: 'insights' }
  | { kind: 'week' }
  | { kind: 'packing'; id?: string }
  | { kind: 'laundry'; operation: LaundryOperation; items: Piece[]; tripId?: string }
  | { kind: 'board'; saved?: Look }
  | { kind: 'today'; base: Wardrobe; previous: CalendarEntry; current: Look }
  | { kind: 'delete'; piece: Piece }
  | ColorOrigin
  | { kind: 'colors'; origin: ColorOrigin | null }
  | { kind: 'export'; items: Piece[]; archived: boolean }
  | { kind: 'organize'; operation: Organize['kind']; items: Piece[] }
  | { kind: 'forget'; look: Look }
  | { kind: 'rename'; look: Look }

type Notice = {
  text: () => string
  removed?: Look
  savedId?: string
  addedId?: string
  change?: WardrobeChange
  retry?: boolean
}
const pages = [
  { key: 'lookbook', label: 'nav.lookbook', Icon: BookOpen },
  { key: 'closet', label: 'nav.closet', Icon: Shirt },
  { key: 'saved', label: 'nav.saved', Icon: Bookmark },
  { key: 'calendar', label: 'nav.calendar', Icon: CalendarDays },
] as const

export function App({ session }: { session: Session }) {
  useLanguage()
  const { page, visit } = usePage()
  const [filter, setFilter] = useState(defaultFilter)
  const [archiveMode, setArchiveMode] = useState(false)
  const [selected, select] = useState<Piece[] | null>(null)
  const [overlay, setOverlay] = useState<Overlay | null>(null)
  const [returnTrip, setReturnTrip] = useState<string>()
  const [chosenGuide, setIndex] = useState<number>()
  const [toast, setToast] = useState<Notice | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const main = useRef<HTMLElement>(null)
  const notify = useCallback((text: () => string, action?: Omit<Notice, 'text'>) => {
    setToast({ text, ...action })
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(null), action ? 7000 : 2100)
  }, [])
  useEffect(() => {
    const initial = window.setTimeout(() => {
      const message = reloadNotice()
      if (message && !session.temporary) notify(message)
    }, 0)
    return () => {
      window.clearTimeout(initial)
      window.clearTimeout(timer.current)
    }
  }, [notify, session.temporary])
  const { wardrobe, revision, refresh, committed, writing, write, error, clearError } = useWardrobe(
    session,
    notify,
  )
  useUnloadWarning(
    writing || (session.temporary && !session.damaged && committed !== session.snapshot.wardrobe),
  )
  // Open on a relationship the wearer can see now. Once they pick a
  // particular guide, keep it while they experiment with different pieces.
  const index = useMemo(() => {
    if (chosenGuide !== undefined) return chosenGuide
    const kind = explainPalette(currentPieces(wardrobe), wardrobe.preferences)?.kind
    return kind && kind !== 'mixed' ? guideIndex(kind) : 0
  }, [chosenGuide, wardrobe])
  const calendar = useCalendar(page === 'calendar', wardrobe, write)
  const version = useAppUpdates(
    session.temporary,
    writing ||
      !!selected ||
      calendar.busy ||
      !!calendar.choice ||
      (!!overlay && overlay.kind !== 'manage'),
  )
  const days = wardrobe.calendar
  const language = locale()
  const order = useMemo(
    () => ({
      profile: wardrobe.profile,
      language,
      wears: wearStats({ calendar: days }, calendar.today),
    }),
    [wardrobe.profile, language, days, calendar.today],
  )
  useEffect(() => {
    if (
      (filter.sort === 'personal' && !order.profile) ||
      ((filter.sort === 'least' || filter.sort === 'most') && !order.wears.size)
    )
      setFilter((current) => ({ ...current, sort: 'newest' }))
  }, [filter.sort, order])
  const storedLooks = committed.saved
  const { closet, saved, archived = [], laundry = [] } = wardrobe
  // A second tab can archive a piece while the explanation is open.
  // Retire that sheet so it cannot reappear on a later undo.
  useEffect(() => {
    if (overlay?.kind === 'editorial' && !wardrobe.closet.length) setOverlay(null)
    if (overlay?.kind === 'match' && currentPieces(wardrobe).length < 2) setOverlay(null)
  }, [overlay, wardrobe])
  // A user may keep swiping while the notice is visible. Always name the
  // actual saved snapshot, even if the next outfit is already on screen.
  const justSaved =
    toast?.savedId && storedLooks.find((look) => look.id === toast.savedId && !look.name)
  const justAdded = toast?.addedId && closet.find((piece) => piece.id === toast.addedId)
  const browsingArchive = archiveMode && !!archived.length
  const original = overlay && 'piece' in overlay ? overlay.piece : null
  const conflict =
    original && !closet.some((p) => samePiece(p, original)) ? t('notice.pieceChanged') : ''
  const counts = {
    closet: closet.length,
    saved: storedLooks.filter((item) => !isEarlierLook(item)).length,
  }
  // Whole-batch undo is safe only while its exact write is still current.
  const undo =
    toast?.change?.after === wardrobe
      ? toast.change.before
      : toast?.removed && restoreBookmark(wardrobe, toast.removed)
  // A failed restore must not discard the only remaining copy of a photo.
  // Keep the exact undo until retry, dismissal or a newer wardrobe revision.
  useEffect(() => {
    if (toast?.retry && (!undo || !error)) setToast(null)
  }, [toast, undo, error])
  async function reverseChange() {
    if (!undo || !toast || writing) return
    window.clearTimeout(timer.current)
    const restored = await write(undo, {
      afterCommit: true,
      photos: toast.change?.photos,
      message: () => (toast.change ? t('notice.undone') : t('notice.restored')),
    })
    if (!restored) setToast((active) => (active === toast ? { ...toast, retry: true } : active))
  }
  function openArchive(show: boolean) {
    setArchiveMode(show)
    select(null)
    setFilter(defaultFilter)
    main.current?.scrollTo(0, 0)
  }
  function review(operation: Organize['kind'], items: Piece[]) {
    setOverlay({ kind: 'organize', operation, items })
  }
  function wash(items: Piece[]) {
    setOverlay({ kind: 'laundry', operation: 'wash', items })
  }
  function clean(items: Piece[]) {
    setOverlay({ kind: 'laundry', operation: 'clean', items })
  }
  async function organize(next: Wardrobe, label: () => string) {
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
  function visitDay(date: string) {
    calendar.select(date)
    navigate('calendar')
    requestAnimationFrame(() =>
      main.current
        ?.querySelector<HTMLButtonElement>('.week-strip [aria-pressed="true"]')
        ?.focus({ preventScroll: true }),
    )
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
  function personalize(origin: ColorOrigin | null) {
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
  const action = todayAction(wardrobe, calendar.today)
  function openToday() {
    calendar.select(calendarDay())
    navigate('calendar')
  }
  async function logToday(choice?: TodayChoice) {
    if (writing) return
    // A suspended tab can wake up after midnight before the clock effect runs.
    const date = calendarDay()
    if (date !== calendar.today) return openToday()
    if (
      choice &&
      (overlay?.kind !== 'today' || overlay.base !== wardrobe || overlay.previous.date !== date)
    )
      return
    if (action === 'logged') return openToday()
    if (action === 'review' && !choice) {
      const previous = days?.find((day) => day.date === date)
      const current = currentLook(wardrobe)
      if (previous && current) setOverlay({ kind: 'today', base: wardrobe, previous, current })
      return
    }
    const next = recordToday(wardrobe, date, choice)
    if (next !== wardrobe && (await write(next, { undo: () => t('calendar.logged') })) && choice)
      close()
  }
  function schedule(look: Look) {
    calendar.propose(look)
    navigate('calendar')
  }
  async function applyPlan(next: Wardrobe) {
    if (await write(next)) {
      navigate('lookbook')
      notify(() => t('notice.applied'), { change: { before: wardrobe, after: next } })
    }
  }
  async function tryPairing(idea: Pairing) {
    const next = applyPairing(wardrobe, idea)
    if (next === wardrobe) {
      close()
      notify(() => t('notice.retryPair'))
    } else if (await write(next)) {
      navigate('lookbook')
      notify(() => t('notice.paired'), { change: { before: wardrobe, after: next } })
    }
  }
  async function save(piece: Piece, photos?: Map<string, Blob>, quick = false) {
    const editing = overlay?.kind === 'form' && !!overlay.piece
    const nextWardrobe = putPiece(wardrobe, piece)
    if (
      await write(nextWardrobe, {
        photos,
        undo: editing && nextWardrobe !== wardrobe ? () => t('notice.updated') : undefined,
        message: quick || editing ? undefined : () => t('notice.added'),
      })
    ) {
      if (quick) notify(() => t('notice.saved', { name: piece.name }), { addedId: piece.id })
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
    const pending = laundryInLook(wardrobe, look)
    if (pending.length) return clean(pending)
    const next = wearLook(wardrobe, look)
    if (next !== wardrobe && (await write(next))) {
      navigate('lookbook')
      notify(() => t('notice.ready'))
    }
  }
  async function selectPiece(category: Category, id: string | null) {
    if (wardrobe.outfit[category] === id) return navigate('lookbook')
    const next = wearPiece(wardrobe, category, id)
    if (next !== wardrobe && (await write(next))) navigate('lookbook')
  }
  async function remove() {
    if (overlay?.kind === 'delete') {
      if (await write(removePiece(wardrobe, overlay.piece.id), { undo: () => t('notice.removed') }))
        close()
    }
    if (overlay?.kind === 'forget') {
      if (
        await write(
          { ...wardrobe, saved: saved.filter((item) => item.id !== overlay.look.id) },
          { undo: () => t('notice.forgotten') },
        )
      )
        close()
    }
  }

  return (
    <div className="app" data-page={page} data-refreshing={version.applying}>
      <header className="masthead">
        <button type="button" className="brand" onClick={() => navigate('lookbook')}>
          ATELIER
        </button>
        <div className="header-actions">
          {page === 'lookbook' && (
            <MyColorsLink
              label={t('skin.tone')}
              profile={wardrobe.profile}
              open={() => personalize(null)}
            />
          )}
          <button
            className="icon-button manage-button"
            data-update={version.available}
            aria-description={version.available ? t('updates.available') : undefined}
            type="button"
            aria-label={t('manage.title')}
            title={t('manage.title')}
            onClick={() => setOverlay({ kind: 'manage' })}
          >
            <Settings2 size={20} />
          </button>
          <button
            type="button"
            className="button outline add"
            aria-label={t('piece.add')}
            onClick={() =>
              add(page === 'closet' && filter.category !== 'all' ? filter.category : 'top')
            }
          >
            <Plus size={17} />
            <span className="compact">{t('common.add')}</span>
            <span className="more">{t('piece.add')}</span>
          </button>
        </div>
      </header>
      <nav className="navigation" aria-label={t('nav.main')}>
        {pages.map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            className="nav-link eyebrow"
            onClick={() => navigate(key)}
            aria-current={page === key ? 'page' : undefined}
            aria-label={
              key === 'closet' || key === 'saved' ? `${t(label)} (${counts[key]})` : t(label)
            }
          >
            <Icon size={20} />
            <span>
              {t(label)}
              {(key === 'closet' || key === 'saved') && (
                <span className="nav-count"> ({counts[key]})</span>
              )}
            </span>
          </button>
        ))}
      </nav>
      {session.temporary && (
        <p role="alert" className="storage-warning">
          {session.damaged ? t('storage.damaged') : t('storage.temporary')}
        </p>
      )}
      {!overlay && !toast && !error && <UpdatePrompt version={version} />}
      <main ref={main}>
        {page === 'lookbook' && !closet.length && (
          <FirstPiece
            laundry={laundry.length ? () => clean(laundry) : undefined}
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
              board={() => setOverlay({ kind: 'board' })}
              explain={() => setOverlay({ kind: 'match' })}
              view={view}
            />
            <Lookbook
              today={<TodayButton action={action} busy={writing} press={() => void logToday()} />}
              findShade={findShade}
              explain={overlay?.kind === 'match'}
              plan={() => setOverlay({ kind: 'plan' })}
              board={() => setOverlay({ kind: 'board' })}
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
            laundryCount={laundry.length}
            clean={() => clean(laundry)}
            wash={wash}
            insights={() => setOverlay({ kind: 'insights' })}
            order={order}
            personalize={() => personalize(null)}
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
            editPhotos={(items) => setOverlay({ kind: 'photos', items })}
            transfer={(items) => setOverlay({ kind: 'export', items, archived: browsingArchive })}
          />
        )}
        {page === 'saved' && (
          <Saved
            wardrobe={{ ...wardrobe, saved: storedLooks }}
            schedule={schedule}
            wear={wear}
            board={(saved) => setOverlay({ kind: 'board', saved })}
            rename={(look) => setOverlay({ kind: 'rename', look })}
            forget={(look) => setOverlay({ kind: 'forget', look })}
            explore={() => navigate('lookbook')}
          />
        )}
        {page === 'calendar' && (
          <Calendar
            planWeek={() => setOverlay({ kind: 'week' })}
            packing={() => {
              setOverlay({ kind: 'packing', id: returnTrip })
              setReturnTrip(undefined)
            }}
            wash={wash}
            wardrobe={wardrobe}
            calendar={calendar}
            open={() => navigate('lookbook')}
            wear={wear}
            board={(saved) => setOverlay({ kind: 'board', saved })}
          />
        )}
      </main>
      <div
        className="toast"
        role="status"
        aria-live="polite"
        data-action={!!undo || !!justSaved || !!justAdded}
      >
        {!toast?.retry && toast?.text()}
        {justAdded && (
          <button
            type="button"
            className="eyebrow"
            aria-label={t('piece.editNew')}
            onClick={() => {
              setToast(null)
              setOverlay({ kind: 'form', category: justAdded.category, piece: justAdded })
            }}
          >
            {t('common.edit')}
          </button>
        )}
        {justSaved && (
          <button
            type="button"
            className="eyebrow"
            onClick={() => {
              setToast(null)
              setOverlay({ kind: 'rename', look: justSaved })
            }}
          >
            {t('saved.name')}
          </button>
        )}
        {undo && !toast?.retry && (
          <button
            type="button"
            className="eyebrow"
            disabled={writing}
            onClick={() => void reverseChange()}
          >
            {t('common.undo')}
          </button>
        )}
      </div>
      {error && !overlay && (
        <div role="alert" className="toast error">
          {error}
          {toast?.retry && undo && (
            <button
              type="button"
              className="retry-undo"
              disabled={writing}
              onClick={() => void reverseChange()}
            >
              {t('common.retryUndo')}
            </button>
          )}
          <button
            type="button"
            className="icon-button"
            onClick={clearError}
            aria-label={t('common.dismiss')}
          >
            <X size={17} />
          </button>
        </div>
      )}
      {overlay?.kind === 'board' && (
        <OutfitBoard
          wardrobe={wardrobe}
          saved={overlay.saved}
          apply={applyPlan}
          close={close}
          error={error}
        />
      )}
      {overlay?.kind === 'photos' && (
        <EditPhotos
          pieces={overlay.items}
          wardrobe={wardrobe}
          write={write}
          error={error}
          close={close}
          finish={() => {
            select(null)
            close()
          }}
        />
      )}
      {overlay?.kind === 'export' && (
        <ExportSelection
          wardrobe={wardrobe}
          revision={revision}
          refresh={refresh}
          selected={overlay.items}
          archived={overlay.archived}
          close={close}
          finish={() => {
            close()
            select(null)
            notify(() => t('notice.exported'))
          }}
        />
      )}
      {overlay?.kind === 'week' && (
        <WeekPlanner
          wardrobe={wardrobe}
          date={calendar.date}
          write={write}
          busy={writing}
          error={error}
          close={close}
          visit={visitDay}
        />
      )}
      {overlay?.kind === 'packing' && (
        <Packing
          wardrobe={wardrobe}
          date={calendar.date}
          initialId={overlay.id}
          write={write}
          busy={writing}
          error={error}
          close={close}
          visit={(date, id) => {
            setReturnTrip(id)
            visitDay(date)
          }}
          clean={(items, tripId) =>
            setOverlay({ kind: 'laundry', operation: 'clean', items, tripId })
          }
        />
      )}
      {overlay?.kind === 'laundry' && (
        <Laundry
          wardrobe={wardrobe}
          items={overlay.items}
          operation={overlay.operation}
          error={error}
          commit={async (next, label) => {
            const ok = await organize(next, label)
            if (ok && overlay.tripId) setOverlay({ kind: 'packing', id: overlay.tripId })
            return ok
          }}
          close={() => {
            close()
            if (overlay.tripId) setOverlay({ kind: 'packing', id: overlay.tripId })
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
      {overlay?.kind === 'insights' && (
        <Insights
          clean={(piece) => clean([piece])}
          wardrobe={wardrobe}
          history={order.wears}
          today={calendar.today}
          close={close}
          view={view}
          lookbook={() => navigate('lookbook')}
          visit={(date) => {
            calendar.select(date)
            navigate('calendar')
          }}
          plan={(piece) => setOverlay({ kind: 'plan', piece })}
        />
      )}
      {overlay?.kind === 'manage' && (
        <ManageCloset
          revision={revision}
          version={version}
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
              notify(() => t('notice.imported'), { change: { before: wardrobe, after: next } })
            }
          }}
        />
      )}
      {overlay?.kind === 'editorial' && !!closet.length && (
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
          focus={
            overlay.origin?.kind === 'detail'
              ? overlay.origin.selectedSample
              : overlay.origin?.kind === 'editorial'
                ? overlay.origin.anchor
                : undefined
          }
          wardrobe={wardrobe}
          wear={applyPlan}
          close={() => {
            clearError()
            setOverlay(overlay.origin)
          }}
          error={error}
          save={async (profile, browse) => {
            if (profile === wardrobe.profile || (await write({ ...wardrobe, profile }))) {
              if (browse && profile) {
                select(null)
                setArchiveMode(false)
                setFilter({ ...defaultFilter, sort: 'personal' })
                navigate('closet')
                return
              }
              setOverlay(overlay.origin)
              if (!overlay.origin)
                notify(() => (profile ? t('notice.skinSaved') : t('notice.skinRemoved')))
            }
          }}
        />
      )}
      {overlay?.kind === 'today' && (
        <TodayReview
          previous={overlay.previous}
          current={overlay.current}
          busy={writing}
          stale={overlay.base !== wardrobe || overlay.previous.date !== calendar.today}
          error={error}
          choose={(choice) => void logToday(choice)}
          open={openToday}
          close={close}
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
            if (await write(next, { message: () => t('notice.renamed') })) close()
          }}
        />
      )}
      {overlay?.kind === 'form' && (
        <PieceForm
          profile={wardrobe.profile}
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
        <Dialog title={t('notice.closetChanged')} close={close}>
          <div className="confirm-body">
            <p role="alert">{conflict}</p>
            <button type="button" className="button solid wide" onClick={close}>
              {t('common.ok')}
            </button>
          </div>
        </Dialog>
      )}
      {!conflict && overlay?.kind === 'plan' && (
        <PlanLook
          wardrobe={wardrobe}
          history={order.wears}
          schedule={(look) => {
            calendar.select(firstOpenDay(calendar.today, days))
            schedule(look)
          }}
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
          selectedSample={overlay.selectedSample}
          personalize={(selectedSample) => personalize({ ...overlay, selectedSample })}
          wearHistory={order.wears.get(overlay.piece.id)}
          visitDay={(date) => {
            calendar.select(date)
            navigate('calendar')
          }}
          findShade={findShade}
          piece={overlay.piece}
          wardrobe={wardrobe}
          error={error}
          place={page === 'lookbook' ? 'lookbook' : 'closet'}
          close={close}
          editPhoto={() => setOverlay({ kind: 'photos', items: [overlay.piece] })}
          edit={() =>
            setOverlay({ kind: 'form', category: overlay.piece.category, piece: overlay.piece })
          }
          explore={(anchor) => explore('tonal', anchor)}
          plan={() => setOverlay({ kind: 'plan', piece: overlay.piece })}
          choose={selectPiece}
          addLayer={() => add('outerwear')}
          wash={() => wash([overlay.piece])}
          archive={() => review('archive', [overlay.piece])}
          remove={() => setOverlay({ kind: 'delete', piece: overlay.piece })}
        />
      )}
      {!conflict && (overlay?.kind === 'delete' || overlay?.kind === 'forget') && (
        <Dialog
          title={overlay.kind === 'delete' ? t('remove.piece') : t('remove.look')}
          close={close}
          className="confirm"
        >
          <div className="confirm-body">
            {overlay.kind === 'delete' ? (
              <p>
                {t('remove.fromCloset', { name: overlay.piece.name })}{' '}
                {wardrobe.calendar?.some((day) =>
                  day.look.pieces.some((p) => p.id === overlay.piece.id),
                )
                  ? t('remove.keepCalendar')
                  : saved.some((look) => look.pieces.some((p) => p.id === overlay.piece.id))
                    ? t('remove.keepSaved')
                    : t('remove.undo')}
                {wardrobe.trips?.some((trip) => trip.manual.includes(overlay.piece.id)) && (
                  <> {t('trip.removingPiece')}</>
                )}
              </p>
            ) : (
              <p>{t('remove.fromSaved', { name: lookTitle(overlay.look) })}</p>
            )}
            {error && (
              <p className="problem" role="alert">
                {error}
              </p>
            )}
            <div className="form-end">
              <button type="button" className="button plain" onClick={close}>
                {t('common.cancel')}
              </button>
              <button type="button" className="button solid" onClick={remove}>
                {overlay.kind === 'delete' ? t('remove.confirmPiece') : t('remove.confirmLook')}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  )
}
