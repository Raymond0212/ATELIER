import { expect, type Page, test } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const guarded = (page: Page) =>
  page.evaluate(() => !dispatchEvent(new Event('beforeunload', { cancelable: true })))

test('a manual reload warns for an unsaved garment but leaves an untouched form alone', async ({
  page,
}) => {
  await page.goto('/')
  await button(page, 'Add without a photo').click()
  const name = page.getByLabel('Piece name')
  await expect(name).toBeVisible()
  expect(await guarded(page)).toBe(false)
  await name.fill('Weekend tee')
  expect(await guarded(page)).toBe(true)
  // Exercise Chromium's native confirmation, dismiss it and finish the same edit.
  const prompt = page.waitForEvent('dialog', { timeout: 3500 })
  await page.evaluate(() => {
    window.setTimeout(() => window.location.reload(), 0)
  })
  const dialog = await prompt
  expect(dialog.type()).toBe('beforeunload')
  await dialog.dismiss()
  await expect(name).toHaveValue('Weekend tee')
  await button(page, 'Save piece').click()
  await expect(button(page, 'View Weekend tee')).toBeVisible()
  await expect.poll(() => guarded(page)).toBe(false)
  await page.reload()
  await expect(button(page, 'View Weekend tee')).toBeVisible()
})

test('unsaved photos stay protected through the queue, then release after Quick save', async ({
  page,
}) => {
  await page.goto('/')
  await page
    .getByLabel('Garment photo')
    .setInputFiles(['public/garments/c1.jpg', 'public/garments/p1.jpg'])
  await expect(button(page, 'Quick save as Top')).toBeVisible()
  expect(await guarded(page)).toBe(true)
  await button(page, 'Quick save as Top').click()
  await expect(page.getByRole('dialog')).toContainText('Piece 2 of 2')
  expect(await guarded(page)).toBe(true)
  await button(page, 'Quick save as Bottom').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect.poll(() => guarded(page)).toBe(false)
})

for (const mode of ['granted', 'denied', 'error', 'already', 'missing'] as const) {
  test(`keeping local data is optional, never automatic and reports ${mode} accurately`, async ({
    page,
  }) => {
    await page.addInitScript((reply) => {
      // WebKit can recreate the StorageManager wrapper between page startup
      // and opening settings. Keep the object with the test responses alive.
      Object.defineProperty(navigator, 'storage', { value: navigator.storage })
      Object.defineProperties(navigator.storage, {
        persisted: { value: reply === 'missing' ? undefined : async () => reply === 'already' },
        persist: {
          value:
            reply === 'missing'
              ? undefined
              : async () => {
                  sessionStorage.setItem('asked', '1')
                  if (reply === 'error') throw new Error('Blocked')
                  return reply === 'granted'
                },
        },
      })
    }, mode)
    await page.goto('/')
    await button(page, 'Manage closet').click()
    await page.getByText('Storage & offline', { exact: true }).click()
    const request = button(page, 'Request persistent storage')
    const summary = page.locator('.device-files')
    await expect(summary).toContainText('Automatic cutout')
    expect(await page.evaluate(() => sessionStorage.getItem('asked'))).toBeNull()
    if (mode === 'already' || mode === 'missing') {
      await expect(request).toHaveCount(0)
      if (mode === 'already') await expect(summary).toContainText('Persistent storage is on')
      else await expect(summary).not.toContainText('Persistent storage is on')
    } else {
      await expect(request).toBeVisible({ timeout: 2200 })
      await request.click()
      expect(await page.evaluate(() => sessionStorage.getItem('asked'))).toBe('1')
      await expect(summary).toContainText(
        mode === 'granted'
          ? 'Persistent storage is on'
          : mode === 'denied'
            ? 'Browser declined'
            : 'Couldn’t request',
      )
      await expect(request).toHaveCount(0)
    }
    await expect(button(page, 'Download backup')).toBeEnabled()
  })
}
