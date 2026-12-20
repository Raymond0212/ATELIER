import { expect, type Page, test } from '@playwright/test'
import { putPiece, saveLook } from '../../src/domain/wardrobe'
import { prototype } from '../wardrobes'
import { seed } from './fixtures'

async function choose(page: Page, button: string, file: string) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: button, exact: true }).click()
  const picker = await chooser
  await picker.setFiles(file)
  return picker.element()
}

test('a new wardrobe is personal, with no examples loaded by the app or added from The Edit', async ({
  page,
}) => {
  const requests: string[] = []
  page.on('request', (req) => requests.push(req.url()))
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Closet (0)' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Saved (0)' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Photograph your first piece' })).toBeVisible()
  const header = page.getByRole('banner')
  await expect(page.getByRole('button', { name: /The Edit/ })).toHaveCount(0)
  await header.getByRole('button', { name: 'Manage closet' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toHaveAccessibleName('Manage closet')
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await header.getByRole('button', { name: 'Skin tone', exact: true }).click()
  await expect(dialog.getByLabel('Skin tone photo')).toBeAttached()
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: 'Closet (0)' }).click()
  await expect(page.locator('.closet-item')).toHaveCount(0)
  expect(requests.filter((url) => /\/(editorial|garments)\//.test(url))).toEqual([])
})

test('a camera photo can be reviewed, cropped, rotated and saved with a chosen swatch', async ({
  page,
}) => {
  await page.goto('/')
  const picker = await choose(page, 'Photograph your first piece', 'public/garments/c1.jpg')
  expect(await picker.getAttribute('capture')).toBe('environment')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toHaveAccessibleName('Review photo')
  const preview = dialog.getByLabel('Photo preview', { exact: true })
  const size = () =>
    preview.evaluate((el) => [(el as HTMLCanvasElement).width, (el as HTMLCanvasElement).height])
  await expect.poll(async () => (await size())[0]).toBeGreaterThan(300)
  const before = await size()
  await dialog.getByRole('button', { name: 'Rotate', exact: true }).click()
  await expect.poll(size).toEqual([before[1], before[0]])
  await dialog.getByRole('button', { name: 'Crop', exact: true }).click()
  await dialog.getByRole('button', { name: 'Crop top left' }).press('ArrowRight')
  await dialog.getByRole('button', { name: 'Apply crop' }).click()
  await expect.poll(async () => (await size())[0]).toBeLessThan(before[1])
  await dialog.getByRole('button', { name: 'Original', exact: true }).click()
  await expect.poll(size).toEqual(before)
  await dialog.getByRole('button', { name: 'Preview', exact: true }).click()
  await dialog.getByRole('button', { name: 'Use photo', exact: true }).click()
  await dialog.getByLabel('Piece name').fill('My cotton shirt')
  await dialog.getByLabel('Main color hex').fill('#234271')
  await dialog.getByRole('button', { name: 'Add accent' }).click()
  await dialog.getByLabel('Accent color hex').fill('#deddda')
  await dialog.getByRole('button', { name: 'Save piece' }).click()
  await expect(page.getByRole('button', { name: 'Closet (1)' })).toBeVisible()
  await page.reload()
  const saved = page.getByRole('button', { name: 'View My cotton shirt' })
  await expect(saved.locator('img')).toHaveAttribute('src', /^blob:/)
  await saved.click()
  await dialog.getByRole('button', { name: 'Edit piece' }).click()
  await expect(dialog.getByLabel('Main color hex')).toHaveValue(/#234271/i)
  await expect(dialog.getByLabel('Accent color hex')).toHaveValue(/#deddda/i)
})

test('library photos keep their original framing on request, and photos remain optional', async ({
  page,
}) => {
  await page.goto('/')
  await choose(page, 'Choose from library', 'public/garments/s2.jpg')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toHaveAccessibleName('Review photo')
  await dialog.getByRole('button', { name: 'Rotate', exact: true }).click()
  await dialog.getByRole('button', { name: 'Keep original framing' }).click()
  await dialog.getByLabel('Piece name').fill('Brown shoes')
  await dialog.getByLabel('Category').selectOption('shoes')
  await dialog.getByRole('button', { name: 'Save piece' }).click()
  const image = page.getByRole('button', { name: 'View Brown shoes' }).locator('img')
  await image.evaluate((el) => (el as HTMLImageElement).decode())
  const ratio = await image.evaluate(
    (el) => (el as HTMLImageElement).naturalWidth / (el as HTMLImageElement).naturalHeight,
  )
  const origRatio = await page.evaluate(async () => {
    const src = new Image()
    src.src = './garments/s2.jpg'
    await src.decode()
    return src.naturalWidth / src.naturalHeight
  })
  expect(ratio).toBeCloseTo(origRatio, 2)
  await page.getByRole('button', { name: 'Add piece', exact: true }).click()
  await dialog.getByLabel('Piece name').fill('Cotton top')
  await dialog.getByRole('button', { name: 'Save piece' }).click()
  await expect(page.getByRole('button', { name: 'View Cotton top' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Explain .* match/i })).toBeVisible()
})

test('previously saved looks with prototype pieces remain visible but cannot repopulate the closet', async ({
  page,
}) => {
  const old = saveLook(
    putPiece(saveLook(prototype, 'Prototype favorite'), {
      ...prototype.closet[2],
      id: 'mine',
      name: 'My real shirt',
      photo: null,
    }),
    'Mixed look',
  )
  await seed(page, old)
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Closet (1)' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'View My real shirt' })).toBeVisible()
  await page.getByRole('button', { name: /^Saved/ }).click()
  await page.getByText(/Earlier looks/).click()
  await expect(page.getByRole('heading', { name: 'Prototype favorite' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Mixed look' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Wear look|Restore & wear/i })).toHaveCount(0)
})

test('a manual sampler picks main and accent pixels from a reviewed photo', async ({ page }) => {
  await page.goto('/')
  // A known two-color raster exercises browser encoders without relying on color profiles.
  const bytes = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 360
    c.height = 240
    const ctx = c.getContext('2d')
    if (!ctx) throw new Error('Canvas unavailable')
    ctx.fillStyle = '#b43536'
    ctx.fillRect(0, 0, 180, 240)
    ctx.fillStyle = '#1367bc'
    ctx.fillRect(180, 0, 180, 240)
    return c.toDataURL().split(',')[1]
  })
  await page.getByLabel('Garment photo').setInputFiles({
    name: 'fabric.png',
    mimeType: 'image/png',
    buffer: Buffer.from(bytes, 'base64'),
  })
  const dialog = page.getByRole('dialog')
  const button = (name: string) => dialog.getByRole('button', { name, exact: true })
  await button('Use photo').click()
  await button('Pick from photo').click()
  const choices = dialog.getByRole('group', { name: 'Colors in photo' })
  const redChip = choices.getByRole('button', { name: /^Red /i }).first()
  await redChip.click()
  const label = await redChip.getAttribute('aria-label')
  const result = dialog.locator('.sample-result')
  await expect(result).toContainText(label?.split(' ').at(-1) ?? 'missing chip')
  await expect(dialog.locator('.sample-loupe')).toBeVisible()
  const sample = button('Sample a color')
  const frame = await sample.boundingBox()
  if (!frame) throw new Error('Missing color sample field')
  await sample.click({ position: { x: frame.width * 0.78, y: frame.height * 0.4 } })
  await button('Use as main').click()
  const channels = async (label: string) =>
    (await dialog.getByLabel(label).inputValue())
      .match(/\w\w/g)
      ?.map((hex) => Number.parseInt(hex, 16)) ?? []
  const blue = await channels('Main color hex')
  expect(blue[2] - blue[0]).toBeGreaterThan(135)
  await button('Pick from photo').click()
  await sample.click({ position: { x: frame.width * 0.2, y: frame.height * 0.4 } })
  await sample.press('ArrowLeft')
  await button('Use as accent').click()
  const red = await channels('Accent color hex')
  expect(red[0] - red[2]).toBeGreaterThan(100)
  expect(await channels('Main color hex')).toEqual(blue)
})

test('a batch processes the next photo only after a decision, and skipping keeps saved items', async ({
  page,
}) => {
  await page.goto('/')
  await page
    .getByLabel('Garment photo')
    .setInputFiles(['public/garments/c1.jpg', 'public/garments/p1.jpg', 'public/garments/s1.jpg'])
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Piece 1 of 3')
  await dialog.getByRole('button', { name: 'Use photo', exact: true }).click()
  await dialog.getByLabel('Piece name').fill('Olive overshirt')
  await dialog.getByRole('button', { name: 'Save piece' }).click()
  await expect(dialog).toContainText('Piece 2 of 3')
  await dialog.getByRole('button', { name: 'Skip photo' }).click()
  await expect(dialog).toContainText('Piece 3 of 3')
  await dialog.getByRole('button', { name: 'Keep original framing' }).click()
  await dialog.getByLabel('Piece name').fill('Travel shoes')
  await dialog.getByLabel('Category').selectOption('shoes')
  await dialog.getByRole('button', { name: 'Save piece' }).click()
  await expect(page.getByRole('button', { name: 'Closet (2)' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'View Travel shoes' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'View Olive overshirt' })).toBeVisible()
})

test('filter by an accent, season and occasion after a reload and clear the filters', async ({
  page,
}) => {
  await page.goto('/')
  const dialog = page.getByRole('dialog')
  const press = (name: string) => dialog.getByRole('button', { name, exact: true }).click()
  for (const name of ['Glacier', 'Apple']) {
    await page.getByRole('button', { name: 'Add piece', exact: true }).click()
    await dialog.getByLabel('Piece name').fill(name)
    await dialog.getByLabel('Main color hex').fill(name === 'Glacier' ? '#354d7b' : '#bc2430')
    if (name === 'Glacier') {
      await press('Add accent')
      await dialog.getByLabel('Accent color hex').fill('#bd2d32')
      await dialog.getByText('Season & occasion').click()
      await press('Summer')
      await press('Travel')
    }
    await press('Save piece')
    await expect(dialog).toHaveCount(0)
  }
  await page.reload()
  await page.getByRole('button', { name: /^Closet/ }).click()
  const items = page.locator('.closet-item')
  const filters = page.getByRole('button', { name: /Filter & sort/ })
  await filters.click()
  await press('Red')
  await expect(dialog.getByRole('button', { name: 'Show 2 pieces' })).toBeVisible()
  await press('Summer')
  await press('Travel')
  await press('Show 1 piece')
  await expect(items).toHaveCount(1)
  await expect(items).toContainText('Glacier')
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(items).toHaveCount(2)
  await page.getByLabel('Search closet').fill('blue travel')
  await expect(items).toHaveCount(1)
  await expect(items).toContainText('Glacier')
})

test('phone lookbook gives a portrait photo room and shows the selected pieces and swatches', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page
    .getByLabel('Garment photo')
    .setInputFiles(['public/garments/c1.jpg', 'public/garments/p1.jpg', 'public/garments/s1.jpg'])
  const dialog = page.getByRole('dialog')
  for (const [key, name] of [
    ['top', 'Army jacket'],
    ['bottom', 'Grey corduroy'],
    ['shoes', 'White leather'],
  ]) {
    await dialog.getByRole('button', { name: 'Use photo' }).click()
    await dialog.getByLabel('Piece name').fill(name)
    await dialog.getByLabel('Category').selectOption(key)
    await expect(dialog.getByRole('button', { name: 'Save piece' })).toBeInViewport({ ratio: 0.99 })
    await dialog.getByRole('button', { name: 'Save piece' }).click()
  }
  await expect(dialog).toHaveCount(0)
  for (const name of ['Army jacket', 'Grey corduroy', 'White leather']) {
    await expect(page.locator('.slot-meta').getByText(name, { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: `View ${name}` })).toBeInViewport()
  }
  await expect(page.locator('.slot .piece-swatches')).toHaveCount(3)
  const shoes = await page.getByRole('button', { name: 'View White leather' }).boundingBox()
  expect(shoes?.height).toBeGreaterThan(126)
})

test('the palette explains a real swap, saves the preference, and keeps a locked garment', async ({
  page,
}) => {
  const ink = {
    ...prototype.closet[2],
    id: 'main',
    photo: null,
    category: 'top' as const,
    name: 'Ink knit',
    tone: 'cool' as const,
    colors: ['#19335a'],
  }
  const denim = {
    ...ink,
    id: 'denim',
    name: 'Indigo denim',
    category: 'bottom' as const,
    colors: ['#254979'],
  }
  const light = { ...denim, id: 'ice', name: 'Ice chinos', colors: ['#cee1fd'] }
  await seed(page, {
    ...prototype,
    saved: [],
    closet: [ink, denim, light],
    outfit: { outerwear: null, hat: null, top: ink.id, bottom: denim.id, dress: null, shoes: null },
    locks: ['top'],
    preferences: { style: 'all', weather: 'all' },
  })
  await page.goto('/')
  const dialog = page.getByRole('dialog')
  const score = page.getByRole('button', { name: /Explain .* match/i })
  await score.click()
  await expect(dialog.getByRole('heading', { name: 'Tonal dressing' })).toBeVisible()
  await expect(
    dialog
      .getByRole('group', { name: 'Explore outfit colors' })
      .getByRole('button', { name: /Ink knit · main · Navy/i }),
  ).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Quieter palette' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  const bold = dialog.getByRole('button', { name: 'Stronger contrast' })
  await bold.click()
  const change = dialog.getByRole('button', { name: /Swap Bottom .*Ice chinos/ })
  await expect(change).toBeVisible()
  await expect(dialog).toContainText(/lighter|light–dark/i)
  await change.click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Unlock top' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'View Ice chinos' })).toBeVisible()
  await page.reload()
  await score.click()
  await expect(bold).toHaveAttribute('aria-pressed', 'true')
  await expect(dialog.getByRole('heading', { name: 'Light and dark' })).toBeVisible()
  await expect(dialog).toContainText('Ink knit')
  await expect(dialog).toContainText('Ice chinos')
})

test('opaque photos use a compressed photo format while transparent edges survive', async ({
  page,
}) => {
  await page.goto('/')
  const dialog = page.getByRole('dialog')
  const preview = dialog.getByRole('img', { name: 'Garment preview' })
  const imageType = () =>
    preview.evaluate(async (el) => {
      const file = await fetch((el as HTMLImageElement).src)
      return (await file.blob()).type
    })
  await page.getByLabel('Garment photo').setInputFiles('public/garments/s2.jpg')
  await dialog.getByRole('button', { name: 'Use photo' }).click()
  expect(await imageType()).toMatch(/^image\/(jpeg|webp)$/)
  const transparent = await page.evaluate(() => {
    const c = document.createElement('canvas')
    const ctx = c.getContext('2d')
    if (!ctx) throw new Error('Missing canvas')
    ctx.fillStyle = '#5a7f8d'
    ctx.fillRect(10, 10, 150, 110)
    return c.toDataURL().split(',')[1]
  })
  await dialog.getByLabel('Garment photo').setInputFiles({
    name: 'fabric.png',
    mimeType: 'image/png',
    buffer: Buffer.from(transparent, 'base64'),
  })
  await dialog.getByRole('button', { name: 'Use photo' }).click()
  expect(await imageType()).toMatch(/^image\/(png|webp)$/)
  const alpha = await preview.evaluate(async (el) => {
    const img = el as HTMLImageElement
    await img.decode()
    const ctx = document.createElement('canvas').getContext('2d')
    ctx?.drawImage(img, 0, 0)
    return [ctx?.getImageData(0, 0, 1, 1).data[3], ctx?.getImageData(55, 55, 1, 1).data[3]]
  })
  expect(alpha).toEqual([0, 255])
})

test('manual colors survive reframing and the chosen framing reopens before saving', async ({
  page,
}) => {
  await page.goto('/')
  const dialog = page.getByRole('dialog')
  const tap = (name: string) => dialog.getByRole('button', { name, exact: true }).click()
  await page.getByLabel('Garment photo').setInputFiles('public/garments/c1.jpg')
  await tap('Rotate')
  const preview = dialog.getByLabel('Photo preview')
  const size = () =>
    preview.evaluate((el) => [(el as HTMLCanvasElement).width, (el as HTMLCanvasElement).height])
  const rotated = await size()
  await tap('Use photo')
  await dialog.getByLabel('Main color hex').fill('#646b42')
  await tap('Adjust photo')
  await expect.poll(size).toEqual(rotated)
  await tap('Rotate')
  await tap('Use photo')
  await expect(dialog.getByLabel('Main color hex')).toHaveValue('#646b42')
  await dialog.getByLabel('Piece name').fill('Work shirt')
  await tap('Save piece')
  await page.getByRole('button', { name: 'View Work shirt' }).click()
  await tap('Edit piece')
  await tap('Adjust photo')
  await tap('Rotate')
  await tap('Use photo')
  await expect(dialog.getByLabel('Main color hex')).toHaveValue('#646b42')
  await tap('Remove photo')
  await tap('Save changes')
  const card = page.getByRole('button', { name: 'View Work shirt' }).locator('.fabric-card')
  await expect(card).toBeVisible()
  await expect(card.locator('.swatch-cloth')).toHaveCSS('background-color', 'rgb(100, 107, 66)')
})

test('reversing main and accent on a patterned piece survives framing and save', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 648 })
  await page.goto('/')
  await page.getByLabel('Garment photo').setInputFiles('public/garments/c1.jpg')
  const dialog = page.getByRole('dialog')
  const press = (name: string) => dialog.getByRole('button', { name, exact: true }).click()
  await press('Use photo')
  const main = dialog.getByLabel('Main color hex')
  const accent = dialog.getByLabel('Accent color hex')
  await main.fill('#234267')
  if (!(await accent.count())) await press('Add accent')
  await accent.fill('#edeadb')
  await press('Swap colors')
  await expect(main).toHaveValue('#edeadb')
  await expect(accent).toHaveValue('#234267')
  await press('Adjust photo')
  await press('Rotate')
  await press('Use photo')
  await dialog.getByLabel('Piece name').fill('Striped vest')
  await press('Save piece')
  await expect(dialog).toHaveCount(0)
  await page.reload()
  await page.getByRole('button', { name: 'View Striped vest' }).click()
  await press('Edit piece')
  await expect(main).toHaveValue('#edeadb')
  await expect(accent).toHaveValue('#234267')
  await press('Remove accent')
  await expect(dialog.getByRole('button', { name: 'Swap colors' })).toHaveCount(0)
})
