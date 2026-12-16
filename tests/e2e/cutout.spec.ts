import { expect, type Locator, type Page, test } from '@playwright/test'

const optional = /(?:cutout\.worker-|\.onnx$|ort-wasm-)/
const upload = async (page: Page, file = 'public/garments/c1.jpg') => {
  await page.getByLabel('Garment photo').setInputFiles(file)
  await page.getByRole('button', { name: 'Cutout', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toHaveAccessibleName('Cutout')
  return dialog
}

const at = (canvas: Locator, x: number, y: number) =>
  canvas.evaluate(
    (el, [fx, fy]) => {
      const c = el as HTMLCanvasElement
      return [
        ...(c
          .getContext('2d')
          ?.getImageData(Math.floor(c.width * fx), Math.floor(c.height * fy), 1, 1).data ?? []),
      ]
    },
    [x, y],
  )

const alpha = async (canvas: Locator, x: number, y: number) => (await at(canvas, x, y))[3]

const ready = async (page: Page) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
}

const cached = (page: Page) =>
  page.evaluate(async () => {
    const keys = await caches.keys()
    const entries = await Promise.all(keys.map(async (key) => (await caches.open(key)).keys()))
    return entries.flatMap((items) => items.map((req) => req.url))
  })

test('prepare automatic cutout for offline use, run it on a new photo and remove only the tool', async ({
  page,
  context,
}) => {
  test.setTimeout(55000)
  const requested = new Set<string>()
  context.on('request', (r) => {
    if (optional.test(r.url())) requested.add(r.url())
  })
  await ready(page)
  const tap = (name: string) => page.getByRole('button', { name, exact: true }).click()
  const manage = async (count: number) => {
    await tap(`Closet (${count})`)
    await tap('Manage closet')
    await page.getByText('Storage & offline', { exact: true }).click()
  }
  await manage(0)
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('19.5 MB')
  expect(requested.size).toBe(0)
  await tap('Download cutout')
  await expect(dialog).toContainText('Automatic cutout is ready offline')
  expect((await cached(page)).filter((url) => optional.test(url))).toHaveLength(3)
  expect(requested.size).toBe(3)
  await context.setOffline(true)
  await tap('Close')
  await tap('Lookbook')
  await page.reload()
  await upload(page)
  await expect(dialog).toContainText(/Ready offline/i)
  await tap('Remove background')
  await expect(dialog.getByRole('button', { name: 'Apply cutout' })).toBeVisible({ timeout: 30000 })
  await tap('Apply cutout')
  await tap('Use photo')
  await dialog.getByLabel('Piece name').fill('Twill')
  await tap('Save piece')
  await expect(dialog).toHaveCount(0)
  await manage(1)
  await expect(dialog).toContainText('1 local photo')
  await tap('Remove download')
  await expect(dialog).toContainText('photos stay')
  await tap('Keep download')
  await tap('Remove download')
  await tap('Remove cutout files')
  await expect(dialog.getByRole('button', { name: 'Download cutout' })).toBeVisible()
  expect((await cached(page)).filter((url) => optional.test(url))).toEqual([])
  await tap('Close')
  await tap('Lookbook')
  await page.reload()
  await expect(page.getByRole('button', { name: 'View Twill' }).locator('img')).toBeVisible()
})

test('a failed offline preparation can be retried without blocking a manual entry', async ({
  page,
  context,
  browserName,
}) => {
  await ready(page)
  await context.setOffline(true)
  if (browserName === 'firefox') {
    // Firefox can still fetch loopback URLs through Cache.addAll while offline.
    // Simulate this failed download only, leaving the real retry in place.
    await page.evaluate(() => {
      const addAll = Cache.prototype.addAll
      Cache.prototype.addAll = async function (requests) {
        Cache.prototype.addAll = addAll
        if (!navigator.onLine) throw new TypeError('Network unavailable')
        return addAll.call(this, requests)
      }
    })
  }
  const tap = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await tap('Closet (0)')
  await tap('Manage closet')
  await page.getByText('Storage & offline', { exact: true }).click()
  await tap('Download cutout')
  await expect(page.getByRole('alert')).toContainText(/download/i)
  await expect(page.getByRole('button', { name: 'Download cutout' })).toBeEnabled()
  await page.getByRole('combobox', { name: 'Language' }).selectOption('zh-CN')
  await expect(page.getByRole('alert')).toContainText('无法下载抠图工具')
  await page.getByRole('combobox', { name: '语言' }).selectOption('en')
  await tap('Close')
  await tap('Add piece')
  await page.getByLabel('Piece name').fill('Linen')
  await tap('Save piece')
  await expect(page.getByRole('button', { name: 'Closet (1)' })).toBeVisible()
  await context.setOffline(false)
  await tap('Manage closet')
  await page.getByText('Storage & offline', { exact: true }).click()
  await tap('Download cutout')
  await expect(page.getByRole('button', { name: 'Remove download' })).toBeVisible()
})

test('manual mask edits work offline before any model download and follow rotation', async ({
  page,
  context,
}) => {
  const requested: string[] = []
  context.on('request', (req) => {
    if (optional.test(req.url())) requested.push(req.url())
  })
  await ready(page)
  expect((await cached(page)).filter((url) => optional.test(url))).toEqual([])
  await context.setOffline(true)
  await page.reload()
  const dialog = await upload(page)
  const press = (name: string) => dialog.getByRole('button', { name, exact: true }).click()
  await press('Erase by hand')
  const canvas = dialog.getByLabel('Cutout preview', { exact: true })
  const brush = dialog.getByRole('button', { name: 'Correct cutout' })
  const frame = await brush.boundingBox()
  if (!frame) throw new Error('Missing brush')
  const paint = () => brush.click({ position: { x: frame.width * 0.25, y: frame.height * 0.35 } })
  await paint()
  await expect.poll(() => alpha(canvas, 0.25, 0.35)).toBe(0)
  await press('Original')
  await expect.poll(() => alpha(canvas, 0.25, 0.35)).toBe(255)
  await expect(brush).toBeDisabled()
  await expect(dialog.getByRole('button', { name: 'Apply cutout' })).toBeDisabled()
  await press('Cutout')
  await expect.poll(() => alpha(canvas, 0.25, 0.35)).toBe(0)
  await press('Undo')
  await expect.poll(() => alpha(canvas, 0.25, 0.35)).toBe(255)
  await paint()
  await press('Restore')
  await paint()
  await press('Erase')
  await expect.poll(() => alpha(canvas, 0.25, 0.35)).toBe(255)
  await paint()
  await press('Apply cutout')
  const photo = dialog.getByLabel('Photo preview', { exact: true })
  await expect.poll(() => alpha(photo, 0.25, 0.35)).toBe(0)
  const original = await at(photo, 0.48, 0.5)
  await press('Original')
  await expect.poll(() => alpha(photo, 0.25, 0.35)).toBe(255)
  expect(await at(photo, 0.48, 0.5)).toEqual(original)
  await press('Preview')
  await press('Rotate')
  await expect.poll(() => alpha(photo, 0.65, 0.25)).toBe(0)
  await press('Crop')
  await dialog.getByRole('button', { name: 'Crop top left' }).press('ArrowRight')
  await press('Apply crop')
  await press('Use photo')
  await press('Adjust photo')
  await expect.poll(() => alpha(photo, 0.64, 0.25)).toBe(0)
  await press('Cutout')
  await press('Keep background')
  await expect.poll(() => alpha(photo, 0.64, 0.25)).toBe(255)
  await press('Use photo')
  await dialog.getByLabel('Piece name').fill('Offline shirt')
  await press('Save piece')
  await expect(dialog).toHaveCount(0)
  await page.reload()
  await expect(
    page.getByRole('button', { name: 'View Offline shirt' }).locator('img'),
  ).toBeVisible()
  expect(requested).toEqual([])
})

test('zooming and moving the view never change the mask, even with keyboard controls', async ({
  page,
}) => {
  await ready(page)
  const d = await upload(page)
  const button = (name: string) => d.getByRole('button', { name, exact: true })
  await button('Erase by hand').click()
  const canvas = d.getByLabel('Cutout preview')
  const width = () => canvas.evaluate((el) => el.getBoundingClientRect().width)
  const full = await width()
  await button('Zoom in').click()
  await expect.poll(width).toBeCloseTo(full * 3, 0)
  await button('Move enlarged photo').press('Shift+ArrowUp')
  await expect(button('Undo')).toBeDisabled()
  await button('Erase').click()
  await button('Correct cutout').press('Space')
  await expect.poll(() => alpha(canvas, 0.5, 1 / 3)).toBe(0)
  await expect.poll(() => alpha(canvas, 0.5, 0.5)).toBe(255)
  await button('Zoom out').click()
  await expect.poll(width).toBeCloseTo(full, 0)
  await button('Undo').click()
  await expect.poll(() => alpha(canvas, 0.5, 1 / 3)).toBe(255)
  await expect(button('Undo')).toBeDisabled()
})

test('on-device cutout loads only by choice, supports correction and works from the offline cache', async ({
  page,
  context,
}) => {
  test.setTimeout(90000)
  const external: string[] = []
  const requests: string[] = []
  context.on('request', (req) => {
    if (req.url().startsWith('http') && !req.url().startsWith('http://127.0.0.1:4173/'))
      external.push(req.url())
    if (optional.test(req.url())) requests.push(req.url())
  })
  await ready(page)
  const dialog = await upload(page)
  const press = (name: string) => dialog.getByRole('button', { name, exact: true }).click()
  await expect(dialog).toContainText(/19.*MB/i)
  expect(requests).toEqual([])
  const apply = dialog.getByRole('button', { name: 'Apply cutout' })
  await press('Remove background')
  await expect(apply).toBeVisible({ timeout: 30000 })
  const cut = dialog.getByLabel('Cutout preview', { exact: true })
  await expect.poll(() => alpha(cut, 0.01, 0.01)).toBeLessThan(16)
  await expect.poll(() => alpha(cut, 0.5, 0.5)).toBeGreaterThan(240)
  await press('Erase')
  const brush = dialog.getByRole('button', { name: 'Correct cutout' })
  await brush.press('ArrowRight')
  await brush.press('Space')
  await expect.poll(() => alpha(cut, 0.5, 0.5)).toBe(0)
  await press('Undo')
  await expect.poll(() => alpha(cut, 0.5, 0.5)).toBeGreaterThan(240)
  await apply.click()
  const preview = dialog.getByLabel('Photo preview')
  const dim = () =>
    preview.evaluate((el) => {
      const c = el as HTMLCanvasElement
      return c.width * c.height
    })
  const area = await dim()
  await press('Fit garment')
  await expect.poll(dim).toBeLessThan(area)
  await press('Undo fit')
  await expect.poll(dim).toBe(area)
  await press('Use photo')
  await dialog.getByLabel('Piece name').fill('Cutout shirt')
  await press('Save piece')
  await expect(page.getByRole('button', { name: 'View Cutout shirt' })).toBeVisible()
  await expect
    .poll(async () => (await cached(page)).filter((url) => optional.test(url)).length)
    .toBe(3)
  await context.setOffline(true)
  await page.reload()
  const image = page.getByRole('button', { name: 'View Cutout shirt' }).locator('img')
  const savedAlpha = await image.evaluate(async (el) => {
    const img = el as HTMLImageElement
    await img.decode()
    const ctx = document.createElement('canvas').getContext('2d')
    ctx?.drawImage(img, 0, 0, 100, 100)
    return [ctx?.getImageData(1, 1, 1, 1).data[3], ctx?.getImageData(50, 50, 1, 1).data[3]]
  })
  expect(savedAlpha).toEqual([0, 255])
  await page.getByRole('button', { name: 'Add piece', exact: true }).click()
  await upload(page, 'public/garments/p1.jpg')
  await expect(dialog).toContainText(/ready offline/i)
  await press('Remove background')
  await expect(apply).toBeVisible({ timeout: 30000 })
  await press('Keep background')
  await expect
    .poll(() => alpha(dialog.getByLabel('Photo preview', { exact: true }), 0.02, 0.02))
    .toBe(255)
  expect(external).toEqual([])
})

test.describe('unavailable model', () => {
  test.use({ serviceWorkers: 'block' })
  test('stopping background removal immediately returns control to the user', async ({ page }) => {
    let release: () => void = () => {}
    const stalled = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route('**/*.onnx', async (route) => {
      await stalled
      await route.abort()
    })
    await page.goto('/')
    const dialog = await upload(page)
    const press = (name: string) => dialog.getByRole('button', { name, exact: true }).click()
    await press('Remove background')
    await press('Stop')
    await press('Erase by hand')
    release()
    await expect(dialog.getByRole('alert')).toHaveCount(0)
    await press('Keep background')
    await expect.poll(() => alpha(dialog.getByLabel('Photo preview'), 0.2, 0.2)).toBe(255)
  })
  test('a failed model request leaves the original photo and brush usable', async ({ page }) => {
    await page.route('**/*.onnx', (route) => route.abort())
    await page.goto('/')
    const dialog = await upload(page)
    const press = (name: string) => dialog.getByRole('button', { name, exact: true }).click()
    await press('Remove background')
    await expect(dialog.getByRole('alert')).toContainText(/unavailable/i, { timeout: 13000 })
    await press('Erase by hand')
    await expect(dialog.getByRole('button', { name: 'Correct cutout' })).toBeVisible()
    await press('Keep background')
    await press('Use photo')
    await dialog.getByLabel('Piece name').fill('My original shirt')
    await press('Save piece')
    await expect(page.getByRole('button', { name: 'View My original shirt' })).toBeVisible()
  })
})

for (const fallback of [false, true]) {
  test(
    fallback
      ? 'offline without native WebP can save a transparent PNG without either optional download'
      : 'cutouts use compact WebP with exact transparency, including offline reuse',
    async ({ page, context, browserName }) => {
      if (fallback && browserName !== 'webkit') {
        // Exercise the same unsupported-format fallback in engines whose
        // built-in encoders normally mask a failed helper download.
        await page.addInitScript(() => {
          const native = HTMLCanvasElement.prototype.toDataURL
          HTMLCanvasElement.prototype.toDataURL = function (type, quality) {
            return native.call(this, type === 'image/webp' ? 'image/png' : type, quality)
          }
        })
      }
      const encoderRequests: string[] = []
      context.on('request', (request) => {
        if (/webp\.worker-|webp_enc-/.test(request.url())) encoderRequests.push(request.url())
      })
      await ready(page)
      if (fallback) {
        await context.setOffline(true)
        await page.reload()
      }
      const dialog = page.getByRole('dialog')
      const press = (name: string) => dialog.getByRole('button', { name, exact: true }).click()
      for (let pass = 0; pass < (fallback ? 1 : 2); pass++) {
        if (pass) {
          await context.setOffline(true)
          await page.reload()
          await page.getByRole('button', { name: 'Add piece', exact: true }).click()
        }
        await upload(page)
        await press('Erase by hand')
        const target = dialog.getByRole('button', { name: 'Correct cutout' })
        await target.press('Space')
        await press('Apply cutout')
        await press('Use photo')
        const { type, erased, kept } = await dialog
          .getByRole('img', { name: 'Garment preview' })
          .evaluate(async (el) => {
            const img = el as HTMLImageElement
            await img.decode()
            const file = await (await fetch(img.src)).blob()
            const c = document.createElement('canvas').getContext('2d')
            c?.drawImage(img, 0, 0, 100, 100)
            return {
              type: file.type,
              erased: c?.getImageData(50, 50, 1, 1).data[3],
              kept: c?.getImageData(20, 20, 1, 1).data[3],
            }
          })
        expect({ type, erased, kept }).toEqual({
          type: fallback ? 'image/png' : 'image/webp',
          erased: 0,
          kept: 255,
        })
        await dialog.getByLabel('Piece name').fill(`Test ${pass}`)
        await press('Save piece')
        await expect(dialog).toHaveCount(0)
      }
      if (fallback) expect(encoderRequests).toEqual([])
    },
  )
}

test('tap by color edits only a connected patch offline and respects undo, comparison and keyboard input', async ({
  page,
  context,
}) => {
  await ready(page)
  await context.setOffline(true)
  await page.reload()
  const file = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 400
    const g = c.getContext('2d')
    if (!g) throw Error('canvas')
    g.fillStyle = '#d1c7bf'
    g.fillRect(0, 0, 400, 400)
    g.fillStyle = '#21344d'
    g.fillRect(140, 0, 120, 400)
    return c.toDataURL().split(',')[1]
  })
  await page.getByLabel('Garment photo').setInputFiles({
    name: 'bands.png',
    mimeType: 'image/png',
    buffer: Buffer.from(file, 'base64'),
  })
  const press = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await press('Cutout')
  await press('Erase by hand')
  const canvas = page.getByLabel('Cutout preview', { exact: true })
  const sample = page.getByRole('button', { name: 'Correct cutout' })
  const center = await at(canvas, 0.5, 0.5)
  await press('By color')
  await page.getByLabel('Color range').fill('12')
  const bounds = await sample.boundingBox()
  if (!bounds) throw Error('Missing photo')
  const x = bounds.width * 0.2,
    y = bounds.height * 0.5
  await sample.click({ position: { x, y } })
  await expect.poll(() => alpha(canvas, 0.1, 0.9)).toBe(0)
  expect(await at(canvas, 0.5, 0.5)).toEqual(center)
  expect(await alpha(canvas, 0.9, 0.9)).toBe(255)
  await press('Original')
  await expect.poll(() => alpha(canvas, 0.1, 0.9)).toBe(255)
  await press('Cutout')
  await press('Undo')
  await expect.poll(() => alpha(canvas, 0.1, 0.9)).toBe(255)
  await sample.click({ position: { x, y } })
  await press('Restore')
  await sample.press('Space')
  await press('Erase')
  await expect.poll(() => alpha(canvas, 0.1, 0.9)).toBe(255)
  await sample.click({ position: { x, y } })
  await press('Apply cutout')
  const result = page.getByLabel('Photo preview', { exact: true })
  await expect.poll(() => alpha(result, 0.1, 0.9)).toBe(0)
  expect(await at(result, 0.5, 0.5)).toEqual(center)
  expect((await cached(page)).filter((url) => optional.test(url))).toEqual([])
})

test('tap an outline offline to erase, restore or keep an area, undo it and check a dark mat without changing the photo', async ({
  page,
  context,
}) => {
  await ready(page)
  await context.setOffline(true)
  const d = await upload(page)
  const button = (name: string) => d.getByRole('button', { name, exact: true })
  const press = async (name: string) => button(name).click()
  await press('Erase by hand')
  const canvas = d.getByLabel('Cutout preview', { exact: true })
  const pad = button('Correct cutout')
  const center = await at(canvas, 0.5, 0.5)
  const outside = await at(canvas, 0.9, 0.1)
  const point = async (x: number, y: number) => {
    const box = await pad.boundingBox()
    if (!box) throw Error('No canvas')
    await pad.click({ position: { x: box.width * x, y: box.height * y } })
  }
  const box = async () => {
    await press('Outline')
    await point(0.25, 0.25)
    await point(0.7, 0.25)
    await point(0.7, 0.7)
    await point(0.25, 0.7)
  }
  await press('Dark mat')
  await expect(button('Dark mat')).toHaveAttribute('aria-pressed', 'true')
  await box()
  await expect(button('Apply cutout')).toBeDisabled()
  await expect.poll(() => at(canvas, 0.5, 0.5)).toEqual(center)
  await press('Undo')
  await press('Undo')
  await expect(button('Erase inside')).toBeDisabled()
  await point(0.7, 0.7)
  await point(0.25, 0.7)
  await press('Original')
  await expect(button('Erase inside')).toBeDisabled()
  await expect(d.locator('.trace')).toHaveCount(0)
  await press('Cutout')
  await press('Erase inside')
  await expect.poll(() => alpha(canvas, 0.5, 0.5)).toBe(0)
  await expect.poll(() => at(canvas, 0.9, 0.1)).toEqual(outside)
  await press('Dark mat')
  await expect.poll(() => alpha(canvas, 0.5, 0.5)).toBe(0)
  await press('Restore')
  await box()
  await press('Restore inside')
  await press('Erase')
  await expect.poll(() => at(canvas, 0.5, 0.5)).toEqual(center)
  await press('Undo')
  await expect.poll(() => alpha(canvas, 0.5, 0.5)).toBe(0)
  await press('Undo')
  await expect.poll(() => at(canvas, 0.5, 0.5)).toEqual(center)
  await box()
  await press('Keep inside')
  await expect.poll(() => alpha(canvas, 0.9, 0.1)).toBe(0)
  await expect.poll(() => at(canvas, 0.5, 0.5)).toEqual(center)
  await press('Apply cutout')
  await expect.poll(() => alpha(d.getByLabel('Photo preview', { exact: true }), 0.9, 0.1)).toBe(0)
  expect((await cached(page)).filter((url) => optional.test(url))).toEqual([])
})

test('a keyboard outline follows the zoomed garment and can be canceled without applying', async ({
  page,
}) => {
  await ready(page)
  const d = await upload(page)
  const button = (name: string) => d.getByRole('button', { name, exact: true })
  const press = async (name: string) => button(name).press('Enter')
  await press('Erase by hand')
  await press('Zoom in')
  await press('Outline')
  const pad = button('Correct cutout')
  const canvas = d.getByLabel('Cutout preview', { exact: true })
  for (const key of [
    'Space',
    'Shift+ArrowRight',
    'Shift+ArrowRight',
    'Space',
    'Shift+ArrowDown',
    'Shift+ArrowDown',
    'Space',
    'Shift+ArrowLeft',
    'Shift+ArrowLeft',
    'Space',
  ])
    await pad.press(key)
  await expect(d.locator('.trace circle')).toHaveCount(4)
  await press('Zoom out')
  await expect(d.locator('.trace circle')).toHaveCount(4)
  await press('Erase inside')
  await expect.poll(() => alpha(canvas, 0.51, 0.51)).toBe(0)
  await expect.poll(() => alpha(canvas, 0.41, 0.51)).toBe(255)
  await press('Outline')
  await pad.press('Space')
  await press('Cancel outline')
  await expect(button('Apply cutout')).toBeEnabled()
  await press('Undo')
  await expect.poll(() => alpha(canvas, 0.51, 0.51)).toBe(255)
})

test('fitting an outline survives a review, a correction and a trip to details until Undo fit', async ({
  page,
}) => {
  await ready(page)
  const d = await upload(page)
  const button = (name: string) => d.getByRole('button', { name, exact: true })
  const press = (name: string) => button(name).click()
  await press('Erase by hand')
  await press('Outline')
  const pad = button('Correct cutout')
  const box = await pad.boundingBox()
  if (!box) throw Error('Missing canvas')
  for (const [x, y] of [
    [0.15, 0.15],
    [0.85, 0.15],
    [0.85, 0.85],
    [0.15, 0.85],
  ]) {
    await pad.click({ position: { x: box.width * x, y: box.height * y } })
  }
  await press('Keep inside')
  await press('Apply cutout')
  const width = () =>
    d.getByLabel('Photo preview', { exact: true }).evaluate((el) => (el as HTMLCanvasElement).width)
  const full = await width()
  await press('Fit garment')
  const cropped = await width()
  expect(cropped).toBeLessThan(full)
  await press('Cutout')
  await press('Apply cutout')
  expect(await width()).toEqual(cropped)
  await press('Use photo')
  await press('Adjust photo')
  await expect(button('Undo fit')).toBeVisible()
  await press('Cutout')
  await pad.press('Space')
  await press('Apply cutout')
  await expect(button('Undo fit')).toBeVisible()
  expect(await width()).toBeLessThan(full)
  await press('Undo fit')
  expect(await width()).toEqual(full)
  const photo = d.getByLabel('Photo preview', { exact: true })
  expect(await alpha(photo, 0.5, 0.5)).toBe(0)
  await press('Keep background')
  expect(await alpha(photo, 0.5, 0.5)).toBe(255)
})
