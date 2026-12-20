import { type BrowserContext, test as cleanTest, expect, type Locator } from '@playwright/test'
import { test } from './fixtures'

cleanTest(
  'a pinch zooms into a cutout without erasing the first contact point',
  async ({ page, context }) => {
    await page.goto('/')
    await page.getByLabel('Garment photo').setInputFiles('public/garments/c1.jpg')
    const d = page.getByRole('dialog')
    const btn = (name: string) => d.getByRole('button', { name, exact: true })
    await btn('Cutout').tap()
    await btn('Erase by hand').tap()
    const pad = btn('Correct cutout')
    await pad.waitFor()
    const canvas = d.getByLabel('Cutout preview')
    const client = await context.newCDPSession(page)
    const box = await pad.boundingBox()
    if (!box) throw new Error('Missing brush')
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2
    const points = (delta: number) => [
      { id: 1, x: x - delta, y },
      { id: 2, x: x + delta, y },
    ]
    const bytes = () =>
      canvas.evaluate((el) => {
        const c = el as HTMLCanvasElement
        const a = c.getContext('2d')?.getImageData(0, 0, c.width, c.height).data
        if (!a) return -1
        let count = 0
        for (let i = 3; i < a.length; i += 4) if (a[i] < 255) count++
        return count
      })
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: points(19).slice(0, 1),
    })
    await expect.poll(bytes).toBeGreaterThan(0)
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(19) })
    for (const amount of [25, 32, 40, 48, 57])
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: points(amount),
      })
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(btn('Zoom out')).toBeVisible()
    await expect
      .poll(() => canvas.evaluate((el) => el.getBoundingClientRect().width))
      .toBeGreaterThan(box.width * 2.6)
    await expect.poll(bytes).toBe(0)
    await expect(btn('Undo')).toBeDisabled()
    await pad.tap()
    await expect.poll(bytes).toBeGreaterThan(0)
    await btn('Undo').tap()
    await expect.poll(bytes).toBe(0)
  },
)

async function horizontalSwipe(context: BrowserContext, target: Locator) {
  const client = await context.newCDPSession(target.page())
  const box = await target.boundingBox()
  if (!box) throw new Error('Missing swipe target')
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  return async function slide(dx: number, finish: 'touchEnd' | 'touchCancel') {
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    for (let i = 1; i <= 6; i++)
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: x + (dx * i) / 6, y }],
      })
    await client.send('Input.dispatchTouchEvent', { type: finish, touchPoints: [] })
  }
}

test('a swipe browses the month without choosing an outfit, cancellation keeps the month', async ({
  page,
  context,
}) => {
  await page.clock.setFixedTime(new Date(2026, 11, 20, 12))
  await page.goto('/#calendar')
  await page.getByRole('button', { name: /Month view/ }).tap()
  const dialog = page.getByRole('dialog')
  const grid = dialog.locator('.month-days')
  await expect(grid).toBeVisible()
  await dialog.evaluate(async (el) => {
    await Promise.all(el.getAnimations().map((a) => a.finished))
  })
  const slide = await horizontalSwipe(context, dialog.locator('[data-date="2026-12-17"]'))
  await slide(-92, 'touchEnd')
  await expect(dialog).toContainText('January 2027')
  await expect(page.locator('.date-jump input')).toHaveValue('2026-12-20')
  await slide(94, 'touchCancel')
  await expect(dialog).toContainText('January 2027')
  await expect(dialog.locator('[data-dragging]')).toHaveCount(0)
  await dialog.locator('[data-date="2027-01-13"]').tap()
  await expect(page.locator('.date-jump input')).toHaveValue('2027-01-13')
})

test('touch swipes move a garment without triggering a tap, and cancellation resets the row', async ({
  page,
  context,
}) => {
  await page.goto('/')
  const top = page.getByRole('region', { name: 'Top' }).locator('.current')
  const slide = await horizontalSwipe(context, top)
  await slide(-104, 'touchEnd')
  await expect(top).toHaveAccessibleName('View Crisp White Oxford')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await slide(-62, 'touchCancel')
  await expect(top).toHaveAccessibleName('View Crisp White Oxford')
  await expect(page.locator('[data-dragging]')).toHaveCount(0)
  await top.tap()
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('pulling the sheet header down follows the finger, resets on cancel and dismisses on release', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'View Olive Twill Overshirt' }).tap()
  const sheet = page.getByRole('dialog')
  await sheet.locator('.sheet-head').waitFor()
  await sheet.evaluate(async (el) => {
    await Promise.all(el.getAnimations().map((a) => a.finished))
  })
  const client = await context.newCDPSession(page)
  const top = async () => (await sheet.boundingBox())?.y ?? -1
  const start = await top()
  const x = 181
  const y = start + 32
  async function pull(distance: number) {
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    for (let i = 1; i <= 5; i++)
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x, y: y + (distance * i) / 5 }],
      })
  }
  await pull(110)
  expect(await top()).toBeGreaterThan(start + 75)
  await client.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
  await expect.poll(top).toBeCloseTo(start, 0)
  await pull(12)
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect.poll(top).toBeCloseTo(start, 0)
  await pull(118)
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect(sheet).toHaveCount(0)
})
