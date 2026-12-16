import {
  ArrowRight,
  CalendarPlus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LockKeyhole,
  Pin,
  RefreshCcw,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { matchNotes } from '../domain/advice'
import { currentLook, dateLabel, type Wear } from '../domain/calendar'
import {
  categoryLabel,
  labelFor,
  numberTag,
  term,
  weatherLabel,
  weatherName,
} from '../domain/labels'
import { match } from '../domain/matching'
import { canSave } from '../domain/outfit'
import { explainPalette } from '../domain/palette'
import { frameNote, nearFace } from '../domain/personal'
import {
  canCompareBases,
  coverage,
  lessWornOption,
  planConflict,
  planOutfits,
} from '../domain/plan'
import {
  climates,
  type Look,
  occasions,
  type Piece,
  type Preferences,
  seasons,
  styles,
  type Wardrobe,
} from '../domain/types'
import { currentPieces } from '../domain/wardrobe'
import { t } from '../i18n'
import { Dialog } from './Dialog'
import { Dropdown } from './Dropdown'
import { OutfitPalette, PaletteControls } from './OutfitPalette'
import { OutfitType } from './OutfitType'
import { Photo } from './Photo'

interface Props {
  wardrobe: Wardrobe
  anchor?: Piece
  schedule?: (look: Look) => void
  history?: ReadonlyMap<string, Wear>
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
        <p>{t('plan.tone', { name: focus.name, tone: term(focus.tone) })}</p>
      ) : pieces.length > 1 ? (
        <p>{matchNotes(pieces, preferences).color}</p>
      ) : (
        <p>{t('plan.more')}</p>
      )}
      {face && profile && <p>{frameNote(face, profile)}</p>}
      {coverage(pieces, preferences).map(({ tag, matches, untagged, other }) => (
        <p className="plan-coverage" key={tag}>
          <strong>{labelFor(tag)}</strong> {t('plan.tagged', { matches, total: pieces.length })}
          {untagged > 0 && <> · {t('plan.untagged', { count: untagged })}</>}
          {other > 0 && <> · {t('plan.other', { count: other })}</>}
        </p>
      ))}
      {opposite.map((p) => (
        <p className="plan-coverage" key={p.id}>
          {t('plan.check', {
            name: p.name,
            weather: weatherName(p.weather),
            target: weatherName(weather),
          })}
        </p>
      ))}
    </div>
  )
}

function PlanConditions({
  prefs,
  update,
}: {
  prefs: Preferences
  update: (fields: Partial<Preferences>) => void
}) {
  return (
    <div className="plan-conditions">
      <label>
        <select
          aria-label={t('plan.weather')}
          value={prefs.weather}
          onChange={(e) => update({ weather: e.currentTarget.value as Preferences['weather'] })}
        >
          <option value="all">{t('look.anyWeather')}</option>
          {climates.map((value) => (
            <option key={value} value={value}>
              {t('context.weather', { weather: weatherLabel(value) })}
            </option>
          ))}
        </select>
        <ChevronDown size={15} />
      </label>
      <label>
        <select
          aria-label={t('plan.style')}
          value={prefs.style}
          onChange={(e) => update({ style: e.currentTarget.value as Preferences['style'] })}
        >
          <option value="all">{t('plan.allStyles')}</option>
          {styles.map((value) => (
            <option key={value} value={value}>
              {t('context.style', { style: labelFor(value) })}
            </option>
          ))}
        </select>
        <ChevronDown size={15} />
      </label>
    </div>
  )
}

export function PlanLook({
  wardrobe,
  anchor,
  filters,
  close,
  wear,
  error,
  saveColors,
  history,
  schedule,
}: Props) {
  const [prefs, setPrefs] = useState<Preferences>(() => ({ ...wardrobe.preferences, ...filters }))
  const [index, move] = useState(0)
  const [busy, setBusy] = useState(false)
  const [dress, selectDress] = useState<boolean>()
  const looks = useMemo(
    () => planOutfits(wardrobe, prefs, anchor, dress),
    [wardrobe, prefs, anchor, dress],
  )
  const rotation = useMemo(() => lessWornOption(looks, history), [looks, history])
  const current = index < looks.length ? index : 0
  const look = looks[current]
  const pieces = look ? currentPieces(look) : []
  const dated = schedule && canSave(pieces)
  const revisiting = rotation?.index === current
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
      title={t('plan.title')}
      close={() => {
        if (!busy) close()
      }}
      className="plan-sheet"
    >
      {conflict || !look || !pieces.length ? (
        <div className="confirm-body">
          <p role="alert">{conflict || t('plan.empty')}</p>
          <button type="button" className="button solid wide" onClick={close}>
            {t('common.ok')}
          </button>
        </div>
      ) : (
        <div className="plan-body">
          {anchor && (
            <p className="plan-anchor">
              <Pin size={15} />
              <span>
                {t('plan.anchor')} <strong>{anchor.name}</strong>
              </span>
            </p>
          )}
          {canCompareBases(wardrobe, anchor) && (
            <OutfitType
              selection={look}
              change={(next) => {
                selectDress(next)
                move(0)
              }}
            />
          )}
          <PlanConditions prefs={prefs} update={update} />
          {(hasTags || prefs.occasion || prefs.season) && (
            <div className="plan-tags">
              <Dropdown
                title={t('tags.occasion')}
                name="occasion"
                value={prefs.occasion ?? 'any'}
                options={['any', ...occasions] as const}
                change={(occasion) =>
                  update({ occasion: occasion === 'any' ? undefined : occasion })
                }
              />
              <Dropdown
                title={t('tags.season')}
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
                {current === 0
                  ? t('plan.best')
                  : revisiting
                    ? t('plan.rediscover')
                    : t('plan.option', { index: current + 1 })}
                {score && t('plan.score', { score: score.total })}
              </span>
            </div>
            {looks.length > 1 && (
              <div className="plan-pages">
                <button
                  type="button"
                  aria-label={t('plan.previous')}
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
                  aria-label={t('plan.next')}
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
                        <span className="sr-only">
                          {t('plan.locked', { category: categoryLabel(piece.category) })}
                        </span>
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
                <span className="sr-only">{t('plan.replaced')}</span>
                <ArrowRight size={13} /> <strong>{changed.name}</strong>
              </p>
            )}
            {rotation && (current === 0 || revisiting) && (
              <button
                type="button"
                className="rediscover"
                aria-pressed={revisiting}
                onClick={() => move(revisiting ? 0 : rotation.index)}
              >
                <RefreshCcw size={17} />
                <span className="rotation-name">
                  <strong>
                    {revisiting ? t('plan.return') : t('plan.try', { name: rotation.piece.name })}
                  </strong>
                  <small>
                    {rotation.wear
                      ? t('piece.worn', {
                          count: rotation.count,
                          date: dateLabel(rotation.wear.last, 'dated'),
                        })
                      : t('closet.unworn')}
                    {revisiting ? t('plan.for', { name: rotation.piece.name }) : ''}
                  </small>
                </span>
                <ChevronRight size={15} />
              </button>
            )}
            <WhyPlan look={look} pieces={pieces} focus={changed ?? anchor} />
            {saveColors && <p className="hint save-colors-note">{t('plan.saveHint')}</p>}
          </div>
          {error && (
            <p role="alert" className="problem">
              {error}
            </p>
          )}
          <div className="form-end" data-dated={!!dated}>
            <button className="button plain" type="button" disabled={busy} onClick={close}>
              {t('common.cancel')}
            </button>
            {schedule && dated && (
              <button
                className="button outline date-action"
                type="button"
                disabled={busy}
                onClick={() => {
                  const snapshot = currentLook(look)
                  if (snapshot) schedule(snapshot)
                }}
              >
                <CalendarPlus size={15} /> {t('plan.date')}
              </button>
            )}
            <button
              className="button solid"
              type="button"
              disabled={busy}
              onClick={() => void apply()}
            >
              {saveColors ? t('plan.saveUse') : t('plan.use')}
            </button>
          </div>
        </div>
      )}
    </Dialog>
  )
}
