import { expect, test } from '@playwright/test'
import { owned } from '../wardrobes'
import { seed } from './fixtures'

test('the wide cover follows every layer and palette without loading a second set of images on a phone', async ({
  page,
}) => {
  await seed(page, {
    ...owned,
    profile: { swatch: '#d8ab90', effect: 'bold', warmth: 'cool' },
    closet: owned.closet.map((piece) => ({
      ...piece,
      colors: piece.id === 'owned-c1' ? ['#181931', '#74443d'] : ['#e5d4c3'],
      photo: piece.id === 'owned-c2' ? null : piece.photo,
    })),
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const cover = page.locator('.spread > .editorial')
  await expect(page.getByRole('button', { name: 'View Olive Twill Overshirt' })).toBeVisible()
  await expect(cover).toHaveCount(0)
  await page.setViewportSize({ width: 1235, height: 1345 })
  const board = cover.getByRole('button', { name: 'Open outfit board' })
  const palette = cover.getByRole('button', { name: /Outfit palette/ })
  await expect(board.getByRole('img')).toHaveCount(4)
  await expect(board.getByRole('img', { name: 'Olive Twill Overshirt' })).toBeVisible()
  await expect(palette).toContainText(/bold contrast/i)
  await expect(palette).toHaveAccessibleName(/accent/i)
  await page.getByRole('button', { name: 'Next top' }).click()
  await expect(board.getByRole('img', { name: 'Crisp White Oxford' })).toBeVisible()
  await expect(palette).toContainText(/soft contrast/i)
  await expect(palette).not.toHaveAccessibleName(/accent/i)
  await palette.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await board.click()
  await expect(page.getByRole('dialog', { name: 'Outfit board' })).toBeVisible()
  await page.keyboard.press('Escape')
  for (const [width, height] of [
    [900, 551],
    [900, 750],
    [1280, 600],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    await expect(board).toBeInViewport({ ratio: 0.99 })
    await expect(cover.getByRole('button', { name: 'Read The Edit' })).toBeInViewport({
      ratio: 0.99,
    })
    const sizes = await board
      .getByRole('img')
      .evaluateAll((images) => images.map((img) => Math.min(img.clientWidth, img.clientHeight)))
    expect(Math.min(...sizes)).toBeGreaterThan(40)
    const clear = await board.evaluate((el) => {
      const area = el.getBoundingClientRect()
      return [...el.querySelectorAll('.spread-cell')].every((item) => {
        const box = item.getBoundingClientRect()
        return (
          box.top >= area.top - 1 &&
          box.bottom <= area.bottom + 1 &&
          box.left >= area.left - 1 &&
          box.right <= area.right + 1
        )
      })
    })
    expect(clear).toBe(true)
  }
  await page.setViewportSize({ width: 1024, height: 540 })
  await expect(cover).toHaveCount(0)
})

test('a single dress opens as its own board and no made-up swatches are shown', async ({
  page,
}) => {
  const dress = {
    ...owned.closet[0],
    category: 'dress' as const,
    name: 'Black wrap dress',
    photo: null,
  }
  await seed(page, {
    ...owned,
    closet: [dress],
    outfit: { outerwear: null, dress: dress.id, top: null, bottom: null, shoes: null, hat: null },
  })
  await page.setViewportSize({ width: 1024, height: 768 })
  await page.goto('/')
  const cover = page.locator('.spread > .editorial')
  await expect(cover.getByRole('img', { name: 'Black wrap dress' })).toBeVisible()
  await expect(cover.getByRole('button', { name: /Outfit palette/ })).toHaveCount(0)
  await cover.getByRole('button', { name: 'Open outfit board' }).click()
  await expect(page.getByRole('dialog', { name: 'Outfit board' })).toBeVisible()
})

test('visible copies of one local photograph share its read and release the URL when no longer shown', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1235, height: 1345 })
  await page.goto('/')
  await page.getByLabel('Garment photo').setInputFiles('public/garments/s2.jpg')
  await page.getByRole('button', { name: 'Quick save as Shoes' }).click()
  await expect(page.locator('.current img')).toBeVisible()
  await page.reload()
  const photos = page.locator('.spread img[src^="blob:"]')
  await expect(photos).toHaveCount(2)
  const urls = await photos.evaluateAll((images) =>
    images.map((img) => (img as HTMLImageElement).src),
  )
  expect(new Set(urls).size).toBe(1)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(photos).toHaveCount(1)
  await expect(photos).toHaveAttribute('src', urls[0])
  await page.getByRole('button', { name: 'Calendar', exact: true }).click()
  await expect(photos).toHaveCount(0)
  await expect
    .poll(() =>
      page.evaluate(
        (url) =>
          fetch(url).then(
            () => true,
            () => false,
          ),
        urls[0],
      ),
    )
    .toBe(false)
})
