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
async function setup(page: Page) {
  await button(page, 'Skin tone').click()
  return page.getByRole('dialog')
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
  const dialog = await setup(page)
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
  const dialog = await setup(page)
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
  await expect(dialog).toHaveCount(0)
  expect(await savedProfile(page)).toEqual({
    profile: { ...profile, effect: 'soft', warmth: 'warm' },
    photos: 0,
  })
  expect(requests).toEqual([])
  await page.reload()
  const back = await setup(page)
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
  const dialog = await setup(page)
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
  await expect(dialog).toHaveCount(0)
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

test('a guided drape test distinguishes temperature, value and intensity, then saves only the chosen settings offline', async ({
  page,
  context,
}) => {
  await seed(page, state)
  await page.goto('/')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  const dialog = await setup(page)
  const tap = (name: string) => button(page, name).click()
  await dialog.getByRole('button', { name: /Neutral 2 of/ }).click()
  await tap('Compare colors')
  await expect(dialog).toContainText('Light · Neutral')
  await dialog.getByRole('button', { name: /Try fabric drapes/ }).click()
  await expect(dialog).toHaveAccessibleName('Fabric drapes')
  await expect(dialog).toContainText('Temperature')
  await tap('Cool')
  await tap('Next')
  await expect(dialog).toContainText('Value')
  await tap('Bold')
  await tap('Next')
  await expect(dialog).toContainText('Intensity')
  await tap('Muted')
  await tap('Review colors')
  await expect(button(page, 'Cool')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Bold')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Muted')).toHaveAttribute('aria-pressed', 'true')
  await expect(dialog.getByRole('button', { name: 'Preview a look with Ink knit' })).toBeVisible()
  expect(await savedProfile(page)).toEqual({ profile: null, photos: 0 })
  await tap('Use in Best Fit')
  await expect(dialog).toHaveCount(0)
  await page.reload()
  await setup(page)
  await expect(button(page, 'Muted')).toHaveAttribute('aria-pressed', 'true')
  await dialog.getByRole('button', { name: /Try fabric drapes/ }).click()
  await tap('Warm')
  await tap('Close')
  await expect(button(page, 'Cool')).toHaveAttribute('aria-pressed', 'true')
  await tap('Done')
  expect(await savedProfile(page)).toEqual({
    profile: { ...profile, warmth: 'cool', intensity: 'muted' },
    photos: 0,
  })
})

test('each fabric explains its actual relationship to the skin swatch and supports an explicit outfit preview', async ({
  page,
}) => {
  await seed(page, { ...state, profile })
  await page.goto('/')
  const dialog = await setup(page)
  await button(page, 'Explain Bone tee against my skin').click()
  const note = dialog.locator('.frame-note')
  await expect(note).toContainText('Bone tee')
  await expect(note).toContainText(/echo|neighbor/i)
  await dialog.getByText('How skin and fabric work together', { exact: true }).click()
  await expect(dialog.locator('.fabric-theory')).toContainText('Hue')
  await expect(dialog.locator('.fabric-theory')).toContainText('Value')
  await expect(dialog.locator('.fabric-theory')).toContainText('Intensity')
  await button(page, 'Explain Ink knit against my skin').click()
  await expect(note).toContainText('Ink knit')
  await expect(note).toContainText(/darker than your skin swatch/)
  await expect(button(page, 'Preview a look with Ink knit')).toBeVisible()
  await button(page, 'Close').click()
  await expect(button(page, 'View Bone tee')).toBeVisible()
})

test('an empty closet can learn from drapes and examples without suggesting imaginary clothes', async ({
  page,
}) => {
  await page.goto('/')
  const dialog = await setup(page)
  await dialog.getByLabel('Skin swatch hex').fill('#694424')
  await button(page, 'Compare colors').click()
  await expect(dialog).toContainText('Deep · Golden')
  await expect(dialog.locator('.drape-pair')).toContainText('Example')
  await expect(dialog.getByRole('button', { name: /Preview a look with/ })).toHaveCount(0)
  const other = dialog.locator('.shade-tray button:enabled').first()
  await other.click()
  await expect(dialog.locator('.frame-note')).toContainText(/skin swatch/)
  await button(page, 'Close').click()
  await expect(button(page, 'Closet (0)')).toBeVisible()
})

test('a garment detail compares the selected fabric and reopens the same garment when leaving My colors', async ({
  page,
}) => {
  await seed(page, {
    ...state,
    profile,
    closet: [{ ...top, colors: ['#e1c2af', '#121927'] }, other, bottom],
  })
  await page.goto('/')
  const dialog = page.getByRole('dialog')
  await button(page, 'View Bone tee').click()
  const notes = dialog.locator('.fabric-notes')
  await expect(notes).toContainText('Soft contrast')
  await dialog.getByRole('button', { name: /Accent/ }).click()
  await expect(notes).toContainText('Bold contrast')
  await expect(notes).toContainText('accent')
  await button(page, 'Compare closet fabrics').click()
  await expect(dialog).toHaveAccessibleName('My colors')
  await expect(button(page, 'Explain Bone tee accent against my skin')).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(dialog.getByLabel('Compare left fabric')).toHaveValue('bone:accent')
  await expect(dialog.getByLabel('Compare right fabric')).toHaveValue('bone')
  await expect(notes).toContainText('Bold contrast')
  await expect(notes).toContainText('accent')
  await expect(dialog).toContainText('main fabric gives soft contrast')
  await button(page, 'Explain Bone tee against my skin').click()
  await expect(notes).toContainText('Soft contrast')
  await button(page, 'Done').click()
  await expect(dialog).toHaveAccessibleName('Top')
  await expect(dialog).toContainText('Bone tee')
  await expect(notes).toContainText('Bold contrast')
  await expect(dialog.getByRole('button', { name: /Accent/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await button(page, 'Close').click()
  await button(page, 'View Gray denim').click()
  await expect(dialog.locator('.fabric-notes')).toHaveCount(0)
  await button(page, 'Close').click()
  await page.getByRole('button', { name: /Explain .*match/i }).click()
  await expect(notes).toContainText('Bone tee')
  await expect(notes).toContainText('Soft contrast')
})

test('compare two colors in one garment without letting trim silently decide Best Fit', async ({
  page,
}) => {
  const shirt = { ...top, colors: ['#e1c2af', '#121927'] }
  await seed(page, { ...state, profile, closet: [shirt, bottom] })
  await page.goto('/')
  const dialog = await setup(page)
  await expect(dialog.getByLabel('Compare left fabric')).toHaveValue('bone')
  await expect(dialog.locator('.frame-note')).toContainText('Soft contrast')
  await dialog.getByLabel('Compare right fabric').selectOption('bone:accent')
  await expect(button(page, 'Explain Bone tee accent against my skin')).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(dialog.locator('.frame-note')).toContainText('Bold contrast')
  await expect(dialog.locator('.personal-plan')).toContainText('Accent')
  await expect(button(page, 'Preview a look with Bone tee')).toBeVisible()
  await button(page, 'Reset comparison').click()
  await expect(dialog.locator('.frame-note')).toContainText('Soft contrast')
  await button(page, 'Done').click()
  await expect(button(page, 'View Bone tee')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Saved (0)' })).toBeVisible()
})

test('a saved skin swatch gives a live read on a new neckline, never on a bottom', async ({
  page,
}) => {
  await seed(page, { ...initial, profile })
  await page.goto('/')
  await button(page, 'Add without a photo').click()
  const dialog = page.getByRole('dialog')
  const near = dialog.getByRole('group', { name: 'Against my skin' })
  await dialog.getByLabel('Category').selectOption('top')
  await button(page, 'Navy').click()
  await expect(near).toContainText('Bold contrast')
  await expect(near).toContainText('Navy')
  await button(page, 'Add accent').click()
  await button(page, 'Beige').click()
  await expect(near).toContainText('Soft contrast')
  await dialog.getByLabel('Category').selectOption('bottom')
  await expect(near).toHaveCount(0)
  await dialog.getByLabel('Category').selectOption('dress')
  await expect(near).toContainText('Navy')
  await button(page, 'Save piece').click()
  await expect(button(page, 'View Navy dress')).toBeVisible()
})

test('with a profile the quick picker compares fabric to skin without changing the garment', async ({
  page,
}) => {
  await seed(page, { ...initial, profile })
  await page.goto('/')
  await page.getByLabel('Garment photo').setInputFiles('public/garments/c1.jpg')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: /^Edit photo colors/ }).click()
  const near = dialog.getByRole('group', { name: 'Against my skin' })
  await button(page, 'Choose manually').click()
  await button(page, 'Navy').click()
  await expect(near).toContainText('Bold contrast')
  await button(page, 'Beige').click()
  await expect(near).toContainText('Soft contrast')
  await button(page, 'Use colors').click()
  await button(page, 'Quick save as Top').click()
  await expect(button(page, 'View Beige top')).toBeVisible()
  await expect(await savedProfile(page)).toEqual({ profile, photos: 1 })
})

test('the color card works before the first garment, exports offline and saves no skin data on cancel', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await context.setOffline(true)
  await page.reload()
  const dialog = await setup(page)
  await dialog.getByLabel('Skin swatch hex').fill('#d8ab90')
  await button(page, 'Compare colors').click()
  await button(page, 'Color card').click()
  await expect(dialog).toHaveAccessibleName('My color card')
  const choices = dialog.locator('.card-shade')
  await expect(choices).toHaveCount(6)
  await expect(dialog).toContainText(/example colors/i)
  await expect(button(page, 'My closet')).toHaveCount(0)
  const pending = page.waitForEvent('download')
  await button(page, 'Download color card').click()
  const download = await pending
  expect(download.suggestedFilename()).toBe('atelier-colors.png')
  const bytes = await readFile(await download.path())
  expect(bytes.readUInt32BE(16)).toBe(1080)
  expect(bytes.readUInt32BE(20)).toBe(1350)
  const example = await choices.nth(2).locator('code').innerText()
  await choices.nth(2).click()
  await expect(dialog).toHaveAccessibleName('My colors')
  await expect(dialog.locator('.select-drape[aria-pressed="true"]')).toHaveAttribute(
    'aria-description',
    new RegExp(example, 'i'),
  )
  await button(page, 'Close').click()
  expect((await savedProfile(page)).profile).toBeFalsy()
  await expect(button(page, 'Closet (0)')).toBeVisible()
})

test('a closet color card distinguishes owned main fabrics from examples and opens the exact garment', async ({
  page,
}) => {
  await seed(page, { ...state, profile })
  await page.goto('/')
  const dialog = await setup(page)
  await button(page, 'Color card').click()
  const choices = dialog.locator('.card-shade')
  await expect(choices).toHaveCount(2)
  await expect(choices.first()).toContainText('Ink knit')
  await expect(choices.last()).toContainText('Bone tee')
  await button(page, 'Examples').click()
  await expect(choices).toHaveCount(6)
  await expect(dialog).not.toContainText('Ink knit')
  await button(page, 'My closet').click()
  await choices.first().click()
  await expect(button(page, 'Explain Ink knit against my skin')).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(button(page, 'Preview a look with Ink knit')).toBeVisible()
  await button(page, 'Done').click()
  await expect(button(page, 'View Bone tee')).toBeVisible()
})
