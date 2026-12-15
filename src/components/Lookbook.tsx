import {
  Bookmark,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Cloud,
  CloudSun,
  Hourglass,
  LockKeyhole,
  Shuffle,
  Snowflake,
  Sparkles,
  Sun,
} from 'lucide-react'
import { type CSSProperties, useRef, useState } from 'react'
import type { Lesson } from '../domain/harmony'
import { titleCase } from '../domain/labels'
import { bestFit, match, shuffle } from '../domain/matching'
import { canSave, conflicts, rowsFor } from '../domain/outfit'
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
import type { Write } from '../storage/session'
import { GarmentRow } from './GarmentRow'
import { MatchDetails } from './MatchDetails'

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
            {titleCase(style)}
          </button>
        ))}
      </div>
      <label className="weather eyebrow">
        <WeatherIcon className="sky" size={18} />
        <span>{preferences.weather === 'all' ? 'Any temp' : preferences.weather}</span>
        <ChevronDown size={14} />
        <select
          aria-label="Weather preference"
          value={preferences.weather}
          onChange={(event) =>
            onChange({
              ...preferences,
              weather: event.currentTarget.value as Preferences['weather'],
            })
          }
        >
          <option value="all">Any temperature</option>
          {climates.map((temp) => (
            <option key={temp} value={temp}>
              {titleCase(temp)}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}

interface Props {
  wardrobe: Wardrobe
  explain: boolean
  setExplain: (value: boolean) => void
  personalize: () => void
  findShade: (hex: string) => void
  plan: () => void
  explore: (lesson?: Lesson, anchor?: string) => void
  committed: Wardrobe
  write: Write
  view: (piece: Piece) => void
  add: (category: Category) => void
  notify: (
    message: string,
    action?: { removed?: Wardrobe['saved'][number]; savedId?: string },
  ) => void
}

export function Lookbook({
  wardrobe: latest,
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
        tonal: 'Tonal pairing',
        contrast: 'Light & dark',
        analogous: 'Related hues',
        complementary: 'Opposite hues',
        neutral: 'Neutral base',
        echo: 'Color echo',
        split: 'Split palette',
        triadic: 'Triadic color',
        mixed: 'Color balance',
      }[palette.kind]
    : score?.reason
  const slots = rowsFor(outfit)
  const previous = useRef<typeof outfit | undefined>(undefined)
  const hasDress = closet.some((p) => p.category === 'dress')
  const hasSeparates = closet.some((p) => p.category === 'top' || p.category === 'bottom')
  const switchable = hasDress && (hasSeparates || !outfit.dress)
  const context = planLabel(preferences)
  const planner =
    !!context ||
    (closet.length > 1 &&
      (switchable || closet.some((p) => p.occasions?.length || p.seasons?.length)))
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
      ? 'Saving look'
      : 'Removing look'
    : saved
      ? 'Unsave look'
      : 'Save look'
  function customize(action: 'shuffle' | 'best', prefs = preferences) {
    const state = { ...wardrobe, preferences: prefs }
    const next = action === 'shuffle' ? shuffle(closet, state) : bestFit(closet, state)
    const changed = categories.some((c) => next[c] !== outfit[c])
    if (!changed && prefs === preferences) {
      const fixed = !closet.some(
        (p) =>
          slots.includes(p.category) &&
          (p.category !== 'hat' || outfit.hat !== null) &&
          !locks.includes(p.category) &&
          p.id !== outfit[p.category],
      )
      notify(
        fixed
          ? locks.length
            ? 'Unlock a piece to try another look'
            : 'Add more pieces to try another look'
          : 'Already your best fit',
      )
      return
    }
    const updated = { ...state, outfit: next }
    if (action === 'best' && preferences === prefs) {
      waitForFit(wardrobe)
      void write(updated, { message: 'Best fit selected' }).finally(() => waitForFit(null))
    } else void write(updated)
  }
  function toggleLock(category: Category) {
    const pinned = locks.includes(category)
    const next = pinned ? locks.filter((item) => item !== category) : [...locks, category]
    void write(
      { ...wardrobe, locks: next },
      { message: `${titleCase(category)} ${pinned ? 'unlocked' : 'locked'}` },
    )
  }
  async function toggleSaved() {
    const state = saved
      ? { ...wardrobe, saved: wardrobe.saved.filter((item) => item.id !== saved.id) }
      : saveLook(wardrobe)
    if (!(await write(state))) return
    if (saved) notify('Removed from Saved', { removed: saved })
    else notify('Look saved', { savedId: state.saved[0].id })
  }
  return (
    <div className="builder">
      <h1 className="sr-only">Lookbook</h1>
      <div inert={fitting}>
        <Filters preferences={preferences} onChange={(prefs) => customize('best', prefs)} />
        {(switchable || planner) && (
          <div className="look-context">
            {switchable && (
              <fieldset className="silhouette" aria-label="Outfit type">
                {[false, true].map((dress) => {
                  const active = Boolean(outfit.dress) === dress
                  const blocking = locks.find((slot) => conflicts(slot, dress ? 'dress' : 'top'))
                  const explanation = blocking
                    ? `Unlock your ${blocking} to switch looks`
                    : undefined
                  return (
                    <button
                      className="eyebrow"
                      type="button"
                      key={String(dress)}
                      aria-pressed={active}
                      aria-disabled={!!blocking}
                      aria-description={explanation}
                      title={explanation}
                      onClick={() => (explanation ? notify(explanation) : switchBase(dress))}
                    >
                      {blocking && <LockKeyhole aria-hidden="true" size={12} />}
                      {dress ? 'Dress' : 'Top + Bottom'}
                    </button>
                  )
                })}
              </fieldset>
            )}
            {planner && (
              <button
                type="button"
                className="plan-open eyebrow"
                onClick={plan}
                aria-label={context ? `Plan a look, ${context}` : 'Plan a look'}
              >
                <CalendarDays size={15} /> <span>{context || 'Plan a look'}</span>
                <ChevronRight size={12} />
              </button>
            )}
          </div>
        )}
      </div>
      <div
        className="stack"
        inert={fitting}
        data-dress={!!outfit.dress}
        style={{ '--rows': rows } as CSSProperties}
      >
        {slots.map((category) => (
          <GarmentRow
            key={category}
            category={category}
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
            <span className="sr-only">Explain</span>
            <span className="score-head">
              <span className="percent">{score.total}%</span> <span className="eyebrow">Match</span>
            </span>
            <span className="reason">
              {summary}
              <ChevronRight size={13} />
            </span>
          </button>
        ) : (
          <span className="score-hint">
            {outfit.dress
              ? 'Add shoes or a hat to compare colors.'
              : 'Choose at least two pieces to match.'}
          </span>
        )}
        <div className="actions">
          <button
            type="button"
            className="button outline shuffle"
            aria-label="Shuffle unlocked pieces"
            title="Shuffle"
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
            Best Fit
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
            <span>{updating ? 'Updating…' : confirmed ? 'Saved' : 'Save look'}</span>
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
