import { expect, type Page, test } from '@playwright/test'

const controls = (page: Page) => {
  const dialog = page.getByRole('dialog')
  const button = (name: string) => dialog.getByRole('button', { name, exact: true })
  return { dialog, button, quick: (category: string) => button(`Quick save as ${category}`) }
}

test('save three pieces from their previews offline and edit the last one immediately', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await context.setOffline(true)
  await page.reload()
  const { dialog, quick, button } = controls(page)
  await page
    .getByLabel('Garment photo')
    .setInputFiles(['public/garments/c1.jpg', 'public/garments/p1.jpg', 'public/garments/s1.jpg'])
  const colors = []
  for (const [index, category] of ['Top', 'Bottom', 'Shoes'].entries()) {
    await expect(dialog).toContainText(`Piece ${index + 1} of 3`)
    if (index === 0) {
      await button('Rotate').click()
      await button('Crop').click()
      await button('Crop top left').press('ArrowRight')
      await button('Apply crop').click()
    }
    const save = quick(category)
    await expect(save).toBeVisible()
    const color = await dialog
      .getByRole('group', { name: 'Quick save' })
      .locator('.piece-swatches > :first-child')
      .evaluate((el) => getComputedStyle(el).backgroundColor)
    colors.push(color)
    await save.click()
  }
  await expect(dialog).toHaveCount(0)
  await page.getByRole('button', { name: 'Edit added piece' }).click()
  await expect(dialog.getByLabel('Category')).toHaveValue('shoes')
  await dialog.getByLabel('Piece name').fill('Court shoes')
  await button('Save changes').click()
  await expect(dialog).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Closet (3)' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'View Court shoes' })).toBeVisible()
  await expect(page.locator('.current img')).toHaveCount(3)
  await expect(page.locator('.slot .piece-swatches')).toHaveCount(3)
  expect(
    await page
      .locator('.slot .piece-swatches > :first-child')
      .evaluateAll((els) => els.map((el) => getComputedStyle(el).backgroundColor)),
  ).toEqual(colors)
})

test('the shortcut never skips an edit, typed name or pending changes', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Add without a photo' }).click()
  const { dialog, button } = controls(page)
  await dialog.getByLabel('Piece name').fill('Do not replace me')
  await dialog.getByLabel('Garment photo').setInputFiles('public/garments/c1.jpg')
  await expect(button('Use photo')).toBeVisible()
  await expect(dialog.getByRole('group', { name: 'Quick save' })).toHaveCount(0)
  await button('Use photo').click()
  await expect(dialog.getByLabel('Piece name')).toHaveValue('Do not replace me')
  await button('Save piece').click()
  await page.getByRole('button', { name: 'View Do not replace me' }).click()
  await button('Edit piece').click()
  await button('Adjust photo').click()
  await expect(button('Use photo')).toBeVisible()
  await expect(dialog.getByRole('group', { name: 'Quick save' })).toHaveCount(0)
})

test('a color and category alone make a searchable photo-free entry, without replacing typed names', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Add without a photo' }).click()
  const { dialog, button } = controls(page)
  const name = dialog.getByLabel('Piece name')
  await dialog.getByLabel('Category').selectOption('dress')
  await button('Navy').click()
  await expect(name).toHaveValue('Navy dress')
  await button('Add accent').click()
  await button('Cream').click()
  await expect(name).toHaveValue('Navy dress')
  await button('Swap colors').click()
  await expect(name).toHaveValue('Cream dress')
  await button('Save piece').click()
  await expect(page.getByRole('button', { name: 'View Cream dress' })).toBeVisible()
  await page.getByRole('button', { name: 'Add piece', exact: true }).click()
  await name.fill('Work shirt')
  await button('Burgundy').click()
  await expect(name).toHaveValue('Work shirt')
  await button('Save piece').click()
  await expect(dialog).toHaveCount(0)
  await page.reload()
  await page.getByRole('button', { name: 'Closet (2)' }).click()
  await page.getByRole('searchbox').fill('navy cream')
  await expect(page.locator('.closet-item')).toHaveCount(1)
  await expect(page.locator('.closet-item')).toContainText('Cream dress')
})

test('comparing framing keeps the same preview area with no accidental quick save of the original', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.getByLabel('Garment photo').setInputFiles('public/garments/p1.jpg')
  const { button, dialog, quick } = controls(page)
  await expect(quick('Bottom')).toBeVisible()
  const area = dialog.locator('.photo-mat')
  const first = await area.boundingBox()
  await button('Original').click()
  await expect(quick('Bottom')).not.toBeEnabled()
  expect(await area.boundingBox()).toEqual(first)
  await button('Switch to Preview').click()
  await expect(button('Preview')).toHaveAttribute('aria-pressed', 'true')
  await expect(quick('Bottom')).toBeEnabled()
  expect(await area.boundingBox()).toEqual(first)
})

test('failed quick save leaves the current frame and queue ready for a retry', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Requires Chromium quota emulation')
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  const client = await context.newCDPSession(page)
  const origin = new URL(page.url()).origin
  await client.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: 1 })
  await page
    .getByLabel('Garment photo')
    .setInputFiles(['public/garments/c1.jpg', 'public/garments/s2.jpg'])
  const { button, dialog, quick } = controls(page)
  await button('Rotate').click()
  await quick('Top').click()
  await expect(dialog.getByRole('alert')).toContainText('storage is full')
  await expect(dialog).toContainText('Piece 1 of 2')
  await client.send('Storage.overrideQuotaForOrigin', { origin })
  await quick('Top').click()
  await expect(dialog).toContainText('Piece 2 of 2')
  await button('Skip photo').click()
  await expect(page.getByRole('button', { name: 'Closet (1)' })).toBeVisible()
  await expect(page.locator('.current img')).toHaveCount(1)
})

test('correct quick colors on a phone before saving and find the photo by either shade offline', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await context.setOffline(true)
  await page.reload()
  const { dialog, button, quick } = controls(page)
  await page.getByLabel('Garment photo').setInputFiles('public/garments/c1.jpg')
  const edit = dialog.getByRole('button', { name: /^Edit photo colors/ })
  await edit.click()
  await expect(dialog).toHaveAccessibleName('Photo colors')
  await expect(
    dialog.getByRole('group', { name: 'Colors in photo' }).getByRole('button').first(),
  ).toBeVisible()
  await button('Choose manually').click()
  await button('White').click()
  await dialog.getByRole('button', { name: /^Choose accent/i }).click()
  await button('Navy').click()
  await button('Swap colors').click()
  await button('Use colors').click()
  await expect(edit).toContainText('Navy · White')
  await button('Rotate').click()
  await button('Original').click()
  await button('Preview').click()
  await expect(edit).toContainText('Navy · White')
  await edit.click()
  await button('Remove accent').click()
  await button('Close').click()
  await expect(edit).toContainText('Navy · White')
  await quick('Dress').click()
  await expect(page.getByRole('button', { name: 'View Navy dress' })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Closet (1)' }).click()
  await page.getByRole('searchbox').fill('white navy')
  await expect(page.locator('.closet-item')).toHaveCount(1)
  await expect(page.locator('.closet-item img')).toBeVisible()
})

test('photo corrections carry into details with the original suggestion available for reset', async ({
  page,
}) => {
  await page.goto('/')
  const { dialog, button } = controls(page)
  await page.getByLabel('Garment photo').setInputFiles('public/garments/s1.jpg')
  const edit = dialog.getByRole('button', { name: /^Edit photo colors/ })
  const before = await edit.getAttribute('aria-label')
  await edit.click()
  const options = dialog.getByRole('group', { name: 'Colors in photo' }).getByRole('button')
  const last = options.last()
  const hex = (await last.getAttribute('aria-label'))?.split(' ').at(-1)
  if (!hex) throw Error('No photo samples')
  await last.click()
  await expect(dialog.getByRole('button', { name: /^Choose main/i })).toContainText(hex)
  await dialog.getByRole('button', { name: /^Choose accent/i }).click()
  await button('Choose manually').click()
  await dialog.getByLabel('Accent color hex').fill('a01')
  await expect(button('Use colors')).toBeDisabled()
  await dialog.getByLabel('Accent color hex').fill('#1d4537')
  await button('Use colors').click()
  await button('Use photo').click()
  await expect(dialog.getByLabel('Main color hex')).toHaveValue(hex.toLowerCase())
  await expect(dialog.getByLabel('Accent color hex')).toHaveValue('#1d4537')
  await button('Use suggested colors').click()
  await expect(dialog.getByLabel('Main color hex')).not.toHaveValue(hex.toLowerCase())
  expect(before).toMatch(/^Edit photo colors, /)
})

test('reset and drag update only the current preview and leave the next capture untouched', async ({
  page,
}) => {
  await page.goto('/')
  const { dialog, button, quick } = controls(page)
  await page
    .getByLabel('Garment photo')
    .setInputFiles(['public/garments/c1.jpg', 'public/garments/s1.jpg'])
  const edit = dialog.getByRole('button', { name: /^Edit photo colors/ })
  const before = await edit.getAttribute('aria-label')
  await edit.click()
  await button('Choose manually').click()
  await button('Burgundy').click()
  await button('Use colors').click()
  await expect(edit).toContainText('Burgundy')
  await edit.click()
  await button('Reset colors').click()
  await button('Use colors').click()
  await expect(edit).toHaveAccessibleName(before ?? '')
  await edit.click()
  await dialog.getByRole('button', { name: /^Choose accent/i }).click()
  await button('Sample a color').click()
  await expect(dialog.getByRole('button', { name: /^Choose accent/i })).toContainText('#')
  await button('Sample a color').press('ArrowDown')
  await expect(dialog.locator('.sample-loupe')).toBeVisible()
  await button('Remove accent').click()
  await button('Choose manually').click()
  await button('Pink').click()
  await button('Use colors').click()
  await expect(edit).toContainText('Pink')
  await quick('Top').click()
  await expect(dialog).toContainText('Piece 2 of 2')
  await expect(edit).not.toContainText('Pink')
  await expect(edit).toBeEnabled()
})
