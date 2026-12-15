import { expect, type Page } from '@playwright/test'
import { test } from './fixtures'

async function openRename(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Save look' }).click()
  await expect(page.getByRole('button', { name: 'Unsave look' })).toBeVisible()
  await page.getByRole('button', { name: /^Saved/ }).click()
  await page.getByRole('button', { name: 'Rename Olive Twill Overshirt' }).click()
  return page.getByRole('dialog')
}

test('name a new bookmark without leaving Lookbook or changing the next outfit', async ({
  page,
}) => {
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Save look').click()
  await expect(button('Name look')).toBeVisible()
  await button('Next top').click()
  await button('Name look').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Look name')).toHaveValue('Olive Twill Overshirt')
  await dialog.getByLabel('Look name').fill('Weekend rail trip')
  await button('Save name').click()
  await expect(dialog).toHaveCount(0)
  await expect(button('View Crisp White Oxford')).toBeVisible()
  await expect(button('Name look')).toHaveCount(0)
  await button('Saved (1)').click()
  await expect(page.getByRole('heading', { name: 'Weekend rail trip' })).toBeVisible()
  await button('Wear look').click()
  await expect(button('View Olive Twill Overshirt')).toBeVisible()
})
test('a saved look can be named, worn and recovered after an accidental unbookmark', async ({
  page,
}) => {
  const dialog = await openRename(page)
  const field = dialog.getByLabel('Look name')
  await expect(field).toHaveValue('Olive Twill Overshirt')
  const save = dialog.getByRole('button', { name: 'Save name' })
  await field.fill('   ')
  await expect(save).toBeDisabled()
  await field.fill('   December lunch  ')
  await save.click()
  await expect(dialog).toHaveCount(0)
  const title = page.getByRole('heading', { name: 'December lunch' })
  await expect(title).toBeVisible()
  await page.reload()
  await expect(title).toBeVisible()
  await page.getByRole('button', { name: 'Wear look' }).click()
  await page.getByRole('button', { name: 'Unsave look' }).click()
  await expect(page.getByRole('button', { name: 'Saved (0)' })).toBeVisible()
  await page.getByRole('button', { name: 'Next top' }).click()
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Saved (1)' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'View Crisp White Oxford' })).toBeVisible()
  await page.getByRole('button', { name: 'Saved (1)' }).click()
  await expect(title).toBeVisible()
  await page.getByRole('button', { name: 'Wear look' }).click()
  await expect(page.getByRole('button', { name: 'View Olive Twill Overshirt' })).toBeVisible()
})

test('renaming a look preserves a draft and detects another window changing the name', async ({
  page,
  context,
}) => {
  const dialog = await openRename(page)
  const input = dialog.getByLabel('Look name')
  await input.fill('Friday lunch')
  await page.keyboard.press('Escape')
  await dialog.getByRole('button', { name: 'Keep editing' }).click()
  await expect(input).toHaveValue('Friday lunch')
  const other = await context.newPage()
  await other.goto(page.url())
  await other.getByRole('button', { name: 'Rename Olive Twill Overshirt' }).click()
  await other.getByLabel('Look name').fill('Monday supper')
  await other.getByRole('button', { name: 'Save name' }).click()
  await expect(other.getByRole('heading', { name: 'Monday supper' })).toBeVisible()
  await page.bringToFront()
  await expect(dialog.getByRole('alert')).toContainText('another window')
  await expect(input).toHaveValue('Friday lunch')
  await expect(dialog.getByRole('button', { name: 'Save name' })).toBeDisabled()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('heading', { name: 'Monday supper' })).toBeVisible()
  await other.close()
})
