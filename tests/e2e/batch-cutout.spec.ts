import { expect, type Page, test } from '@playwright/test'

const photos = ['public/garments/c1.jpg', 'public/garments/p1.jpg', 'public/garments/s1.jpg']
async function batch(page: Page, files = photos) {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.getByLabel('Garment photo').setInputFiles(files)
  const dialog = page.getByRole('dialog')
  const button = (name: string) => dialog.getByRole('button', { name, exact: true })
  const tap = (name: string) => button(name).click()
  const preview = dialog.getByLabel('Photo preview')
  const isCut = () =>
    preview.evaluate((el) => {
      const canvas = el as HTMLCanvasElement
      const data = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data
      if (!data) throw Error('No pixels')
      let clear = 0
      for (let i = 3; i < data.length; i += 4) if (data[i] === 0) clear++
      return clear > 0
    })
  await expect(preview).toBeVisible()
  return { dialog, button, tap, preview, isCut }
}

test('opt in once and review individual cutouts, edit edges, skip one background and stop after the selected batch', async ({
  page,
  context,
}) => {
  test.setTimeout(55000)
  const { button, tap, dialog, isCut, preview } = await batch(page)
  const before = await preview.evaluate((el) => [
    (el as HTMLCanvasElement).width,
    (el as HTMLCanvasElement).height,
  ])
  await tap('Auto cutout')
  await expect(dialog).toContainText(/19.5 MB/)
  await expect(dialog).toContainText(/one at a time/i)
  await tap('Preview all 3')
  await expect(button('Keep background')).toBeVisible({ timeout: 25000 })
  await expect(page.locator('[aria-label="Closet (0)"]')).toHaveCount(1)
  await expect(dialog).toContainText('Piece 1 of 3')
  await expect(button('Batch on. Stop batch cutouts')).toBeVisible()
  expect(await isCut()).toBe(true)
  await tap('Original')
  expect(await isCut()).toBe(false)
  await tap('Preview')
  await tap('Keep background')
  expect(await isCut()).toBe(false)
  expect(
    await preview.evaluate((el) => [
      (el as HTMLCanvasElement).width,
      (el as HTMLCanvasElement).height,
    ]),
  ).toEqual(before)
  await context.setOffline(true)
  await tap('Quick save as Top')
  await expect(dialog).toContainText('Piece 2 of 3')
  await expect(button('Keep background')).toBeVisible({ timeout: 20000 })
  expect(await isCut()).toBe(true)
  await tap('Cutout')
  await expect(button('Apply cutout')).toBeVisible()
  await tap('Apply cutout')
  await tap('Quick save as Bottom')
  await expect(dialog).toContainText('Piece 3 of 3')
  await expect(button('Keep background')).toBeVisible({ timeout: 20000 })
  expect(await isCut()).toBe(true)
  await tap('Quick save as Shoes')
  await expect(dialog).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Closet (3)' })).toBeVisible()
  await page.getByRole('button', { name: 'Add piece', exact: true }).click()
  await dialog.getByLabel('Garment photo').setInputFiles(photos[0])
  await expect(button('Auto cutout')).toBeVisible()
  expect(await isCut()).toBe(false)
  await tap('Auto cutout')
  await expect(button('Keep background')).toBeVisible({ timeout: 20000 })
  expect(await isCut()).toBe(true)
})

test('offline without the tool leaves the untouched queue ready for manual capture', async ({
  page,
  context,
}) => {
  const requests: string[] = []
  context.on('request', (request) => {
    if (/cutout\.worker-|ort-wasm-|\.onnx$/.test(request.url())) requests.push(request.url())
  })
  const { button, tap, dialog, isCut } = await batch(page)
  await context.setOffline(true)
  await tap('Auto cutout')
  await expect(dialog).toContainText(/offline|first download/i)
  await expect(button('Quick save as Top')).toBeEnabled()
  expect(await isCut()).toBe(false)
  await tap('Quick save as Top')
  await expect(dialog).toContainText('Piece 2 of 3')
  await expect(button('Auto cutout')).toBeVisible()
  await tap('Cutout')
  await tap('Erase by hand')
  await expect(button('Apply cutout')).toBeVisible()
  expect(requests).toEqual([])
})

test('cancel during processing immediately restores the original and cancels automatic work on the remaining queue', async ({
  page,
}) => {
  await page.addInitScript(() => {
    class DelayedWorker {
      postMessage() {}
      terminate() {
        document.body.dataset.terminated = 'yes'
      }
    }
    window.Worker = DelayedWorker as unknown as typeof Worker
  })
  const { button, tap, dialog, isCut } = await batch(page)
  await tap('Auto cutout')
  await tap('Preview all 3')
  await expect(button('Quick save as Top')).toBeDisabled()
  await tap('Stop auto cutout')
  await expect(page.locator('body')).toHaveAttribute('data-terminated', 'yes')
  await expect(button('Quick save as Top')).toBeEnabled()
  expect(await isCut()).toBe(false)
  await tap('Quick save as Top')
  await expect(dialog).toContainText('Piece 2 of 3')
  await expect(button('Auto cutout')).toBeVisible()
  await expect(button('Batch on. Stop batch cutouts')).toHaveCount(0)
})

test('an unavailable worker falls back to manual framing and stops the batch', async ({ page }) => {
  await page.addInitScript(() => {
    class BrokenWorker {
      constructor() {
        throw new Error('No worker')
      }
    }
    window.Worker = BrokenWorker as unknown as typeof Worker
  })
  const { button, tap, dialog, isCut } = await batch(page)
  await tap('Auto cutout')
  await tap('Preview all 3')
  await expect(dialog.getByRole('alert')).toContainText(/unavailable/i)
  await expect(button('Quick save as Top')).toBeEnabled()
  await expect(button('Batch on. Stop batch cutouts')).toHaveCount(0)
  expect(await isCut()).toBe(false)
  await tap('Rotate')
  await tap('Quick save as Top')
  await expect(dialog).toContainText('Piece 2 of 3')
  await expect(button('Auto cutout')).toBeVisible()
  await expect(dialog.getByRole('alert')).toHaveCount(0)
})

test('only the original batch carries consent when the queue changes', async ({ page }) => {
  const { button, tap, dialog } = await batch(page)
  await tap('Auto cutout')
  await tap('Preview all 3')
  await expect(button('Keep background')).toBeVisible({ timeout: 22000 })
  await tap('Add photos')
  const pending = dialog.locator('.queued')
  await expect(pending).toHaveCount(2)
  await expect(pending.first()).toContainText('Auto cutout')
  await dialog.getByLabel('Garment photo').setInputFiles(photos[0])
  await expect(pending).toHaveCount(3)
  await expect(pending.last()).not.toContainText('Auto cutout')
  await tap('Review photo 4 next')
  await expect(pending.first()).not.toContainText('Auto cutout')
  await tap('Review 4 photos')
  await tap('Quick save as Top')
  await expect(dialog).toContainText('Piece 2 of 4')
  await expect(button('Auto cutout')).toBeVisible()
  await tap('Batch on. Stop batch cutouts')
  await expect(dialog.getByRole('status')).toContainText('Batch cutouts stopped')
  await tap('Add photos')
  await expect(pending.filter({ hasText: 'Auto cutout' })).toHaveCount(0)
  await tap('Review 3 photos')
  await tap('Skip photo')
  await expect(button('Auto cutout')).toBeVisible()
})
