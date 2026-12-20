import { readFile } from 'node:fs/promises'
import { expect, type Page, test } from '@playwright/test'
import { initial } from '../../src/domain/collection'
import type { Piece } from '../../src/domain/types'
import { saveLook } from '../../src/domain/wardrobe'
import { createBackup, readBackup } from '../../src/storage/backup'
import { seed } from './fixtures'

const dress: Piece = {
  name: 'Garden dress',
  id: 'dress',
  category: 'dress',
  tone: 'warm',
  style: 'smart',
  weather: 'mild',
  colors: ['#73498c', '#95be79'],
  seasons: ['summer'],
  occasions: ['travel'],
  photo: null,
}
const other: Piece = { ...dress, id: 'secret', name: 'Private garment', category: 'top' }
const state = saveLook(
  {
    ...initial,
    closet: [dress, other],
    outfit: { ...initial.outfit, dress: dress.id },
    locks: ['dress'],
    profile: { swatch: '#b39568', effect: 'bold', warmth: 'cool' },
  },
  'Party',
)
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()

async function replacePhoto(page: Page, image: string, confirm = false) {
  const photo = await readFile(`public/garments/${image}.jpg`)
  const item = { ...dress, photo: 'same-image' }
  const wardrobe = { ...initial, closet: [item], outfit: { ...initial.outfit, dress: item.id } }
  const zip = await createBackup(wardrobe, async () => new Blob([photo], { type: 'image/jpeg' }))
  await page.goto('/#closet')
  await press(page, 'Manage closet')
  await page.getByLabel('Restore backup').setInputFiles({
    name: 'photos.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(await zip.arrayBuffer()),
  })
  await press(page, 'Replace wardrobe')
  if (confirm) await press(page, 'Confirm replacement')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.closet-item img')).toHaveAttribute('src', /^blob:/)
  return photo
}

async function downloadSelection(page: Page) {
  const pending = page.waitForEvent('download')
  await press(page, 'Download selection')
  const path = await (await pending).path()
  return readBackup(new Blob([await readFile(path)]))
}

async function preview(page: Page) {
  await press(page, 'Select pieces')
  await press(page, 'Select all shown')
  await press(page, 'Export selected')
  await expect(page.locator('.selection-summary img')).toHaveAttribute('src', /^blob:/)
}

test('a replacement between selecting pieces and opening the panel also needs review', async ({
  page,
  context,
}) => {
  await replacePhoto(page, 'c1')
  await press(page, 'Select pieces')
  await press(page, 'Select all shown')
  const photo = page.locator('.closet-item img')
  const first = await photo.getAttribute('src')
  const other = await context.newPage()
  await replacePhoto(other, 'c2', true)
  await page.bringToFront()
  await expect(photo).not.toHaveAttribute('src', first ?? '')
  await press(page, 'Export selected')
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('alert')).toContainText('Your wardrobe changed')
  await expect(dialog.getByRole('button', { name: 'Download selection' })).toBeDisabled()
  await other.close()
})

test('a replacement using the same photo ID needs a fresh review before export', async ({
  page,
  context,
}) => {
  await replacePhoto(page, 'c1')
  await preview(page)
  const other = await context.newPage()
  const newer = await replacePhoto(other, 'c2', true)
  await page.bringToFront()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('alert')).toContainText('Your wardrobe changed')
  await expect(dialog.getByRole('button', { name: 'Download selection' })).toBeDisabled()
  await press(page, 'Review selection')
  const shown = page.locator('.selection-summary img')
  await expect(shown).toHaveAttribute('src', /^blob:/)
  const displayed = await shown.evaluate(async (img: HTMLImageElement) =>
    Array.from(new Uint8Array(await (await fetch(img.src)).arrayBuffer())),
  )
  expect(Buffer.from(displayed)).toEqual(newer)
  const data = await downloadSelection(page)
  expect(data.selection).toBe(true)
  const photo = data.photos.get('same-image')
  if (!photo) throw new Error('Selection is missing the reviewed photo')
  expect(Buffer.from(await photo.arrayBuffer())).toEqual(newer)
  await other.close()
})

test('changing the wardrobe while a ZIP is being assembled cancels the download without tab messaging', async ({
  page,
  context,
}) => {
  await page.addInitScript(() => Reflect.deleteProperty(window, 'BroadcastChannel'))
  await replacePhoto(page, 'c1')
  await preview(page)
  const downloads: string[] = []
  page.on('download', (file) => downloads.push(file.suggestedFilename()))
  await page.evaluate(() => {
    const read = Blob.prototype.arrayBuffer
    Blob.prototype.arrayBuffer = async function () {
      if (this.type === 'image/jpeg') {
        Blob.prototype.arrayBuffer = read
        document.body.dataset.reading = 'true'
        await new Promise<void>((resolve) =>
          window.addEventListener('resume-photo', () => resolve(), { once: true }),
        )
      }
      return read.call(this)
    }
  })
  await press(page, 'Download selection')
  await expect(page.locator('body')).toHaveAttribute('data-reading', 'true')
  const other = await context.newPage()
  await replacePhoto(other, 'c2', true)
  await page.evaluate(() => window.dispatchEvent(new Event('resume-photo')))
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('alert')).toContainText('Your wardrobe changed')
  await expect(dialog.getByRole('button', { name: 'Download selection' })).toBeDisabled()
  await expect(dialog.getByRole('button', { name: 'Review selection' })).toBeEnabled()
  expect(downloads).toEqual([])
  await other.close()
})

test('reviewing a changed selection requires opting back into saved looks', async ({
  page,
  context,
}) => {
  await seed(page, state)
  await page.goto('/#closet')
  await press(page, 'Select pieces')
  await press(page, 'Select all shown')
  await press(page, 'Export selected')
  const dialog = page.getByRole('dialog')
  const include = dialog.getByRole('checkbox', { name: /Include 1 saved look/ })
  await include.check()
  const other = await context.newPage()
  await other.goto('/#saved')
  await press(other, 'Rename Party')
  await other.getByLabel('Look name').fill('Private event')
  await press(other, 'Save name')
  await expect(other.getByRole('heading', { name: 'Private event' })).toBeVisible()
  await page.bringToFront()
  await expect(dialog.getByRole('alert')).toContainText('Your wardrobe changed')
  await press(page, 'Review selection')
  await expect(include).not.toBeChecked()
  const data = await downloadSelection(page)
  expect(data.wardrobe.saved).toEqual([])
  await other.close()
})

test('a small export carries a chosen complete look offline, excludes the profile and can only add to another closet', async ({
  page,
  browser,
  context,
}, testInfo) => {
  await seed(page, state)
  await page.goto('/#closet')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await press(page, 'Select pieces')
  await page.locator('.closet-item').filter({ hasText: 'Garden dress' }).click()
  await press(page, 'Export selected')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('1 piece')
  await expect(dialog).not.toContainText('Private garment')
  const include = dialog.getByRole('checkbox', { name: /Include 1 saved look/ })
  await expect(include).not.toBeChecked()
  await include.check()
  const part = page.waitForEvent('download')
  await press(page, 'Download selection')
  const path = testInfo.outputPath('selection.zip')
  await (await part).saveAs(path)
  await expect(dialog).toHaveCount(0)
  const data = await readBackup(new Blob([await readFile(path)]))
  expect(data.selection).toBe(true)
  expect(data.wardrobe.profile).toBeUndefined()
  expect(data.wardrobe.closet).toEqual([dress])
  expect(data.wardrobe.saved.map((l) => l.name)).toEqual(['Party'])
  const target = await browser.newPage()
  try {
    await seed(target, {
      ...initial,
      closet: [other],
      outfit: { ...initial.outfit, top: other.id },
      locks: ['top'],
    })
    await target.goto('/#closet')
    await press(target, 'Manage closet')
    await target.getByLabel('Restore backup').setInputFiles(path)
    await expect(target.getByRole('dialog')).toContainText('Selected pieces')
    await expect(target.getByRole('button', { name: 'Replace wardrobe' })).toHaveCount(0)
    await press(target, 'Add new items')
    await expect(target.getByRole('dialog')).toHaveCount(0)
    await target.reload()
    await expect(target.locator('main')).toContainText('Private garment')
    await expect(target.locator('main')).toContainText('Garden dress')
    await press(target, 'Lookbook')
    await expect(target.getByRole('button', { name: 'Unlock top' })).toBeVisible()
    await press(target, 'Saved (1)')
    await expect(target.locator('main')).toContainText('Party')
  } finally {
    await target.close()
  }
})

test('an archive selection includes its image and stays archived on import to an empty closet', async ({
  page,
  browser,
}, testInfo) => {
  await page.goto('/')
  await page.getByLabel('Garment photo').setInputFiles('public/garments/c1.jpg')
  await press(page, 'Use photo')
  await page.getByLabel('Piece name').fill('Red linen')
  await press(page, 'Save piece')
  await press(page, 'Closet (1)')
  await press(page, 'Select pieces')
  await press(page, 'Select all shown')
  await press(page, 'Archive selected')
  await press(page, 'Archive 1 piece')
  await press(page, 'Archived (1)')
  await press(page, 'Select pieces')
  await press(page, 'Select all shown')
  await press(page, 'Export selected')
  const part = page.waitForEvent('download')
  await press(page, 'Download selection')
  const path = testInfo.outputPath('archive.zip')
  await (await part).saveAs(path)
  const data = await readBackup(new Blob([await readFile(path)]))
  expect(data.photos.size).toBe(1)
  expect(data.wardrobe.archived?.[0].name).toBe('Red linen')
  const target = await browser.newPage()
  try {
    await target.goto('/#closet')
    await press(target, 'Manage closet')
    await target.getByLabel('Restore backup').setInputFiles(path)
    await press(target, 'Add new items')
    await expect(target.getByRole('dialog')).toHaveCount(0)
    await expect(target.getByRole('button', { name: 'Closet (0)' })).toBeVisible()
    await press(target, 'Archived (1)')
    await expect(target.locator('main')).toContainText('Red linen')
    await target.locator('.closet-item img').evaluate((el) => (el as HTMLImageElement).decode())
  } finally {
    await target.close()
  }
})
