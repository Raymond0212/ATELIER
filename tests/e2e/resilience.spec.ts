import { expect, type Page } from '@playwright/test'
import { test } from './fixtures'

async function addPiece(page: Page, name: string, photo?: string) {
  await page.getByRole('button', { name: 'Add piece' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Piece name').fill(name)
  if (photo) {
    await dialog.getByLabel('Garment photo').setInputFiles(photo)
    await dialog.getByRole('button', { name: 'Use photo', exact: true }).click()
  }
  await dialog.getByRole('button', { name: 'Save piece' }).click()
  await expect(dialog).toHaveCount(0)
}

test('storage denial is visible and the temporary wardrobe is still usable and exportable', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', {
      get: () => {
        throw new DOMException('Blocked', 'SecurityError')
      },
    })
  })
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('only in this tab')
  await addPiece(page, 'Wool shirt', 'public/garments/c1.jpg')
  await expect(
    page.getByRole('button', { name: 'View Wool shirt' }).locator('img'),
  ).toHaveAttribute('src', /^blob:/)
  await page.getByRole('button', { name: 'Add piece', exact: true }).click()
  await page.getByLabel('Category').selectOption('bottom')
  await page.getByLabel('Piece name').fill('Winter trousers')
  await page.getByRole('button', { name: 'Save piece' }).click()
  await page.getByRole('button', { name: 'Save look' }).click()
  await expect(page.getByRole('button', { name: 'Saved (1)' })).toBeVisible()
  await page.getByRole('button', { name: /^Closet/ }).click()
  await page.getByRole('button', { name: 'Manage closet' }).click()
  await expect(page.getByRole('dialog')).toContainText('before closing this tab')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download backup' }).click()
  const backup = await download
  expect(backup.suggestedFilename()).toMatch(/\.zip$/)
  await page.getByLabel('Compare backup').setInputFiles(await backup.path())
  await expect(page.getByRole('dialog')).toContainText('Compared with the temporary wardrobe')
  await expect(page.getByRole('dialog')).toContainText('This backup matches')
  await page.reload()
  await expect(page.getByRole('button', { name: /^Closet/ })).toContainText('0')
})

test('a browser without randomUUID can still save local pieces and looks', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(crypto, 'randomUUID', { value: undefined }))
  await page.goto('/')
  await addPiece(page, 'Rain jacket')
  await page.getByRole('button', { name: 'Save look' }).click()
  await expect(page.getByRole('button', { name: 'Unsave look' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'View Rain jacket' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Unsave look' })).toBeVisible()
})

test('an open draft cannot overwrite changes to the same piece in another tab', async ({
  page,
  context,
}) => {
  await page.goto('/')
  const other = await context.newPage()
  await other.goto('/')
  for (const tab of [page, other]) {
    await tab.getByRole('button', { name: 'View Olive Twill Overshirt' }).click()
    await tab.getByRole('button', { name: 'Edit piece' }).click()
  }
  await page.getByLabel('Piece name').fill('Unfinished draft')
  await other.getByLabel('Piece name').fill('Updated elsewhere')
  await other.getByRole('button', { name: 'Save changes' }).click()
  await expect(other.getByRole('dialog')).toHaveCount(0)
  await page.bringToFront()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('alert')).toContainText('another window')
  await expect(dialog.getByLabel('Piece name')).toHaveValue('Unfinished draft')
  await expect(dialog.getByRole('button', { name: 'Save changes' })).toBeDisabled()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('button', { name: 'View Updated elsewhere' })).toBeVisible()
})

test('switching a look in a second tab does not invalidate an unrelated draft', async ({
  page,
  context,
}) => {
  await page.goto('/')
  const other = await context.newPage()
  await other.goto('/')
  await page.getByRole('button', { name: 'View Olive Twill Overshirt' }).click()
  await page.getByRole('button', { name: 'Edit piece' }).click()
  await page.getByLabel('Piece name').fill('Work shirt')
  await other.getByRole('button', { name: 'Next bottom' }).click()
  await expect(other.getByRole('button', { name: 'View Raw Indigo Selvedge' })).toBeVisible()
  await page.bringToFront()
  await expect(page.locator('#view-bottom')).toHaveAttribute(
    'aria-label',
    'View Raw Indigo Selvedge',
  )
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByRole('button', { name: 'View Work shirt' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'View Raw Indigo Selvedge' })).toBeVisible()
})

// Hold a real transaction while the user acts. This makes a slow storage device
// reproducible without replacing the app's IndexedDB implementation.
async function holdStorage(page: Page) {
  return page.evaluateHandle(
    () =>
      new Promise<() => void>((resolve, reject) => {
        const open = indexedDB.open('atelier')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const db = open.result
          const tx = db.transaction('state', 'readwrite')
          tx.oncomplete = () => db.close()
          const store = tx.objectStore('state')
          const until = Date.now() + 7000
          let waiting = true
          function read() {
            store.get('current').onsuccess = () => {
              if (waiting && Date.now() < until) read()
            }
          }
          read()
          resolve(() => {
            waiting = false
          })
        }
      }),
  )
}

test('copying a calendar outfit warns on unload until the wear is safely stored', async ({
  page,
}) => {
  const button = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: typeof name === 'string' })
  const guarded = () =>
    page.evaluate(() => !dispatchEvent(new Event('beforeunload', { cancelable: true })))
  await page.goto('/#calendar')
  await button('Previous week').click()
  await button('Wore this').click()
  await expect(button('Remove from calendar')).toBeVisible()
  await button('Today').click()
  await button('Search calendar').click()
  await button(/^Use on /).click()
  const release = await holdStorage(page)
  try {
    await button('Wore today').click()
    await expect(button('Wore today')).toBeDisabled()
    expect(await guarded()).toBe(true)
    await expect(button('Remove from calendar')).toHaveCount(0)
  } finally {
    await release.evaluate((unlock) => unlock())
    await release.dispose()
  }
  await expect(button('Remove from calendar')).toBeVisible()
  await expect.poll(guarded).toBe(false)
  await page.reload()
  await button('Search calendar').click()
  await expect(page.getByRole('dialog')).toContainText('2 dates')
})

test('bookmark, swipe and lock compose while a slow device is writing', async ({ page }) => {
  await page.goto('/')
  const save = page.getByRole('button', { name: 'Save look', exact: true })
  await expect(save).toBeVisible()
  const release = await holdStorage(page)
  try {
    await save.click()
    await page.getByRole('button', { name: 'Next top' }).click()
    await expect(page.getByRole('button', { name: 'View Crisp White Oxford' })).toBeVisible()
    await page.getByRole('button', { name: 'Lock top' }).click()
    await expect(page.getByRole('button', { name: 'Locking top' })).toHaveAttribute(
      'aria-busy',
      'true',
    )
    await expect(page.getByRole('button', { name: 'Unlock top' })).toHaveCount(0)
  } finally {
    await release.evaluate((unlock) => unlock())
    await release.dispose()
  }
  await expect(page.getByRole('status')).toContainText('Top locked')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Unlock top' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'View Crisp White Oxford' })).toBeVisible()
  await page.getByRole('button', { name: 'Saved (1)' }).click()
  await expect(page.getByRole('heading', { name: 'Olive Twill Overshirt' })).toBeVisible()
})

test('Best Fit waits for the chosen outfit to be durable before presenting it', async ({
  page,
}) => {
  await page.goto('/')
  const best = page.getByRole('button', { name: 'Best Fit' })
  await expect(best).toBeVisible()
  const names = () =>
    page
      .locator('.current')
      .evaluateAll((items) => items.map((el) => el.getAttribute('aria-label')))
  const initial = await names()
  const release = await holdStorage(page)
  try {
    await best.click()
    await expect(best).toHaveAttribute('aria-busy', 'true')
    expect(await names()).toEqual(initial)
    await expect(page.getByRole('button', { name: 'Save look' })).toBeDisabled()
  } finally {
    await release.evaluate((unlock) => unlock())
    await release.dispose()
  }
  await expect(best).toHaveAttribute('aria-busy', 'false')
  const result = await names()
  expect(result).not.toEqual(initial)
  await page.reload()
  await expect(best).toBeVisible()
  expect(await names()).toEqual(result)
})

test('the bookmark confirms only after the device has stored the look', async ({ page }) => {
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(button('Save look')).toBeVisible()
  const release = await holdStorage(page)
  try {
    await button('Save look').click()
    await expect(button('Saving look')).toHaveAttribute('aria-busy', 'true')
    await expect(button('Saved (0)')).toBeVisible()
    await expect(button('Unsave look')).toHaveCount(0)
  } finally {
    await release.evaluate((unlock) => unlock())
    await release.dispose()
  }
  await expect(button('Unsave look')).toBeVisible()
  await expect(button('Saved (1)')).toBeVisible()
  await page.reload()
  await expect(button('Unsave look')).toBeVisible()
})

test('a blocked storage read offers a temporary session without overwriting stored data', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Save look' }).click()
  await expect(page.getByRole('button', { name: 'Saved (1)' })).toBeVisible()
  const other = await context.newPage()
  const release = await holdStorage(page)
  try {
    await other.goto('/')
    await expect(other.getByRole('status')).toContainText('Opening your wardrobe')
    await other.getByRole('button', { name: 'Use a temporary closet' }).click()
    await expect(other.getByRole('alert')).toContainText('only in this tab')
  } finally {
    await release.evaluate((unlock) => unlock())
    await release.dispose()
  }
  await addPiece(other, 'Temporary jumper')
  await expect(other.getByRole('button', { name: 'View Temporary jumper' })).toBeVisible()
  await other.reload()
  await expect(other.getByRole('button', { name: 'Saved (1)' })).toBeVisible()
  await expect(other.getByRole('button', { name: 'Closet (10)' })).toBeVisible()
  await expect(other.getByRole('alert')).toHaveCount(0)
})

test('blocked tab messaging leaves local storage usable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'BroadcastChannel', {
      value: class {
        constructor() {
          throw new DOMException('Disabled', 'SecurityError')
        }
      },
    })
  })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Best Fit' })).toBeVisible()
  await addPiece(page, 'Linen blazer')
  await page.reload()
  await expect(page.getByRole('button', { name: 'View Linen blazer' })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('Undo keeps the current look visible until storage has accepted the earlier pieces', async ({
  page,
}) => {
  await page.goto('/')
  const tap = (name: string) => page.getByRole('button', { name, exact: true }).click()
  const names = () =>
    page.locator('.current').evaluateAll((list) => list.map((n) => n.getAttribute('aria-label')))
  await page.locator('.current').first().waitFor()
  const start = await names()
  await tap('Closet (10)')
  await page.locator('.closet-item').filter({ hasText: 'Crisp White Oxford' }).click()
  await tap('Build around this piece')
  await tap('Use this look')
  await page.getByRole('button', { name: 'Undo' }).waitFor()
  const changed = await names()
  expect(changed).not.toEqual(start)
  const release = await holdStorage(page)
  try {
    await tap('Undo')
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    )
    expect(await names()).toEqual(changed)
  } finally {
    await release.evaluate((f) => f())
    await release.dispose()
  }
  await expect.poll(names).toEqual(start)
  await page.reload()
  await expect.poll(names).toEqual(start)
})

test('a missing app script has a recovery path which preserves local clothes', async ({ page }) => {
  await page.route('**/assets/index-*.js', (route) => route.abort())
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Reload ATELIER' })).toBeVisible({ timeout: 7000 })
  await page.unroute('**/assets/index-*.js')
  await page.getByRole('link', { name: 'Reload ATELIER' }).click()
  await expect(page.getByRole('button', { name: 'Closet (10)' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Reload ATELIER' })).toHaveCount(0)
})
test('returning from a suspended page re-reads saved items when messaging is unavailable', async ({
  page,
  context,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'BroadcastChannel', { value: undefined })
  })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Closet (10)' })).toBeVisible()
  const other = await context.newPage()
  await other.goto('/')
  await addPiece(other, 'Added while suspended')
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
  )
  await expect(page.getByRole('button', { name: 'Closet (11)' })).toBeVisible()
})
