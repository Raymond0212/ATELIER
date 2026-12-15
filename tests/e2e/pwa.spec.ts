import { expect, test } from '@playwright/test'

test('the manifest, install icons and offline scope agree with the serving location', async ({
  page,
}) => {
  await page.goto('/')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.context().setOffline(true)
  const result = await page.evaluate(async () => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
    if (!link) throw new Error('No manifest')
    const response = await fetch(link.href)
    const manifest = await response.json()
    const icons = await Promise.all(
      manifest.icons.map(async (info: { src: string; sizes: string; purpose?: string }) => {
        const image = new Image()
        image.src = new URL(info.src, link.href).href
        await image.decode()
        return {
          purpose: info.purpose ?? 'any',
          size: info.sizes,
          real: `${image.naturalWidth}x${image.naturalHeight}`,
        }
      }),
    )
    const worker = await navigator.serviceWorker.ready
    return {
      start: new URL(manifest.start_url, link.href).href,
      id: new URL(manifest.id, link.href).href,
      scope: new URL(manifest.scope, link.href).href,
      workerScope: worker.scope,
      name: manifest.short_name,
      display: manifest.display,
      icons,
    }
  })
  expect(result).toMatchObject({
    start: page.url(),
    id: page.url(),
    scope: page.url(),
    workerScope: page.url(),
    name: 'ATELIER',
    display: 'standalone',
  })
  expect(result.icons).toEqual(
    expect.arrayContaining([
      { size: '192x192', real: '192x192', purpose: 'any' },
      { size: '512x512', real: '512x512', purpose: 'any' },
      { size: '512x512', real: '512x512', purpose: 'maskable' },
    ]),
  )
})

test('a fresh offline window opens every editorial, stores a photo and exports a backup locally', async ({
  page,
  context,
}) => {
  const requests = new Set<string>()
  context.on('request', (request) => {
    if (request.url().startsWith('http')) requests.add(new URL(request.url()).origin)
  })
  await page.goto('/')
  const url = page.url()
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.close()
  await context.setOffline(true)
  const offline = await context.newPage()
  const errors: string[] = []
  offline.on('pageerror', (e) => errors.push(e.message))
  await offline.goto(url)
  await expect(offline.getByRole('button', { name: 'Photograph your first piece' })).toBeVisible()
  await expect(offline.getByRole('button', { name: /The Edit/ })).toHaveCount(0)
  const dialog = offline.getByRole('dialog')
  await offline.getByRole('button', { name: 'Add piece' }).click()
  await dialog.getByLabel('Garment photo').setInputFiles('public/garments/c1.jpg')
  await offline.getByRole('button', { name: 'Use photo', exact: true }).click()
  await dialog.getByLabel('Piece name').fill('Travel shirt')
  await dialog.getByRole('button', { name: 'Save piece' }).click()
  const userPhoto = offline.getByRole('button', { name: 'View Travel shirt' }).locator('img')
  await expect(userPhoto).toHaveAttribute('src', /^blob:/)
  await offline.reload()
  await userPhoto.evaluate((image) => (image as HTMLImageElement).decode())
  await offline.getByRole('button', { name: /^(Read The Edit|Open The Edit)$/ }).click()
  for (const title of [
    'Tonal dressing',
    'Analogous colors',
    'Complementary accents',
    'Light and dark',
  ]) {
    await expect(dialog.getByRole('heading', { name: title })).toBeVisible()
    await expect(dialog.locator('.swatches')).toBeVisible()
    await dialog.getByRole('button', { name: 'Next guide' }).click()
  }
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await offline.getByRole('button', { name: /^Closet/ }).click()
  await offline.getByRole('button', { name: 'Manage closet' }).click()
  await expect(dialog).toContainText('Available offline')
  const download = offline.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Download backup' }).click()
  expect((await download).suggestedFilename()).toMatch(/\.zip$/)
  expect([...requests]).toEqual([new URL(url).origin])
  expect(errors).toEqual([])
})

test('no generated fashion imagery is fetched or included in the app cache', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await expect(page.getByRole('button', { name: /The Edit/ })).toHaveCount(0)
  await expect(page.locator('img')).toHaveCount(0)
  const files = await page.evaluate(async () => {
    const names = await caches.keys()
    return (
      await Promise.all(
        names.map(async (name) => (await (await caches.open(name)).keys()).map((req) => req.url)),
      )
    ).flat()
  })
  expect(files.some((url) => url.includes('/editorial/'))).toBe(false)
  expect(files.some((url) => url.includes('index.html'))).toBe(true)
})

test('updates are checked on request without refreshing the wardrobe or disturbing offline use', async ({
  page,
  context,
}) => {
  await page.goto('/#closet')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.getByRole('button', { name: 'Manage closet' }).click()
  await page.getByText('Storage & offline', { exact: true }).click()
  const check = page.getByRole('button', { name: 'Check for updates' })
  await expect(check).toBeVisible({ timeout: 1900 })
  await check.click()
  await expect(page.getByRole('dialog')).toContainText('Your app is up to date')
  await context.setOffline(true)
  await check.click()
  await expect(page.getByRole('dialog')).toContainText('Reconnect to check')
  await expect(page.getByRole('dialog')).toContainText('Available offline')
  await context.setOffline(false)
  await check.click()
  await expect(page.getByRole('dialog')).toContainText('Your app is up to date')
})

test('a local reload waits while offline photo files are downloading', async ({ page }) => {
  await page.goto('/')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.evaluate(() => {
    Cache.prototype.addAll = async (requests: RequestInfo[]) => {
      const signal = (requests[0] as Request).signal
      return new Promise<void>((_, reject) => {
        if (signal.aborted) reject(signal.reason)
        else signal.addEventListener('abort', () => reject(signal.reason), { once: true })
      })
    }
  })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Manage closet').click()
  await page.getByText('Storage & offline', { exact: true }).click()
  await button('Download cutout').click()
  await expect(button('Stop download')).toBeVisible()
  await expect(button('Reload app')).toBeDisabled()
  await button('Stop download').click()
  await expect(button('Reload app')).toBeEnabled()
})
