import { expect } from '@playwright/test'
import { test } from './fixtures'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('new garments use the filtered category and remain visible after saving', async ({ page }) => {
  await page.getByRole('button', { name: /^Closet/ }).click()
  await page.getByRole('button', { name: 'Hats', exact: true }).click()
  const search = page.getByRole('searchbox', { name: 'Search closet' })
  await search.fill('oatmeal')
  const add = page.getByRole('button', { name: 'Add piece', exact: true })
  await add.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Category')).toHaveValue('hat')
  await dialog.getByLabel('Piece name').fill('Écru sun hat')
  await dialog.getByRole('button', { name: 'Save piece' }).click()
  await expect(page.getByRole('button', { name: /Écru sun hat/ })).toBeVisible()
  await expect(search).toHaveValue('')
  await search.fill('ecru HATS')
  await expect(page.locator('.closet-item')).toHaveCount(1)
  await page.getByRole('button', { name: /Écru sun hat/ }).click()
  await dialog.getByRole('button', { name: 'Edit piece' }).click()
  await dialog.getByLabel('Category').selectOption('top')
  await dialog.getByLabel('Piece name').fill('Écru sun shirt')
  await dialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByRole('button', { name: 'Tops', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(page.getByRole('button', { name: /Écru sun shirt/ })).toBeVisible()
})

test('manual swaps compare alternatives with the outfit and apply only the chosen garment', async ({
  page,
}) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Lock shoes').click()
  await button('Lock top').click()
  await button('View Olive Twill Overshirt').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Swap top' }).click()
  await expect(dialog).toHaveAccessibleName('Swap top')
  await expect(dialog).toContainText(/unlock/i)
  const alternatives = dialog.getByRole('button', { name: /^Wear / })
  await expect(alternatives).toHaveCount(3)
  const scores = (await alternatives.allTextContents()).map((text) =>
    Number(text.match(/(\d+)%/)?.[1]),
  )
  expect(scores).toEqual([...scores].sort((a, b) => b - a))
  const white = dialog.getByRole('button', { name: /^Wear Crisp White Oxford/ })
  const forecast = (await white.textContent())?.match(/\d+%/)?.[0]
  if (!forecast) throw new Error('Missing expected score')
  await white.click()
  await expect(dialog).toHaveCount(0)
  await expect(button('View Crisp White Oxford')).toBeVisible()
  await expect(button('View Sand Pleated Trousers')).toBeVisible()
  await expect(button('View Charcoal Wool Cap')).toBeVisible()
  await expect(button('Unlock shoes')).toBeVisible()
  await expect(button('Lock top')).toBeVisible()
  await expect(page.locator('.percent')).toHaveText(forecast)
  await page.reload()
  await expect(button('View Crisp White Oxford')).toBeVisible()
  await expect(page.locator('.percent')).toHaveText(forecast)
})

test('closing a comparison leaves a locked garment in place', async ({ page }) => {
  await page.getByRole('button', { name: 'Lock top' }).click()
  await page.getByRole('button', { name: 'View Olive Twill Overshirt' }).click()
  await page.getByRole('button', { name: 'Swap top' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Unlock top' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'View Olive Twill Overshirt' })).toBeVisible()
})
