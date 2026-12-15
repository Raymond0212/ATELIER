import { readFile } from 'node:fs/promises'
import { expect, type Page, test } from '@playwright/test'
import { strFromU8, unzipSync } from 'fflate'
import { initial } from '../../src/domain/collection'
import type { ColorProfile, Piece, Wardrobe } from '../../src/domain/types'
import { seed } from './fixtures'

const top: Piece = {
  id: 'bone',
  name: 'Bone tee',
  category: 'top',
  colors: ['#e1c2af'],
  tone: 'earth',
  photo: null,
  style: 'casual',
  weather: 'mild',
}
const other: Piece = { ...top, id: 'navy', name: 'Ink knit', colors: ['#172837'] }
const bottom: Piece = {
  ...top,
  id: 'gray',
  name: 'Gray denim',
  category: 'bottom',
  colors: ['#818181'],
}
const state: Wardrobe = {
  ...initial,
  outfit: { ...initial.outfit, top: 'bone', bottom: 'gray' },
  closet: [top, other, bottom],
}
const profile: ColorProfile = { swatch: '#d8ab90', effect: 'bold', warmth: 'any' }
function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}
async function edit(page: Page) {
  await page.getByRole('button', { name: /^(Read The Edit|Open The Edit)$/ }).click()
  await button(page, 'My colors').click()
  return page.getByRole('dialog')
}
async function savedProfile(page: Page) {
  return page.evaluate(
    () =>
      new Promise<{ profile: unknown; photos: number }>((resolve, reject) => {
        const io = indexedDB.open('atelier')
        io.onerror = () => reject(io.error)
        io.onsuccess = () => {
          const db = io.result
          const tx = db.transaction(['state', 'photos'])
          const row = tx.objectStore('state').get('current')
          const photos = tx.objectStore('photos').count()
          tx.oncomplete = () => {
            db.close()
            resolve({ profile: row.result?.wardrobe.profile ?? null, photos: photos.result })
          }
        }
      }),
  )
}
async function sampleFile(page: Page) {
  const uri = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 360
    canvas.height = 420
    const ctx = canvas.getContext('2d')
    if (!ctx) throw Error('Canvas unavailable')
    ctx.fillStyle = '#d8ab90'
    ctx.fillRect(0, 0, 360, 420)
    ctx.fillStyle = '#422a1e'
    ctx.fillRect(0, 0, 90, 420)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(178, 208, 3, 3)
    return canvas.toDataURL()
  })
  return {
    name: 'private.png',
    mimeType: 'image/png',
    buffer: Buffer.from(uri.split(',')[1], 'base64'),
  }
}
test('pick a swatch, compare real colors, personalize Best Fit and remove it without changing the look', async ({
  page,
}) => {
  await seed(page, state)
  await page.goto('/')
  const dialog = await edit(page)
  await expect(button(page, 'Compare colors')).toBeDisabled()
  await dialog.getByLabel('Skin swatch hex').fill('#d8ab90')
  await button(page, 'Compare colors').click()
  await button(page, 'Bold').click()
  await expect(dialog.locator('.drape-pair').getByText('Ink knit', { exact: true })).toBeVisible()
  await expect(dialog.getByText(/darker than your skin swatch/)).toBeVisible()
  await button(page, 'Use in Best Fit').click()
  await expect(dialog).toHaveAccessibleName('The Edit')
  await button(page, 'Close').click()
  await expect(button(page, 'View Bone tee')).toBeVisible()
  await button(page, 'Best Fit').click()
  await expect(button(page, 'View Ink knit')).toBeVisible()
  await page.reload()
  await expect(button(page, 'View Ink knit')).toBeVisible()
  await page.getByRole('button', { name: /Explain .*match/i }).click()
  await expect(dialog).toContainText(/darker than your skin swatch/)
  await button(page, 'My colors').click()
  await expect(button(page, 'Bold')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Remove my colors').click()
  await button(page, 'Remove swatch').click()
  await expect(dialog).toHaveAccessibleName(/match/i)
  await expect(dialog).not.toContainText(/darker than your skin swatch/)
  await button(page, 'Close').click()
  await expect(button(page, 'View Ink knit')).toBeVisible()
  expect(await savedProfile(page)).toEqual({ profile: null, photos: 0 })
})
test('compare a dress and a locked top against the exact custom swatch without changing the outfit', async ({
  page,
}) => {
  const dress: Piece = {
    ...top,
    category: 'dress',
    id: 'dress',
    name: 'Midnight dress',
    colors: ['#142035'],
  }
  await seed(page, { ...state, closet: [dress, ...state.closet], locks: ['top'] })
  await page.goto('/')
  const dialog = await edit(page)
  await dialog.getByLabel('Skin swatch hex').fill('#D7AE96')
  await expect(dialog).toContainText('Closest swatch · Neutral 2')
  await expect(dialog.getByRole('button', { name: /Neutral 2 of/ })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  await button(page, 'Compare colors').click()
  await expect(dialog).toContainText('#D7AE96')
  const left = dialog.getByLabel('Compare left fabric')
  const right = dialog.getByLabel('Compare right fabric')
  await expect(left).toHaveValue('bone')
  await right.selectOption('dress')
  await expect(dialog.locator('.drape').last()).toContainText('Bold contrast')
  await expect(dialog.locator('.drape').first()).toContainText('Soft contrast')
  await expect(dialog.locator('.frame-note')).toContainText('Midnight dress')
  await left.selectOption('navy')
  await button(page, 'Soft').click()
  await expect(right).toHaveValue('dress')
  await expect(button(page, 'Use in Best Fit')).toBeInViewport({ ratio: 0.95 })
  await expect(left).toHaveValue('navy')
  await button(page, 'Use in Best Fit').click()
  await button(page, 'Close').click()
  await expect(button(page, 'Unlock top')).toBeVisible()
  await expect(button(page, 'View Bone tee')).toBeVisible()
  expect(await savedProfile(page)).toEqual({
    profile: { swatch: '#d7ae96', effect: 'soft', warmth: 'any' },
    photos: 0,
  })
})

test('dragging a skin sample magnifies the target and commits just the release position', async ({
  page,
}) => {
  await page.goto('/')
  const dialog = await edit(page)
  await dialog.getByLabel('Skin tone photo').setInputFiles(await sampleFile(page))
  const target = button(page, 'Sample skin tone')
  await target.waitFor()
  const box = await target.boundingBox()
  if (!box) throw Error('no sample stage')
  await page.mouse.move(box.x + box.width * 0.1, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.71, box.y + box.height / 2, { steps: 7 })
  await expect(dialog.locator('.sample-loupe')).toBeVisible()
  await expect(dialog.locator('.sample-target.mark')).toHaveCount(0)
  await page.mouse.up()
  await expect(dialog.locator('.sample-loupe')).toHaveCount(0)
  await expect(dialog.locator('.sample-target.mark')).toHaveCount(1)
  await expect(dialog).toContainText('#D8AB90')
  await expect(dialog).toContainText('Closest swatch · Neutral 2')
  await button(page, 'Use swatch').click()
  await button(page, 'Hide photo').click()
  await expect(dialog.locator('canvas')).toHaveCount(0)
  await button(page, 'Show photo').click()
  await expect(dialog.locator('canvas')).toHaveCount(2)
  await button(page, 'Close').click()
  expect(await savedProfile(page)).toEqual({ profile: null, photos: 0 })
})

test('a front camera photo is sampled only where tapped, can be corrected and stays out of storage offline', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await context.setOffline(true)
  await page.reload()
  const dialog = await edit(page)
  await page.evaluate(() => document.fonts.ready.then(() => true))
  const requests: string[] = []
  page.on('request', (req) => {
    if (req.url().startsWith('http')) requests.push(req.url())
  })
  const input = dialog.getByLabel('Skin tone camera')
  await expect(input).toHaveAttribute('capture', 'user')
  await input.setInputFiles(await sampleFile(page))
  const sample = button(page, 'Sample skin tone')
  await expect(sample).toBeVisible()
  const box = await sample.boundingBox()
  if (!box) throw Error('No sampling canvas')
  const click = (x: number) => sample.click({ position: { x: x * box.width, y: box.height * 0.5 } })
  await click(0.5)
  await expect(dialog.getByText('#D8AB90', { exact: true })).toBeVisible()
  await click(0.1)
  await expect(dialog).toContainText(/lighting varies/i)
  await button(page, 'Undo sample').click()
  await expect(dialog).not.toContainText(/lighting varies/i)
  await button(page, 'Use swatch').click()
  await button(page, 'Warm').click()
  await button(page, 'Soft').click()
  await button(page, 'Use in Best Fit').click()
  await expect(dialog).toHaveAccessibleName('The Edit')
  expect(await savedProfile(page)).toEqual({
    profile: { ...profile, effect: 'soft', warmth: 'warm' },
    photos: 0,
  })
  expect(requests).toEqual([])
  await page.reload()
  const back = await edit(page)
  await expect(back).toContainText('#D8AB90')
  await expect(button(page, 'Soft')).toHaveAttribute('aria-pressed', 'true')
  await expect(back.locator('canvas')).toHaveCount(0)
})
test('profile export is opt-in, the only included personal fields are a color and preferences', async ({
  page,
}) => {
  await seed(page, { ...state, profile })
  await page.goto('/#closet')
  await button(page, 'Manage closet').click()
  async function download() {
    const pending = page.waitForEvent('download')
    await button(page, 'Download backup').click()
    const file = await pending
    const zip = unzipSync(await readFile(await file.path()))
    return JSON.parse(strFromU8(zip['wardrobe.json'])).wardrobe
  }
  expect((await download()).profile).toBeUndefined()
  await page.getByRole('checkbox', { name: /Include my skin swatch/ }).check()
  expect((await download()).profile).toEqual(profile)
  await button(page, 'Close').click()
  await button(page, 'Manage closet').click()
  await expect(page.getByRole('checkbox', { name: /Include my skin swatch/ })).not.toBeChecked()
})
test('invalid images stay recoverable, keyboard sampling works and closing cancels without saving', async ({
  page,
}) => {
  await page.goto('/')
  const dialog = await edit(page)
  const input = dialog.getByLabel('Skin tone photo')
  await input.setInputFiles({
    name: 'broken.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('broken'),
  })
  await expect(dialog.getByRole('alert')).toContainText(/could not be opened/i)
  await button(page, 'Choose another photo').click()
  await input.setInputFiles(await sampleFile(page))
  const buttonStage = button(page, 'Sample skin tone')
  await buttonStage.press('ArrowRight')
  await buttonStage.press('Enter')
  await expect(dialog).toContainText('#D8AB90')
  await button(page, 'Use swatch').click()
  await button(page, 'Close').click()
  await expect(dialog).toHaveAccessibleName('The Edit')
  expect(await savedProfile(page)).toEqual({ profile: null, photos: 0 })
})

test('preview a personal color in an outfit offline, go back, apply it explicitly and undo', async ({
  page,
  context,
}) => {
  await seed(page, {
    ...state,
    closet: [...state.closet, { ...top, id: 'blush', name: 'Blush', colors: ['#f5cfbf'] }],
  })
  await page.goto('/')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  const dialog = await edit(page)
  const tap = (name: string) => button(page, name).click()
  await dialog.getByLabel('Skin swatch hex').fill(profile.swatch)
  await tap('Compare colors')
  await tap('Bold')
  const preview = button(page, 'Preview a look with Ink knit')
  await expect(preview).toBeVisible({ timeout: 2000 })
  await dialog.getByLabel('Compare right fabric').selectOption('navy')
  await preview.click()
  await expect(dialog).toHaveAccessibleName('Plan a look')
  await expect(dialog.locator('.plan-anchor')).toContainText('Ink knit')
  await expect(dialog.locator('.why-plan')).toContainText('darker than your skin swatch')
  expect(await savedProfile(page)).toEqual({ profile: null, photos: 0 })
  await tap('Cancel')
  await expect(dialog).toHaveAccessibleName('My colors')
  await expect(button(page, 'Bold')).toHaveAttribute('aria-pressed', 'true')
  await expect(dialog.getByLabel('Compare right fabric')).toHaveValue('navy')
  await preview.click()
  await tap('Save colors & use look')
  await expect(dialog).toHaveCount(0)
  await expect(button(page, 'View Ink knit')).toBeVisible()
  expect(await savedProfile(page)).toEqual({ profile, photos: 0 })
  await tap('Undo')
  await expect(button(page, 'View Bone tee')).toBeVisible()
  await page.reload()
  expect(await savedProfile(page)).toEqual({ profile: null, photos: 0 })
})

test('a locked top can be compared with a dress but cannot be silently displaced by a preview', async ({
  page,
}) => {
  const dress: Piece = { ...other, id: 'slip', name: 'Night dress', category: 'dress' }
  await seed(page, { ...state, profile, locks: ['top'], closet: [dress, ...state.closet] })
  await page.goto('/')
  const dialog = await edit(page)
  await dialog.getByLabel('Compare right fabric').selectOption('slip')
  await expect(dialog).toContainText('Unlock your top')
  await expect(button(page, 'Preview a look with Night dress')).toHaveCount(0)
  await button(page, 'Reset comparison').click()
  await button(page, 'Preview a look with Bone tee').click()
  await expect(button(page, 'Use this look')).toBeVisible()
  await expect(button(page, 'Save colors & use look')).toHaveCount(0)
  await button(page, 'Use this look').click()
  await expect(button(page, 'Unlock top')).toBeVisible()
})
