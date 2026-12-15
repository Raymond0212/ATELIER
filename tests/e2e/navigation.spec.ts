import { expect } from '@playwright/test'
import { test } from './fixtures'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /^Closet/ }).click()
})

test('Back closes the current panel before returning to the previous section', async ({ page }) => {
  const dialog = page.getByRole('dialog')
  const closet = page.getByRole('button', { name: /^Closet/ })
  await page.getByRole('button', { name: 'Tops' }).click()
  await page.getByRole('button', { name: /Olive Twill Overshirt/ }).click()
  await dialog.getByRole('button', { name: 'Edit piece' }).click()
  await expect(dialog).toHaveAccessibleName('Edit piece')
  await page.goBack()
  await expect(dialog).toHaveCount(0)
  await expect(closet).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('button', { name: 'Tops' })).toHaveAttribute('aria-pressed', 'true')
  await page.goBack()
  await expect(page.getByRole('button', { name: 'Lookbook', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await page.goForward()
  await expect(closet).toHaveAttribute('aria-current', 'page')
})

test('Back protects unsaved work even on a second attempt', async ({ page }) => {
  const dialog = page.getByRole('dialog')
  await page.getByRole('button', { name: 'Add piece', exact: true }).click()
  const name = dialog.getByLabel('Piece name')
  await name.fill('My private draft')
  await page.goBack()
  await expect(dialog).toHaveAccessibleName('Discard changes?')
  await page.goBack()
  await expect(name).toHaveValue('My private draft')
  await page.goBack()
  await dialog.getByRole('button', { name: 'Discard', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Closet/ })).toHaveAttribute(
    'aria-current',
    'page',
  )
  expect(page.url()).not.toContain('private')
  await page.goBack()
  await expect(page.getByRole('button', { name: 'Best Fit' })).toBeVisible()
})

test('an explicit close leaves no duplicate history entry, reload returns to the section', async ({
  page,
}) => {
  const dialog = page.getByRole('dialog')
  await page.getByRole('button', { name: 'Manage closet' }).click()
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: /^Saved/ }).click()
  await expect(page.getByRole('heading', { name: 'Saved Looks' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Saved Looks' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'My Closet' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('button', { name: 'Best Fit' })).toBeVisible()
})

test('wearing a garment from a sheet lets Back return to the closet', async ({ page }) => {
  await page.getByRole('button', { name: /Crisp White Oxford/ }).click()
  await page.getByRole('button', { name: 'Wear piece' }).click()
  await expect(page.getByRole('button', { name: 'View Crisp White Oxford' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'My Closet' })).toBeVisible()
})

test('reloading a panel leaves just its underlying section in Back history', async ({ page }) => {
  await page.getByRole('button', { name: 'Manage closet' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'My Closet' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.goBack()
  await expect(page.getByRole('button', { name: 'Best Fit' })).toBeVisible()
})

test('a delayed Back from a dismissed panel cannot erase the newly opened capture sheet', async ({
  page,
}) => {
  await page.evaluate(() => {
    const back = history.back.bind(history)
    history.back = () => {
      window.addEventListener('finish-previous-panel', back, { once: true })
    }
  })
  await page.getByRole('button', { name: 'Manage closet' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: 'Add piece' }).click()
  await dialog.getByLabel('Piece name').fill('Keep this draft')
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        window.addEventListener('popstate', () => resolve(), { once: true })
        window.dispatchEvent(new Event('finish-previous-panel'))
      }),
  )
  await expect(dialog).toHaveAccessibleName('Add to Closet')
  await expect(dialog.getByLabel('Piece name')).toHaveValue('Keep this draft')
  await page.goBack()
  await expect(dialog).toHaveAccessibleName('Discard changes?')
})

test('a section selected during a delayed panel close stays selected with one Back to return', async ({
  page,
}) => {
  await page.evaluate(() => {
    const back = history.back.bind(history)
    history.back = () => {
      window.addEventListener('finish-previous-panel', back, { once: true })
    }
  })
  await page.getByRole('button', { name: 'Manage closet' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: /^Saved/ }).click()
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        window.addEventListener('popstate', () => resolve(), { once: true })
        window.dispatchEvent(new Event('finish-previous-panel'))
      }),
  )
  await expect(page).toHaveURL(/#saved$/)
  await expect(page.getByRole('heading', { name: 'Saved Looks' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'My Closet' })).toBeVisible()
})
