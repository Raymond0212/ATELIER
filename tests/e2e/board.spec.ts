import { readFile } from 'node:fs/promises'
import { expect, type Page, test } from '@playwright/test'
import { owned } from '../wardrobes'
import { seed } from './fixtures'

function board(page: Page) {
  const dialog = page.getByRole('dialog', { name: 'Outfit board' })
  const button = (name: string | RegExp) =>
    dialog.getByRole('button', { name, exact: typeof name === 'string' })
  const open = () => page.getByRole('button', { name: 'Preview outfit' }).click()
  const download = async () => {
    const pending = page.waitForEvent('download')
    await button('Download image').click()
    const file = await pending
    expect(file.suggestedFilename()).toMatch(/^atelier-.*\.png$/)
    return readFile(await file.path())
  }
  return { dialog, button, open, download }
}

test('a look board previews real swatches next to local photos, exports offline and leaves the wardrobe alone', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await context.setOffline(true)
  await page.reload()
  await page.getByLabel('Garment photo').setInputFiles('public/garments/s2.jpg')
  await page.getByRole('button', { name: 'Quick save as Shoes' }).click()
  await page.getByRole('button', { name: 'Add piece', exact: true }).click()
  await page.getByLabel('Category').selectOption('dress')
  await page.getByRole('button', { name: 'Burgundy', exact: true }).click()
  await page.getByRole('button', { name: 'Save piece', exact: true }).click()
  const { dialog, open, button, download } = board(page)
  await open()
  await expect(dialog.getByRole('img', { name: /Burgundy dress/ })).toBeVisible()
  await button('Ink').click()
  await button('Grid').click()
  const png = await download()
  expect(png.toString('ascii', 1, 4)).toBe('PNG')
  expect(png.readUInt32BE(16)).toBe(1080)
  expect(png.readUInt32BE(20)).toBe(1350)
  const rendered = await page.evaluate(async (data) => {
    const image = new Image()
    image.src = `data:image/png;base64,${data}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Cannot read the image')
    ctx.drawImage(image, 0, 0)
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data
    let burgundy = 0,
      photograph = 0
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] === 112 && pixels[i + 1] === 43 && pixels[i + 2] === 59) burgundy++
      if ((i / 4) % canvas.width > canvas.width / 2 && pixels[i] > 150) photograph++
    }
    return { burgundy, photograph, paper: pixels[0] }
  }, png.toString('base64'))
  expect(rendered.paper).toBeLessThan(60)
  expect(rendered.burgundy).toBeGreaterThan(20000)
  expect(rendered.photograph).toBeGreaterThan(10000)
  await button('Close').click()
  await expect(page.getByRole('button', { name: 'Saved (0)' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'View Burgundy dress' })).toBeVisible()
})

test('draft swaps respect locked pieces, can be discarded, and apply with undo', async ({
  page,
}) => {
  await seed(page, { ...owned, locks: ['bottom'] })
  await page.goto('/')
  const { dialog, button, open } = board(page)
  const current = page.getByRole('button', { name: 'View Olive Twill Overshirt' })
  await expect(current).toBeVisible()
  await open()
  await expect(button(/Change bottom/)).toHaveCount(0)
  await button(/Change top/).click()
  await expect(dialog.getByRole('img', { name: /Crisp White Oxford|Striped|Knit/i })).toBeVisible()
  await button('Close').click()
  await expect(current).toBeVisible()
  await open()
  await button(/Change top/).press('ArrowRight')
  await button('Use changes').click()
  await expect(dialog).toHaveCount(0)
  await expect(current).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Unlock bottom' })).toBeVisible()
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(current).toBeVisible()
})

test('preview a saved look without wearing it or releasing locks', async ({ page }) => {
  await seed(page, { ...owned, locks: ['bottom'] })
  await page.goto('/')
  await page.getByRole('button', { name: 'Save look', exact: true }).click()
  await page.getByRole('button', { name: 'Unsave look' }).waitFor()
  await page.getByRole('button', { name: 'Next top' }).click()
  await page.getByRole('button', { name: 'Saved (1)' }).click()
  await page.getByRole('button', { name: 'Preview Olive Twill Overshirt' }).click()
  const { dialog, button } = board(page)
  await expect(dialog.getByRole('img', { name: /Olive Twill/ })).toBeVisible()
  await expect(button(/Change top/)).toHaveCount(0)
  await button('Close').click()
  await page.getByRole('button', { name: 'Lookbook' }).click()
  await expect(page.getByRole('button', { name: 'View Crisp White Oxford' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Unlock bottom' })).toBeVisible()
})

test('changing a garment keeps the preview and the focused swap control in place', async ({
  page,
}) => {
  await seed(page, owned)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const { dialog, button, open } = board(page)
  await open()
  const top = button(/Change top/)
  const art = dialog.getByRole('img', { name: /Olive Twill/ })
  await expect(top).toBeVisible()
  const before = await art.boundingBox()
  await top.focus()
  await top.press('ArrowRight')
  await expect(dialog.getByRole('img', { name: /Crisp White Oxford/ })).toBeVisible()
  await expect(top).toBeFocused()
  const after = await dialog.getByRole('img', { name: /Crisp White Oxford/ }).boundingBox()
  expect(after?.y).toBe(before?.y)
  await top.press('ArrowLeft')
  await expect(art).toBeVisible()
  await expect(button('Use changes')).toHaveCount(0)
})

test('landscape fits the whole board and download action at once', async ({ page }) => {
  await seed(page)
  await page.setViewportSize({ width: 844, height: 390 })
  await page.goto('/')
  const { dialog, button, open } = board(page)
  await open()
  await expect(button('Download image')).toBeEnabled()
  await expect(dialog.getByRole('img')).toBeInViewport({ ratio: 0.99 })
  await expect(button('Download image')).toBeInViewport({ ratio: 0.99 })
})

test('a language change redraws the image labels while preserving a custom caption', async ({
  page,
  context,
}) => {
  await seed(page)
  await page.goto('/')
  const { dialog, button, open } = board(page)
  await open()
  await expect(button('Download image')).toBeEnabled()
  await dialog.locator('summary').filter({ hasText: 'Image title' }).click()
  const caption = 'Autumn 秋 · {count}'
  await dialog.getByRole('textbox', { name: 'Image title' }).fill(caption)
  await dialog.locator('canvas').evaluate((canvas) => {
    if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Missing board')
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Missing board canvas')
    const draw = ctx.fillText.bind(ctx)
    ctx.fillText = (...args) => {
      canvas.dataset.labels = `${canvas.dataset.labels ?? ''}${args[0]}\n`
      draw(...args)
    }
  })
  const other = await context.newPage()
  await other.goto('/')
  await other.getByRole('button', { name: 'Manage closet' }).click()
  await other.getByRole('combobox', { name: 'Language' }).selectOption('zh-CN')
  const translated = page.getByRole('dialog', { name: '穿搭拼图' })
  await expect(translated.getByRole('textbox', { name: '图片标题' })).toHaveValue(caption)
  const art = translated.locator('canvas')
  await expect(art).toHaveAttribute('data-labels', /4 件单品/)
  await expect(art).toHaveAttribute('data-labels', /Autumn 秋 · \{count\}/)
  await other.close()
})
