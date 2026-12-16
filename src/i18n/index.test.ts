import { afterEach, describe, expect, it } from 'vitest'
import { owned } from '../../tests/wardrobes'
import { matchNotes } from '../domain/advice'
import { dateLabel } from '../domain/calendar'
import { nameForPhoto } from '../domain/capture'
import { skinLabel } from '../domain/draping'
import { fabricPairs } from '../domain/fabricPairs'
import { guides } from '../domain/guides'
import { categoryLabel, pieceCount, term, weatherLabel } from '../domain/labels'
import { bestFit, match } from '../domain/matching'
import { explainPalette } from '../domain/palette'
import { lookSearch, pieceSearch } from '../domain/search'
import type { Piece } from '../domain/types'
import { currentPieces } from '../domain/wardrobe'
import { type Catalog, en, type MessageKey, type Plural } from './en'
import { languageCodes, languages, resolveLanguage, setLanguage, t } from './index'

afterEach(() => setLanguage('en'))

function forms(value: string | Plural) {
  return typeof value === 'string' ? [value] : Object.values(value)
}

const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort()

describe('language catalogs', () => {
  for (const language of languageCodes) {
    it(`includes every message and all named values in ${language}`, () => {
      const catalog: Catalog = languages[language].messages
      expect(Object.keys(catalog).sort()).toEqual(Object.keys(en).sort())
      for (const key of Object.keys(en) as MessageKey[]) {
        const expected = placeholders(forms(en[key])[0])
        if (typeof catalog[key] !== 'string') expect(expected, key).toContain('{count}')
        for (const text of forms(catalog[key])) {
          expect(text.trim(), key).not.toBe('')
          expect(placeholders(text), key).toEqual(expected)
          expect(text.replace(/\{\w+\}/g, ''), key).not.toMatch(/[{}]/)
          expect(text.split('*').length, key).toBeOneOf([1, 3])
        }
      }
    })
  }

  it('honors explicit choices, browser order and regional variants and ignores invalid values', () => {
    expect(resolveLanguage('en', ['zh-CN'])).toBe('en')
    expect(resolveLanguage('zh-CN', ['en-US'])).toBe('zh-CN')
    expect(resolveLanguage(null, ['und', 'zh-Hans-SG', 'en'])).toBe('zh-CN')
    expect(resolveLanguage(null, ['ZH-cn'])).toBe('zh-CN')
    expect(resolveLanguage('missing', ['zh'])).toBe('zh-CN')
    expect(resolveLanguage('__proto__', ['en-AU', 'zh'])).toBe('en')
    expect(resolveLanguage(null, [])).toBe('en')
  })

  it('handles plurals, reordered variables and literal user content', () => {
    expect(pieceCount(1)).toBe('1 piece')
    expect(pieceCount(0)).toBe('0 pieces')
    setLanguage('zh-CN')
    expect(pieceCount(1)).toBe('1 件单品')
    expect(pieceCount(24)).toBe('24 件单品')
    const name = 'My {date} $& <蓝色>'
    expect(t('calendar.replace', { name, date: '12月16日' })).toBe(
      '将替换12月16日的穿搭“My {date} $& <蓝色>”。',
    )
  })
})

describe('localized wardrobe vocabulary', () => {
  it('translates an already ranked fabric pairing without changing the selected piece', () => {
    const wardrobe = {
      ...owned,
      closet: owned.closet.map((p) => (p.id === 'owned-p1' ? { ...p, colors: ['#14305a'] } : p)),
    }
    const [pair] = fabricPairs(wardrobe, '#14305a', 'top', 'quiet')
    const { title, detail } = pair
    expect(detail).toContain('Sand Pleated Trousers')
    setLanguage('zh-CN')
    expect(pair.title).toMatch(/\p{Script=Han}/u)
    expect(pair.detail).toMatch(/\p{Script=Han}/u)
    expect(pair.detail).toContain('Sand Pleated Trousers')
    setLanguage('en')
    expect(pair.title).toBe(title)
    expect(pair.detail).toBe(detail)
  })

  it('refreshes local dates, swatches, and advice without changing scores or outfits', () => {
    const pieces = currentPieces(owned)
    const expected = bestFit(owned.closet, owned)
    const score = match(pieces, owned.preferences)
    const day = '2026-12-16'
    const original = dateLabel(day, 'full')
    setLanguage('zh-CN')
    expect(dateLabel(day, 'month')).toBe('2026年12月')
    expect(dateLabel(day, 'full')).toMatch(/2026年12月16日.*星期三/)
    expect(skinLabel('#f9dfd6')).toBe('极浅 · 偏粉')
    expect(weatherLabel('cool')).toBe('凉爽')
    expect(term('cool')).toBe('冷色')
    expect(categoryLabel('bottom')).toBe('下装')
    expect(matchNotes(pieces, { weather: 'mild', style: 'casual' }).style).toBe(
      '4 件单品中有 3 件符合你偏好的休闲风格。',
    )
    expect(match(pieces, owned.preferences)?.total).toBe(score?.total)
    expect(bestFit(owned.closet, owned)).toEqual(expected)
    for (const guide of guides) {
      expect(t(guide.title)).toMatch(/\p{Script=Han}/u)
      expect(t(guide.text)).toMatch(/\p{Script=Han}/u)
    }
    setLanguage('en')
    expect(dateLabel(day, 'full')).toBe(original)
    expect(skinLabel('#f9dfd6')).toBe('Very light · Rosy')
  })

  it('searches tags, color families and plans while leaving personal names alone', () => {
    const top: Piece = {
      ...owned.closet[2],
      name: 'Studio 42',
      style: 'casual',
      colors: ['#14305a'],
      occasions: ['work'],
    }
    const bottom: Piece = { ...owned.closet[6], name: '亚麻裤', colors: ['#e0622a'] }
    setLanguage('zh-CN')
    expect(nameForPhoto('top', '#14305a', ['藏蓝色上衣'])).toBe('藏蓝色上衣 2')
    expect(pieceSearch('通勤 上衣 蓝色 休闲')(top)).toBe(true)
    expect(pieceSearch('通勤藏蓝色上衣')(top)).toBe(true)
    expect(pieceSearch('通勤橙色上衣')(top)).toBe(false)
    expect(pieceSearch('Studio navy work')(top)).toBe(true)
    expect(pieceSearch('藏蓝色')(bottom)).toBe(false)
    expect(
      lookSearch('秋季 上衣 亚麻裤')({
        id: 'saved',
        name: '秋日',
        pieces: [top, bottom],
        created: 0,
        preferences: { ...owned.preferences, season: 'autumn' },
      }),
    ).toBe(true)
    const detail = explainPalette([top, bottom], owned.preferences)?.detail
    expect(detail).toContain('“Studio 42”中的藏蓝色')
    expect(detail).toContain('亚麻裤')
    expect(top.name).toBe('Studio 42')
    setLanguage('en')
    expect(pieceSearch('Studio 通勤藏蓝色上衣')(top)).toBe(true)
    expect(pieceSearch('亚麻裤')(bottom)).toBe(true)
  })
})
