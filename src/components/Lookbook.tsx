import {
  Bookmark,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Cloud,
  CloudSun,
  Hourglass,
  PanelsTopLeft,
  Shuffle,
  Snowflake,
  Sparkles,
  Sun,
} from 'lucide-react'
import { type CSSProperties, type ReactNode, useRef, useState } from 'react'
import type { Lesson } from '../domain/harmony'
import { labelFor, weatherLabel, weatherName } from '../domain/labels'
import { bestFit, match, shuffle } from '../domain/matching'
import { canSave, optionalRow, rowsFor } from '../domain/outfit'
import { explainPalette } from '../domain/palette'
import { planLabel } from '../domain/plan'
import {
  type Category,
  categories,
  climates,
  type Piece,
  type Preferences,
  styles,
  type Wardrobe,
} from '../domain/types'
import { changeBase, currentPieces, savedLook, saveLook, shift } from '../domain/wardrobe'
import { t } from '../i18n'
import type { Write } from '../storage/session'
import { GarmentRow } from './GarmentRow'
import { MatchDetails } from './MatchDetails'
import { OutfitType } from './OutfitType'

const weatherIcons = { all: CloudSun, warm: Sun, mild: Cloud, cool: Snowflake }

function Filters({
  preferences,
  onChange,
}: {
  preferences: Preferences
  onChange: (prefs: Preferences) => void
}) {
  const WeatherIcon = weatherIcons[preferences.weather]
  return (
    <div className="filters">
      <div className="tabs">
        {(['all', ...styles] as const).map((style) => (
          <button
            type="button"
            key={style}
            className="text-tab eyebrow"
            aria-pressed={style === preferences.style}
            onClick={() => onChange({ ...preferences, style })}
          >
            {labelFor(style)}
          </button>
        ))}
      </div>
      <label className="weather eyebrow">
        <WeatherIcon className="sky" size={18} />
        <span>
          {preferences.weather === 'all' ? t('look.anyTemp') : weatherName(preferences.weather)}
        </span>
        <ChevronDown size={14} />
        <select
          aria-label={t('look.weather')}
          value={preferences.weather}
          onChange={(event) =>
            onChange({
              ...preferences,
              weather: event.currentTarget.value as Preferences['weather'],
            })
          }
        >
          <option value="all">{t('look.anyWeather')}</option>
          {climates.map((temp) => (
            <option key={temp} value={temp}>
              {weatherLabel(temp)}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}

interface Props {
  today: ReactNode
  wardrobe: Wardrobe
  explain: boolean
  setExplain: (value: boolean) => void
  personalize: () => void
  findShade: (hex: string) => void
  plan: () => void
  board: () => void
  explore: (lesson?: Lesson, anchor?: string) => void
  committed: Wardrobe
  write: Write
  view: (piece: Piece) => void
  add: (category: Category) => void
  notify: (
    message: () => string,
    action?: { removed?: Wardrobe['saved'][number]; savedId?: string },
  ) => void
}

export function Lookbook({
  wardrobe: latest,
  today,
  committed,
  write,
  view,
  add,
  notify,
  explore,
  explain,
  setExplain,
  personalize,
  findShade,
  plan,
  board,
}: Props) {
  // Gestures stay optimistic. An explicit Best Fit is a finished result:
  // keep the previous look on screen until the transaction completes.
  const [beforeFit, waitForFit] = useState<Wardrobe | null>(null)
  const wardrobe = beforeFit ?? latest
  const fitting = beforeFit !== null
  const { closet, outfit, preferences, locks } = wardrobe
  const pieces = currentPieces(wardrobe)
  const score = match(pieces, preferences, wardrobe.profile)
  const palette = explainPalette(pieces, preferences)
  const summary = palette
    ? {
        tonal: t('look.tonal'),
        contrast: t('look.value'),
        analogous: t('look.related'),
        complementary: t('look.opposite'),
        neutral: t('look.neutral'),
        echo: t('look.echo'),
        split: t('look.split'),
        triadic: t('guide.triadic'),
        mixed: t('look.balance'),
      }[palette.kind]
    : score?.reason
  const hasLayer = closet.some((p) => p.category === 'outerwear')
  const slots = rowsFor(outfit, hasLayer)
  const previous = useRef<typeof outfit | undefined>(undefined)
  const hasDress = closet.some((p) => p.category === 'dress')
  const hasSeparates = closet.some((p) => p.category === 'top' || p.category === 'bottom')
  const switchable = hasDress && (hasSeparates || !outfit.dress)
  const context = planLabel(preferences)
  const planner = !!context || closet.length > 1
  const preview = canSave(pieces)
  function switchBase(dress: boolean) {
    const next = changeBase(wardrobe, dress, undefined, previous.current)
    if (next === wardrobe) return
    previous.current = outfit
    void write(next)
  }
  const rows = slots
    .map((category) =>
      category === 'dress'
        ? 'minmax(0, 2fr)'
        : outfit[category]
          ? 'minmax(0, 1fr)'
          : 'clamp(48px, 7dvh, 78px)',
    )
    .join(' ')
  const saved = savedLook(wardrobe)
  const confirmed =
    committed.saved === wardrobe.saved ? saved : savedLook({ ...wardrobe, saved: committed.saved })
  const updating = confirmed?.id !== saved?.id
  const bookmark = updating
    ? saved
      ? t('look.saving')
      : t('look.removing')
    : saved
      ? t('look.unsave')
      : t('look.save')
  function customize(action: 'shuffle' | 'best', prefs = preferences) {
    const state = { ...wardrobe, preferences: prefs }
    const next = action === 'shuffle' ? shuffle(closet, state) : bestFit(closet, state)
    const changed = categories.some((c) => next[c] !== outfit[c])
    if (!changed && prefs === preferences) {
      const fixed = !closet.some(
        (p) =>
          slots.includes(p.category) &&
          (!optionalRow(p.category) || outfit[p.category] !== null) &&
          !locks.includes(p.category) &&
          p.id !== outfit[p.category],
      )
      notify(() => (fixed ? (locks.length ? t('look.unlock') : t('look.add')) : t('look.already')))
      return
    }
    const updated = { ...state, outfit: next }
    if (action === 'best' && preferences === prefs) {
      waitForFit(wardrobe)
      void write(updated, { message: () => t('look.selected') }).finally(() => waitForFit(null))
    } else void write(updated)
  }
  function toggleLock(category: Category) {
    const pinned = locks.includes(category)
    const next = pinned ? locks.filter((item) => item !== category) : [...locks, category]
    void write(
      { ...wardrobe, locks: next },
      {
        message: () =>
          t(pinned ? 'look.unlocked' : 'look.locked', { category: labelFor(category) }),
      },
    )
  }
  async function toggleSaved() {
    const state = saved
      ? { ...wardrobe, saved: wardrobe.saved.filter((item) => item.id !== saved.id) }
      : saveLook(wardrobe)
    if (!(await write(state))) return
    if (saved) notify(() => t('look.removed'), { removed: saved })
    else notify(() => t('look.saved'), { savedId: state.saved[0].id })
  }
  return (
    <div className="builder">
      <h1 className="sr-only">{t('nav.lookbook')}</h1>
      <div inert={fitting}>
        <Filters preferences={preferences} onChange={(prefs) => customize('best', prefs)} />
        <div className="look-context" data-guides-only={!switchable && !planner && !preview}>
          {switchable && <OutfitType selection={wardrobe} change={switchBase} notify={notify} />}
          <button
            type="button"
            className="open-edit eyebrow"
            aria-label={t('guide.open')}
            onClick={() => explore()}
          >
            <span className="palette-icon" aria-hidden="true" />
            <span>{t('guide.title')}</span>
          </button>
          {preview && (
            <button
              type="button"
              className="board-open eyebrow"
              aria-label={t('look.preview')}
              onClick={board}
            >
              <PanelsTopLeft size={16} />
              <span>{t('common.preview')}</span>
            </button>
          )}
          {planner && (
            <button
              type="button"
              className="plan-open eyebrow"
              onClick={plan}
              aria-label={context ? t('plan.withContext', { context }) : t('plan.title')}
            >
              <CalendarDays size={15} />{' '}
              <span className="today-full">{context || t('plan.title')}</span>
              <span className="today-short">{t('today.planShort')}</span>
              <ChevronRight size={12} />
            </button>
          )}
          {today}
        </div>
      </div>
      <div
        className="stack"
        inert={fitting}
        data-dress={!!outfit.dress}
        data-layer={hasLayer}
        style={{ '--rows': rows } as CSSProperties}
      >
        {slots.map((category) => (
          <GarmentRow
            key={category}
            category={category}
            profile={wardrobe.profile}
            pool={closet.filter((piece) => piece.category === category)}
            selected={outfit[category]}
            locked={locks.includes(category)}
            lockPending={locks.includes(category) !== committed.locks.includes(category)}
            lock={() => toggleLock(category)}
            turn={(direction) => void write(shift(wardrobe, category, direction))}
            view={view}
            add={() => add(category)}
          />
        ))}
      </div>
      <div className="command-bar">
        {score ? (
          <button
            type="button"
            className="score"
            disabled={fitting}
            onClick={() => setExplain(true)}
          >
            <span className="sr-only">{t('look.explain')}</span>
            <span className="score-head">
              <span className="percent">{score.total}%</span>{' '}
              <span className="eyebrow">{t('look.match')}</span>
            </span>
            <span className="reason">
              {summary}
              <ChevronRight size={13} />
            </span>
          </button>
        ) : (
          <span className="score-hint">
            {outfit.dress ? t('look.dressHint') : t('look.matchHint')}
          </span>
        )}
        <div className="actions">
          <button
            type="button"
            className="button outline shuffle"
            aria-label={t('look.shuffleUnlocked')}
            title={t('look.shuffle')}
            disabled={!closet.length || fitting}
            onClick={() => customize('shuffle')}
          >
            <Shuffle size={19} />
          </button>
          <button
            type="button"
            className="button solid best"
            disabled={!closet.length}
            aria-busy={fitting}
            aria-disabled={fitting || !closet.length}
            onClick={() => {
              if (!fitting) customize('best')
            }}
          >
            {fitting ? <Hourglass size={17} /> : <Sparkles size={17} />}
            {t('look.best')}
          </button>
          <button
            type="button"
            className="button outline bookmark"
            disabled={!canSave(pieces) || updating || fitting}
            onClick={toggleSaved}
            title={bookmark}
            aria-label={bookmark}
            aria-busy={updating}
            aria-pressed={!!confirmed}
          >
            <Bookmark size={19} fill={confirmed ? 'currentColor' : 'none'} />
            <span>
              {updating ? t('common.updating') : confirmed ? t('nav.bookmarked') : t('look.save')}
            </span>
          </button>
        </div>
      </div>
      {explain && score && (
        <MatchDetails
          plan={plan}
          personalize={personalize}
          findShade={findShade}
          explore={(kind, anchor) => {
            setExplain(false)
            explore(kind, anchor)
          }}
          score={score}
          prefer={(palette) =>
            void write({ ...wardrobe, preferences: { ...preferences, palette } })
          }
          wardrobe={wardrobe}
          close={() => setExplain(false)}
          swap={(piece) => {
            setExplain(false)
            void write({ ...wardrobe, outfit: { ...outfit, [piece.category]: piece.id } })
          }}
        />
      )}
    </div>
  )
}
