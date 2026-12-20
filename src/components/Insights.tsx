import { ArrowUpRight, CalendarDays, ChevronRight, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { dateLabel, type Wear } from '../domain/calendar'
import { type Period, periods, wardrobeInsights } from '../domain/insights'
import { categoryPlural } from '../domain/labels'
import { planConflict } from '../domain/plan'
import { rankCosts } from '../domain/price'
import { everydayPieces } from '../domain/references'
import type { Category, Piece, Wardrobe } from '../domain/types'
import { t } from '../i18n'
import { Dialog } from './Dialog'
import { Photo } from './Photo'
import { CostNote } from './Price'

interface Props {
  wardrobe: Wardrobe
  today: string
  history: ReadonlyMap<string, Wear>
  close: () => void
  clean: (piece: Piece) => void
  view: (piece: Piece) => void
  plan: (piece: Piece) => void
  visit: (date: string) => void
  lookbook: () => void
}

const batch = 12

function coverageLabel(count: number, total: number) {
  if (!count) return '0%'
  const percent = Math.round((100 * count) / total)
  if (!percent) return '<1%'
  if (percent === 100 && count < total) return '>99%'
  return `${percent}%`
}

export function Insights({
  wardrobe,
  today,
  history,
  close,
  view,
  plan,
  visit,
  lookbook,
  clean,
}: Props) {
  const [period, setPeriod] = useState<Period>(30)
  const [category, setCategory] = useState<Category>()
  const [list, setList] = useState<'worn' | 'unworn' | 'costs'>()
  const [limit, setLimit] = useState(batch)
  const report = useMemo(
    () => wardrobeInsights(wardrobe, today, period, history),
    [wardrobe, today, period, history],
  )
  const { byCategory, latest, days, worn, unworn, wears } = report
  const total = worn.length + unworn.length
  const selected = byCategory.find((item) => item.category === category)
  const used = selected?.used ?? worn.length
  const available = selected?.total ?? total
  const laundry = useMemo(() => new Set(wardrobe.laundry?.map((p) => p.id)), [wardrobe.laundry])
  const costs = useMemo(() => rankCosts(everydayPieces(wardrobe), history), [wardrobe, history])
  const selectedCosts = selected ? costs.filter((p) => p.category === selected.category) : costs
  const active =
    (list === 'costs' && !selectedCosts.length ? undefined : list) ??
    (used === available ? 'worn' : 'unworn')
  const items =
    active === 'costs'
      ? selectedCosts
      : selected
        ? report[active].filter((p) => p.category === selected.category)
        : report[active]
  function filter(next?: Category) {
    setCategory(next)
    setList(undefined)
    setLimit(batch)
  }

  return (
    <Dialog title={t('insights.title')} className="insight-sheet" close={close}>
      <div className="insights">
        <fieldset className="insight-period" aria-label={t('insights.period')}>
          {periods.map((value) => (
            <button
              type="button"
              key={value}
              aria-pressed={period === value}
              onClick={() => {
                setPeriod(value)
                setLimit(batch)
              }}
            >
              {value === 'all' ? t('insights.all') : t('insights.range', { count: value })}
            </button>
          ))}
        </fieldset>
        <div className="insight-summary" role="status">
          <span className="insight-percent">{coverageLabel(worn.length, total)}</span>
          <div>
            <p className="eyebrow">{t('insights.coverage')}</p>
            <p>{t('insights.used', { count: worn.length, total })}</p>
            {latest && (
              <button
                type="button"
                className="insight-latest"
                title={t('insights.visit', { date: dateLabel(latest, 'dated') })}
                onClick={() => visit(latest)}
              >
                <CalendarDays size={15} />
                {t('insights.days', { count: days })}
                <span className="sr-only">
                  {t('insights.visit', { date: dateLabel(latest, 'dated') })}
                </span>
                <span aria-hidden="true">· {dateLabel(latest)}</span>
                <ChevronRight size={14} />
              </button>
            )}
          </div>
        </div>
        {!days && (
          <div className="insight-start">
            <p className="hint">{t('insights.empty')}</p>
            <button type="button" className="button outline wide" onClick={lookbook}>
              {t('insights.open')} <ArrowUpRight size={16} />
            </button>
          </div>
        )}
        {days > 0 && <p className="hint">{t('insights.scope')}</p>}
        {!!total && (
          <>
            <fieldset className="insight-breakdown" aria-label={t('insights.categories')}>
              {byCategory.map((item) => {
                const current = selected === item
                return (
                  <button
                    type="button"
                    key={item.category}
                    data-category={item.category}
                    aria-pressed={current}
                    onClick={() => filter(current ? undefined : item.category)}
                  >
                    <span>{categoryPlural(item.category)}</span>
                    <span>
                      {item.used} / {item.total}
                    </span>
                    <span className="insight-track" aria-hidden="true">
                      <span style={{ width: `${(100 * item.used) / item.total}%` }} />
                    </span>
                  </button>
                )
              })}
            </fieldset>
            {selected && (
              <button type="button" className="insight-clear" onClick={() => filter()}>
                {t('insights.clear', { category: categoryPlural(selected.category) })}
                <X size={15} />
              </button>
            )}
            <fieldset className="insight-tabs" aria-label={t('insights.pieces')}>
              {(['unworn', 'worn'] as const).map((kind) => (
                <button
                  type="button"
                  key={kind}
                  aria-pressed={active === kind}
                  onClick={() => {
                    setList(kind)
                    setLimit(batch)
                  }}
                >
                  {kind === 'unworn'
                    ? t('insights.rediscover', { count: available - used })
                    : t('insights.most', { count: used })}
                </button>
              ))}
              {!!selectedCosts.length && (
                <button
                  type="button"
                  aria-pressed={active === 'costs'}
                  onClick={() => {
                    setList('costs')
                    setLimit(batch)
                  }}
                >
                  {t('price.costs', { count: selectedCosts.length })}
                </button>
              )}
            </fieldset>
            <p className="hint insight-caption" role="status">
              {active === 'costs'
                ? t('price.compare')
                : active === 'worn'
                  ? items.length
                    ? t('insights.frequent')
                    : t('insights.noneWorn')
                  : items.length
                    ? t('insights.forgotten')
                    : t('insights.allWorn')}
            </p>
            <ul className="insight-list">
              {items.slice(0, limit).map((piece) => {
                const pending = laundry.has(piece.id)
                const recent = wears.get(piece.id)
                const last = history.get(piece.id)?.last
                return (
                  <li key={piece.id} className="insight-piece">
                    <button
                      type="button"
                      className="insight-detail"
                      onClick={() => (pending ? clean(piece) : view(piece))}
                    >
                      <span className="insight-thumb" aria-hidden="true">
                        <Photo lazy piece={piece} />
                      </span>
                      <span>
                        <span className="insight-name">{piece.name}</span>
                        {pending && <span className="laundry-badge">{t('laundry.pending')}</span>}
                        <span className="insight-history">
                          {active === 'costs' && piece.price ? (
                            <CostNote
                              price={piece.price}
                              count={history.get(piece.id)?.count ?? 0}
                            />
                          ) : recent ? (
                            t('count.worn', { count: recent.count }) +
                            ' · ' +
                            dateLabel(recent.last)
                          ) : last ? (
                            t('insights.last', { date: dateLabel(last, 'dated') })
                          ) : (
                            t('closet.unworn')
                          )}
                        </span>
                      </span>
                    </button>
                    {!pending && wardrobe.closet.length > 1 && !planConflict(wardrobe, piece) && (
                      <button
                        type="button"
                        className="insight-plan"
                        aria-label={t('insights.planWith', { name: piece.name })}
                        onClick={() => plan(piece)}
                      >
                        {t('insights.plan')} <ArrowUpRight size={16} />
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
            {items.length > limit && (
              <button
                type="button"
                className="button outline wide"
                onClick={() => setLimit(limit + batch)}
              >
                {t('closet.more', { shown: limit, total: items.length })}
              </button>
            )}
          </>
        )}
      </div>
    </Dialog>
  )
}
