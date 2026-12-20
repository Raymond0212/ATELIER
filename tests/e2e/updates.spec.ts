import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, resolve, sep } from 'node:path'
import { test as base, expect, type Page } from '@playwright/test'

// A separate origin per test lets Chromium download actual service workers.
// Name the first build's JS and CSS differently and revise the HTML cache key
// so a successful update must have fetched and applied all three resources.
const mime: Record<string, string> = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
}
type Release = {
  url: string
  requestedAfterPublish: Set<string>
  publish: (broken?: boolean) => void
  disconnect: (stall?: boolean) => void
}
const test = base.extend<{ release: Release }>({
  release: async ({ baseURL }, use) => {
    let newer = false,
      broken = false,
      unavailable = false,
      hang = false
    const requestedAfterPublish = new Set<string>()
    const root = resolve('dist')
    const app = createServer((req, res) => {
      const pathname = new URL(req.url ?? '/', baseURL).pathname
      const name = pathname.slice('/app/'.length) || 'index.html'
      if (newer) requestedAfterPublish.add(name)
      const file = resolve(
        root,
        name
          .replace('assets/before-', 'assets/index-')
          .replace('assets/earlier-transfer-', 'assets/backup-'),
      )
      if (!pathname.startsWith('/app/') || !file.startsWith(root + sep)) {
        res.writeHead(404).end()
        return
      }
      try {
        const content = readFileSync(file)
        const ext = extname(file)
        if (hang && name === 'sw.js') return
        if (unavailable || (broken && /^assets\/index-.*\.css$/.test(name))) {
          res.writeHead(503).end()
          return
        }
        res.writeHead(200, {
          'Content-Type': mime[ext] || 'application/octet-stream',
          'Cache-Control': 'no-store',
        })
        if (!newer && (name === 'index.html' || name === 'sw.js')) {
          res.end(
            content
              .toString()
              .replaceAll('assets/index-', 'assets/before-')
              .replaceAll('assets/backup-', 'assets/earlier-transfer-')
              .replace(/"index.html",revision:"[^"]+"/, '"index.html",revision:"old"')
              .replace('<html lang="en">', '<html lang="en" data-original>'),
          )
        } else if (name.startsWith('assets/before-')) {
          res.end(
            content.toString().replace(/\bbackup-([\w-]+)\.js/g, 'earlier-transfer-$1.js') +
              (ext === '.js'
                ? '\n;document.documentElement.dataset.originalScript="true"'
                : '\n:root{--original-test-style:before}'),
          )
        } else res.end(content)
      } catch {
        res.writeHead(404).end()
      }
    })
    await new Promise<void>((done) => app.listen(0, '127.0.0.1', done))
    const address = app.address()
    if (!address || typeof address === 'string') throw new Error('No test port')
    try {
      await use({
        requestedAfterPublish,
        url: `http://127.0.0.1:${address.port}/app/`,
        disconnect: (stall = false) => {
          hang = stall
          unavailable = true
        },
        publish: (fail = false) => {
          newer = true
          broken = fail
        },
      })
    } finally {
      app.closeAllConnections()
      app.close()
    }
  },
})

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function ready(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await expect(button(page, 'Manage closet')).toBeVisible()
  await expect(button(page, 'Update now')).toHaveCount(0)
  await edition(page, true)
}
async function edition(page: Page, old: boolean) {
  await expect
    .poll(() =>
      page.evaluate(() => [
        document.documentElement.hasAttribute('data-original'),
        document.documentElement.dataset.originalScript === 'true',
        getComputedStyle(document.documentElement)
          .getPropertyValue('--original-test-style')
          .trim() === 'before',
      ]),
    )
    .toEqual([old, old, old])
}
async function check(page: Page) {
  await page.evaluate(async () => {
    await (await navigator.serviceWorker.ready).update()
  })
}

test('an interface update reuses offline language, storage and React modules', async ({
  page,
  release,
}) => {
  await ready(page, release.url)
  const modules = await page
    .locator('link[rel="modulepreload"]')
    .evaluateAll((links) =>
      links.map((link) => new URL((link as HTMLLinkElement).href).pathname.split('/app/')[1]),
    )
  const common = modules.filter((name) => /^assets\/(messages|storage|react)-.*\.js$/.test(name))
  expect(common).toHaveLength(3)
  release.publish()
  await check(page)
  await expect(button(page, 'Update now')).toBeVisible({ timeout: 10000 })
  expect([...release.requestedAfterPublish]).toContainEqual(
    expect.stringMatching(/^assets\/index-.*\.js$/),
  )
  for (const name of common) expect(release.requestedAfterPublish.has(name), name).toBe(false)
})

test('an update can be deferred, then installed offline from settings with the page, photos and colors intact', async ({
  page,
  context,
  release,
}) => {
  await ready(page, release.url)
  await button(page, 'Skin tone').click()
  await page.getByLabel('Skin swatch hex').fill('#b37e60')
  await button(page, 'Compare colors').click()
  await button(page, 'Use in Best Fit').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByLabel('Garment photo').setInputFiles('public/garments/c1.jpg')
  await button(page, 'Use photo').click()
  await page.getByLabel('Piece name').fill('Train shirt')
  await button(page, 'Save piece').click()
  await button(page, 'Closet (1)').click()
  release.publish()
  await check(page)
  await expect(button(page, 'Update now')).toBeVisible({ timeout: 10000 })
  await button(page, 'Later').click()
  await edition(page, true)
  await expect(button(page, 'Update now')).toHaveCount(0)
  await button(page, 'Manage closet').click()
  await expect(page.getByRole('dialog')).toContainText('Update ready')
  await context.setOffline(true)
  await button(page, 'Update now').click()
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-original'))
  await edition(page, false)
  await expect(page.getByRole('status')).toContainText('ATELIER updated')
  await expect(page).toHaveURL(`${release.url}#closet`)
  await expect(button(page, 'Closet (1)')).toHaveAttribute('aria-current', 'page')
  await expect(page.locator('.closet-item img')).toHaveAttribute('src', /^blob:/)
  await button(page, 'Lookbook').click()
  await button(page, 'Skin tone').click()
  await expect(page.getByRole('dialog')).toContainText('#B37E60')
  await button(page, 'Done').click()
  await page.reload()
  await expect(button(page, 'View Train shirt')).toBeVisible()
  await expect(button(page, 'Update now')).toHaveCount(0)
})

test('another window can finish a draft before activation and never reloads without consent', async ({
  page,
  release,
  context,
}) => {
  await ready(page, release.url)
  const editor = await context.newPage()
  await ready(editor, release.url)
  await button(editor, 'Add piece').click()
  await editor.getByLabel('Piece name').fill('Draft blouse')
  release.publish()
  await check(page)
  await button(page, 'Update now').click()
  await expect(page.getByText(/another ATELIER window/)).toBeVisible()
  await edition(page, true)
  await expect(editor.getByLabel('Piece name')).toHaveValue('Draft blouse')
  await button(editor, 'Save piece').click()
  await expect(button(editor, 'View Draft blouse')).toBeVisible()
  await expect(button(page, 'View Draft blouse')).toBeVisible()
  await button(page, 'Update now').click()
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-original'))
  await edition(page, false)
  await expect(button(page, 'View Draft blouse')).toBeVisible()
  await edition(editor, true)
  await button(editor, 'Reload now').click()
  await editor.waitForFunction(() => !document.documentElement.hasAttribute('data-original'))
  await edition(editor, false)
  await expect(button(editor, 'View Draft blouse')).toBeVisible()
})

test('a broken download leaves the old version usable and can be retried after recovery', async ({
  page,
  release,
}) => {
  await ready(page, release.url)
  await button(page, 'Manage closet').click()
  release.publish(true)
  await button(page, 'Check for updates').click()
  await expect(page.getByRole('dialog')).toContainText(/Couldn’t (check|prepare)/)
  await edition(page, true)
  release.publish()
  await button(page, 'Check for updates').click()
  await button(page, 'Update now').click()
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-original'))
  await edition(page, false)
  await expect(button(page, 'Photograph your first piece')).toBeVisible()
})

test('reconnecting checks for new app files without interrupting a photo queue', async ({
  page,
  context,
  release,
}) => {
  await ready(page, release.url)
  await context.setOffline(true)
  await page
    .getByLabel('Garment photo')
    .setInputFiles(['public/garments/c1.jpg', 'public/garments/p1.jpg'])
  await expect(page.getByRole('dialog')).toContainText('Piece 1 of 2')
  release.publish()
  await context.setOffline(false)
  await page.waitForFunction(async () => !!(await navigator.serviceWorker.ready).waiting)
  await edition(page, true)
  await expect(page.locator('.version-prompt')).toHaveCount(0)
  await button(page, 'Quick save as Top').click()
  await expect(page.getByRole('dialog')).toContainText('Piece 2 of 2')
  await button(page, 'Quick save as Bottom').click()
  await expect(button(page, 'Closet (2)')).toBeVisible()
  await button(page, 'Manage closet').click()
  await button(page, 'Update now').click()
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-original'))
  await edition(page, false)
  await expect(button(page, 'Closet (2)')).toBeVisible()
  await expect(page.locator('main .current img')).toHaveCount(2)
})

test('the reload control fetches a new version on demand and also works offline with no update', async ({
  page,
  context,
  browserName,
  release,
}) => {
  await ready(page, `${release.url}#saved`)
  await context.setOffline(true)
  await button(page, 'Manage closet').click()
  await button(page, 'Reload app').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await edition(page, true)
  await expect(button(page, 'Saved (0)')).toHaveAttribute('aria-current', 'page')
  await button(page, 'Manage closet').click()
  // Wait for the reopened app to subscribe to updates before reconnecting.
  await expect(button(page, 'Check for updates')).toBeEnabled()
  await page.getByRole('combobox', { name: 'Language' }).selectOption('zh-CN')
  await expect(button(page, '检查更新')).toBeEnabled()
  await context.setOffline(false)
  if (browserName === 'firefox') {
    // After an offline reload, Playwright's Firefox changes navigator.onLine
    // without delivering the online event to the new document.
    await page.waitForFunction(() => navigator.onLine)
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
  }
  await expect(page.getByRole('dialog')).toContainText('已是最新版本。')
  await page.getByRole('combobox', { name: '语言' }).selectOption('en')
  await expect(page.getByRole('dialog')).toContainText('Your app is up to date.')
  release.publish()
  await button(page, 'Reload app').click()
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-original'))
  await edition(page, false)
  await expect(button(page, 'Saved (0)')).toHaveAttribute('aria-current', 'page')
})
test('an open and visible installed app checks hourly and keeps a compact update notice usable', async ({
  page,
  release,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.clock.install()
  await ready(page, release.url)
  release.publish()
  await page.clock.fastForward(60 * 60 * 1000 + 200)
  const accept = button(page, 'Update now')
  await expect(accept).toBeVisible()
  await expect(button(page, 'Later')).toBeInViewport({ ratio: 1 })
  await expect(accept).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
  await edition(page, true)
  await button(page, 'Later').click()
  await expect(accept).toHaveCount(0)
  await page.clock.fastForward(60 * 60 * 1000 + 200)
  await expect(accept).toHaveCount(0)
  await expect(button(page, 'Manage closet')).toHaveAttribute('data-update', 'true')
})

test('a second window can still make its first ZIP offline while deferring a reload', async ({
  page,
  context,
  release,
}) => {
  await ready(page, release.url)
  await button(page, 'Add without a photo').click()
  await page.getByLabel('Piece name').fill('Before the release')
  await button(page, 'Save piece').click()
  await expect(button(page, 'View Before the release')).toBeVisible()
  const other = await context.newPage()
  await ready(other, release.url)
  await expect(button(other, 'View Before the release')).toBeVisible()
  await page.bringToFront()
  release.publish()
  await check(page)
  await button(page, 'Update now').click()
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-original'))
  await edition(page, false)
  await context.setOffline(true)
  await other.bringToFront()
  await button(other, 'Later').click()
  await edition(other, true)
  await button(other, 'Manage closet').click()
  const download = other.waitForEvent('download', { timeout: 4000 })
  await button(other, 'Download backup').click()
  const zip = await download
  expect(zip.suggestedFilename()).toMatch(/\.zip$/)
  await other.getByLabel('Restore backup').setInputFiles(await zip.path())
  await expect(other.getByText('Nothing new to add')).toBeVisible()
  await edition(other, true)
})

test('an unreachable host reports a failed check but still reloads the local app and wardrobe', async ({
  page,
  release,
}) => {
  await ready(page, release.url)
  await button(page, 'Add without a photo').click()
  await page.getByLabel('Piece name').fill('Local only')
  await button(page, 'Save piece').click()
  await expect(button(page, 'View Local only')).toBeVisible()
  await button(page, 'Closet (1)').click()
  await button(page, 'Manage closet').click()
  release.disconnect()
  expect(await page.evaluate(() => navigator.onLine)).toBe(true)
  await button(page, 'Check for updates').click()
  await expect(page.getByRole('dialog')).toContainText('Couldn’t check for updates')
  await button(page, 'Reload app').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('status')).toContainText('Wardrobe reloaded')
  await edition(page, true)
  await expect(page).toHaveURL(`${release.url}#closet`)
  await expect(button(page, 'Top · Casual Local only')).toBeVisible()
})

test('a stalled update check releases the controls and lets the user reopen the cached version', async ({
  page,
  release,
}) => {
  await page.clock.install()
  await ready(page, release.url)
  await button(page, 'Manage closet').click()
  release.disconnect(true)
  await button(page, 'Check for updates').click()
  await expect(page.getByRole('dialog')).toContainText('Checking for updates')
  await page.clock.fastForward(10000)
  await expect(page.getByRole('dialog')).toContainText('Couldn’t check for updates')
  await expect(button(page, 'Check for updates')).toBeEnabled()
  await button(page, 'Reload app').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await edition(page, true)
  await expect(button(page, 'Photograph your first piece')).toBeVisible()
})

test('Reload app can start directly on a network with no route to the host', async ({
  page,
  release,
}) => {
  await ready(page, `${release.url}#saved`)
  await button(page, 'Manage closet').click()
  release.disconnect()
  await button(page, 'Reload app').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('status')).toContainText('Wardrobe reloaded')
  await edition(page, true)
  await expect(button(page, 'Saved (0)')).toHaveAttribute('aria-current', 'page')
})
