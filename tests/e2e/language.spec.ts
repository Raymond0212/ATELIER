import { readFile } from 'node:fs/promises'
import { expect, type Page, test } from '@playwright/test'
import { strFromU8, unzipSync } from 'fflate'
import { saveLook } from '../../src/domain/wardrobe'
import { owned, prototype } from '../wardrobes'
import { seed } from './fixtures'

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })
const tap = (page: Page, name: string | RegExp) => button(page, name).click()
const picker = (page: Page) => page.getByRole('combobox', { name: /^(语言|Language)$/ })

async function manifest(page: Page) {
  return page.evaluate(async () => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
    if (!link) throw new Error('Missing app manifest')
    return (await fetch(link.href)).json()
  })
}

test('switch in place, search personal pieces, and reopen both languages offline', async ({
  page,
  context,
}) => {
  const name = 'Studio {name} · 秋'
  await seed(page, {
    ...owned,
    closet: owned.closet.map((piece) =>
      piece.id === 'owned-c1'
        ? { ...piece, name, colors: ['#14305a'], occasions: ['work'] }
        : piece,
    ),
  })
  await page.goto('/#closet')
  await tap(page, 'Manage closet')
  await expect(picker(page)).toHaveValue('system')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await picker(page).selectOption('zh-CN')
  await expect(page.getByRole('dialog', { name: '管理衣橱' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
  await expect(page).toHaveTitle('ATELIER — 私人穿搭手册')
  await expect(picker(page)).toHaveValue('zh-CN')
  expect(await manifest(page)).toMatchObject({ lang: 'zh-CN', name: 'ATELIER — 私人穿搭手册' })
  await tap(page, '关闭')
  await page.getByLabel('搜索衣橱').fill('通勤藏蓝色上衣')
  await expect(page.getByText(name, { exact: true })).toBeVisible()
  await expect(page.getByText('Crisp White Oxford', { exact: true })).toHaveCount(0)
  await page.reload()
  await tap(page, '管理衣橱')
  await expect(picker(page)).toHaveValue('zh-CN')
  await picker(page).selectOption('en')
  await expect(page.getByRole('dialog', { name: 'Manage closet' })).toBeVisible()
  expect(await manifest(page)).toMatchObject({ lang: 'en' })
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(button(page, /^Closet \(/)).toHaveAttribute('aria-current', 'page')
  await expect(page.getByText(name, { exact: true })).toBeVisible()
})

test('a denied preference store still allows switching without losing the current wardrobe', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Storage denied', 'SecurityError')
      },
    })
  })
  await seed(page)
  await page.goto('/')
  await tap(page, 'Manage closet')
  await picker(page).selectOption('zh-CN')
  await expect(page.getByText(/无法保存语言偏好/)).toBeVisible()
  await tap(page, '关闭')
  await expect(button(page, '查看“Olive Twill Overshirt”')).toBeVisible()
})

test.describe('Chinese browser', () => {
  test.use({ locale: 'zh-SG' })

  test('the saved language overrides the browser until system mode is restored', async ({
    page,
  }) => {
    await page.goto('/')
    await tap(page, '管理衣橱')
    await expect(picker(page)).toHaveValue('system')
    await picker(page).selectOption('en')
    await page.reload()
    await tap(page, 'Manage closet')
    await expect(picker(page)).toHaveValue('en')
    await picker(page).selectOption('system')
    await expect(picker(page)).toHaveValue('system')
    await tap(page, '关闭')
    await expect(button(page, '无需照片，手动添加')).toBeVisible()
    await page.reload()
    await expect(button(page, '管理衣橱')).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem('atelier:language'))).toBeNull()
  })

  test('a dress saved, bookmarked and planned in Chinese restores in English', async ({
    page,
    browser,
  }) => {
    await page.clock.setFixedTime(new Date(2026, 11, 15, 13, 20))
    await page.goto('/')
    await tap(page, '无需照片，手动添加')
    await page.getByLabel('类别').selectOption('dress')
    await tap(page, '藏蓝色')
    await tap(page, '保存单品')
    await expect(button(page, '查看“藏蓝色连衣裙”')).toBeVisible()
    await tap(page, '收藏穿搭')
    await expect(button(page, '收藏 (1)')).toBeVisible()
    await tap(page, '日历')
    await tap(page, '今天穿了这套')
    await page.getByLabel('选择日期').fill('2026-12-16')
    await tap(page, '计划星期三穿')
    await expect(button(page, /2026年12月，星期三 16日.*计划穿/)).toBeVisible()
    await tap(page, '管理衣橱')
    const pending = page.waitForEvent('download')
    await tap(page, '下载备份')
    const archive = await readFile(await (await pending).path())
    const zip = unzipSync(archive)
    const { wardrobe } = JSON.parse(strFromU8(zip['wardrobe.json']))
    expect(wardrobe.closet).toMatchObject([{ category: 'dress', name: '藏蓝色连衣裙' }])
    expect(wardrobe.preferences).toMatchObject({ weather: 'all', style: 'all' })
    expect(wardrobe.calendar).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ date: '2026-12-16', status: 'planned' }),
        expect.objectContaining({ date: '2026-12-15', status: 'worn' }),
      ]),
    )
    expect(wardrobe).not.toHaveProperty('language')
    await picker(page).selectOption('en')
    await tap(page, 'Close')
    await tap(page, 'Lookbook')
    await expect(button(page, 'View 藏蓝色连衣裙')).toBeVisible()

    const fresh = await browser.newPage({ locale: 'en-US' })
    try {
      await fresh.goto(page.url())
      await tap(fresh, 'Manage closet')
      await fresh.getByLabel('Restore backup').setInputFiles({
        name: 'wardrobe.zip',
        mimeType: 'application/zip',
        buffer: archive,
      })
      await expect(fresh.getByRole('dialog')).toContainText('2 calendar days')
      await tap(fresh, 'Replace wardrobe')
      await expect(fresh.getByRole('dialog')).toHaveCount(0)
      await fresh.reload()
      await expect(fresh.locator('html')).toHaveAttribute('lang', 'en')
      await expect(button(fresh, 'View 藏蓝色连衣裙')).toBeVisible()
      await expect(button(fresh, 'Saved (1)')).toBeVisible()
    } finally {
      await fresh.close()
    }
  })

  test('photo review and keyboard crop work with localized controls', async ({ page }) => {
    await page.goto('/')
    await tap(page, '添加单品')
    await page.getByRole('dialog').getByLabel('单品照片').setInputFiles('public/garments/c1.jpg')
    await expect(page.getByRole('dialog', { name: '检查照片' })).toBeVisible()
    await tap(page, '裁剪')
    await button(page, '调整裁剪框左上角').press('ArrowRight')
    await tap(page, '应用裁剪')
    await tap(page, '快速保存为上衣')
    await expect(button(page, '衣橱 (1)')).toBeVisible()
  })

  test('styling guides and the outfit board use Chinese copy at a narrow width', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await seed(page)
    await page.goto('/')
    await tap(page, /^(阅读配色指南|打开配色指南)$/)
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByLabel('穿搭指南')).toBeVisible()
    for (let i = 0; i < 8; i++) {
      await expect(dialog.locator('h2').first()).toHaveText(/\p{Script=Han}/u)
      await expect(dialog).not.toContainText(
        /\b(analogous|complementary|contrast|pairing|pieces)\b/i,
      )
      await tap(page, '下一篇指南')
    }
    await tap(page, '关闭')
    await tap(page, '预览穿搭')
    await expect(dialog).toHaveAccessibleName('穿搭拼图')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  })

  test('recovery still appears in Chinese when the app script cannot start', async ({ page }) => {
    await page.route('**/assets/index-*.js', (route) => route.abort())
    await page.goto('/')
    await expect(page).toHaveTitle('ATELIER — 私人穿搭手册')
    await expect(page.getByRole('link', { name: '重新加载 ATELIER' })).toBeVisible({
      timeout: 6000,
    })
    await expect(page.getByRole('link', { name: /Reload ATELIER/ })).toHaveCount(0)
  })
})

test('in-flight Undo and backup errors follow the language without resetting the transaction', async ({
  page,
}) => {
  await seed(page)
  await page.goto('/')
  await tap(page, 'Calendar')
  await tap(page, 'Wore today')
  await expect(button(page, 'Undo')).toBeVisible()
  await tap(page, 'Manage closet')
  await picker(page).selectOption('zh-CN')
  await tap(page, '关闭')
  await expect(page.getByText('已记下这次穿搭')).toBeVisible()
  await tap(page, '撤销')
  await expect(button(page, '今天穿了这套')).toBeVisible()
  await tap(page, '管理衣橱')
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('恢复备份').setInputFiles({
    name: 'broken.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from('invalid'),
  })
  await expect(dialog.getByRole('alert')).toContainText('备份不完整或无法读取')
  await picker(page).selectOption('en')
  await expect(dialog.getByRole('alert')).toContainText('This backup is incomplete or unreadable')
})

test.describe('JavaScript disabled', () => {
  test.use({ javaScriptEnabled: false })
  test('the opening screen includes understandable setup instructions', async ({ page }) => {
    await page.goto('/')
    const chinese = page.locator('noscript p[lang="zh-CN"]')
    const english = page.locator('noscript p[lang="en"]')
    await expect(chinese).toHaveText('请启用 JavaScript 以使用 ATELIER 衣橱。')
    await expect(english).toHaveText('Enable JavaScript to use your ATELIER wardrobe.')
    await expect(chinese).toBeInViewport()
    await expect(english).toBeInViewport()
  })
})

test('PNG exports draw Chinese descriptions and keep user data off the color card', async ({
  page,
}) => {
  const personalName = '不要导出这个名字'
  await seed(page, {
    ...owned,
    profile: { swatch: '#d8ab90', effect: 'soft', warmth: 'cool' },
    closet: owned.closet.map((piece) =>
      piece.id === 'owned-c1'
        ? { ...piece, photo: null, colors: ['#14305a'], name: personalName }
        : piece,
    ),
  })
  await page.goto('/')
  await tap(page, 'Manage closet')
  await picker(page).selectOption('zh-CN')
  await tap(page, '关闭')
  await page.evaluate(() => {
    const original = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (...args) {
      document.documentElement.dataset.drawn = `${document.documentElement.dataset.drawn ?? ''}${args[0]}\n`
      original.apply(this, args)
    }
  })
  async function exportLabels(action: string) {
    const pending = page.waitForEvent('download')
    await tap(page, action)
    const download = await pending
    expect(download.suggestedFilename()).toMatch(/\.png$/)
    // The board is drawn when the preview opens. The color card is drawn on download.
    return page.evaluate(() => {
      const text = document.documentElement.dataset.drawn
      document.documentElement.dataset.drawn = ''
      return text
    })
  }
  await tap(page, '预览穿搭')
  const board = await exportLabels('下载图片')
  expect(board).toContain('4 件单品')
  expect(board).toContain('上衣')
  await tap(page, '关闭')
  await tap(page, '肤色')
  await tap(page, '色卡')
  const card = await exportLabels('下载色卡')
  expect(card).toContain('我的色卡')
  expect(card).toContain('藏蓝色')
  expect(card).toContain('在自然光下')
  expect(card).not.toContain(personalName)
  expect(card).not.toMatch(/d8ab90|closet|contrast|navy/i)
})

test('another tab can switch language while an unsaved name and category stay in place', async ({
  page,
  context,
}) => {
  const name = '西装 · A {count}'
  await page.goto('/')
  await tap(page, 'Add without a photo')
  await page.getByLabel('Piece name').fill(name)
  await page.getByLabel('Category').selectOption('dress')
  const settings = await context.newPage()
  await settings.goto('/')
  await tap(settings, 'Manage closet')
  await picker(settings).selectOption('zh-CN')
  await expect(page.getByLabel('单品名称')).toHaveValue(name)
  await expect(page.getByLabel('类别')).toHaveValue('dress')
  await picker(settings).selectOption('system')
  await expect(page.getByLabel('Piece name')).toHaveValue(name)
  await expect(page.getByLabel('Category')).toHaveValue('dress')
  await settings.close()
  await tap(page, 'Save piece')
  await expect(button(page, `View ${name}`)).toBeVisible()
})

test('only system mode follows browser language changes', async ({ page }) => {
  async function languages(tags: string[]) {
    await page.evaluate((list) => {
      Object.defineProperty(navigator, 'languages', { value: list, configurable: true })
      window.dispatchEvent(new Event('languagechange'))
    }, tags)
  }
  await page.goto('/')
  await tap(page, 'Manage closet')
  await languages(['und', 'zh-Hans', 'en-US'])
  await expect(page.getByRole('dialog', { name: '管理衣橱' })).toBeVisible()
  await picker(page).selectOption('zh-CN')
  await languages(['en-GB'])
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
  await picker(page).selectOption('system')
  await expect(page.getByRole('dialog', { name: 'Manage closet' })).toBeVisible()
})

test('earlier looks translate exact sample names through confirmation without changing the original', async ({
  page,
}) => {
  await seed(page, saveLook(prototype))
  await page.goto('/#saved')
  await tap(page, 'Manage closet')
  await picker(page).selectOption('zh-CN')
  await tap(page, '关闭')
  await page.getByText('早期穿搭（1）').click()
  await expect(page.getByRole('heading', { name: '橄榄绿斜纹衬衫外套' })).toBeVisible()
  await tap(page, '取消收藏“橄榄绿斜纹衬衫外套”')
  await expect(page.getByRole('dialog')).toContainText('橄榄绿斜纹衬衫外套')
  await tap(page, '取消')
  await tap(page, '管理衣橱')
  await picker(page).selectOption('en')
  await tap(page, 'Close')
  await expect(page.getByRole('heading', { name: 'Olive Twill Overshirt' })).toBeVisible()
  await expect(button(page, 'Closet (0)')).toBeVisible()
})
