import { ChevronDown } from 'lucide-react'
import { useId } from 'react'
import {
  type Currency,
  costPerWear,
  currencies,
  editAmount,
  formatMoney,
  type Price,
  wholeUnits,
} from '../domain/price'
import type { Piece } from '../domain/types'
import { locale, t } from '../i18n'

interface Draft {
  amount: string
  currency: Currency
}

export function priceDraft(piece: Piece | undefined, existing: Piece[]): Draft {
  return {
    amount: editAmount(piece?.price),
    currency:
      piece?.price?.currency ??
      existing.find((item) => item.price)?.price?.currency ??
      (locale().startsWith('zh') ? 'CNY' : 'USD'),
  }
}

interface EditorProps {
  input: Draft
  price: Price | undefined | null
  change: (value: Draft) => void
}

export function PriceEditor({ input, price, change }: EditorProps) {
  const hint = useId()
  const whole = wholeUnits(input.currency)
  return (
    <details className="piece-tags price-editor full">
      <summary>
        <span>{t('price.optional')}</span>
        <ChevronDown size={18} />
        {price && <span className="hint">{formatMoney(price)}</span>}
        {price === null && <span className="hint problem">{t('price.fix')}</span>}
      </summary>
      <div className="price-fields">
        <label className="field">
          <span className="eyebrow">{t('price.currency')}</span>
          <span className="select-wrap">
            <select
              name="currency"
              value={input.currency}
              onChange={(e) => change({ ...input, currency: e.currentTarget.value as Currency })}
            >
              {currencies.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
            <ChevronDown size={16} />
          </span>
        </label>
        <label className="field">
          <span className="eyebrow">{t('price.amount')}</span>
          <input
            name="amount"
            inputMode={whole ? 'numeric' : 'decimal'}
            value={input.amount}
            aria-invalid={price === null}
            aria-describedby={hint}
            autoComplete="off"
            onChange={(e) => change({ ...input, amount: e.currentTarget.value })}
          />
        </label>
      </div>
      <div id={hint} className="price-help">
        {price === null && (
          <p role="alert" className="problem">
            {t(whole ? 'price.integer' : 'price.decimal', { currency: input.currency })}
          </p>
        )}
        <p className="hint">{t('price.hint')}</p>
      </div>
    </details>
  )
}

export function PieceCost({ price, count }: { price: Price; count: number }) {
  const cost = costPerWear(price, count)
  return (
    <dl className="piece-cost">
      <div>
        <dt className="eyebrow">{t('price.purchase')}</dt>
        <dd>{formatMoney(price)}</dd>
      </div>
      <div>
        <dt className="eyebrow">{t('price.perWear')}</dt>
        <dd>{cost ?? <span className="hint">{t('price.awaiting')}</span>}</dd>
      </div>
    </dl>
  )
}

export function CostNote({ price, count }: { price: Price; count: number }) {
  const cost = costPerWear(price, count)
  return (
    <>
      {cost && <span className="cost-each">{t('price.each', { cost })}</span>}
      {formatMoney(price)} · {count ? t('count.worn', { count }) : t('closet.unworn')}
    </>
  )
}
