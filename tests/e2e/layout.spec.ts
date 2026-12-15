import { expect } from '@playwright/test'
import { test } from './fixtures'

for (const [width, height] of [
  [320, 500],
  [320, 568],
  [375, 667],
  [480, 320],
  [568, 320],
  [844, 390],
  [932, 430],
  [1280, 600],
  [390, 844],
  [430, 932],
  [768, 1024],
  [1024, 768],
  [1366, 768],
  [1440, 900],
]) {
  test(`lookbook actions and all pieces fit at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await expect(page.locator('.current')).toHaveCount(4)
    await page.evaluate(() => document.fonts.ready)
    const layout = await page.locator('main').evaluate((el) => {
      const frame = el.getBoundingClientRect()
      const targets = Array.from(el.querySelectorAll('.current,.command-bar button')).map(
        (button) => button.getBoundingClientRect(),
      )
      return {
        overflow: el.scrollWidth - el.clientWidth,
        smallestTab: Math.min(
          ...Array.from(
            el.querySelectorAll('.text-tab'),
            (tab) => tab.getBoundingClientRect().width,
          ),
        ),
        below: Math.max(...targets.map((target) => target.bottom - frame.bottom)),
        above: Math.max(...targets.map((target) => frame.top - target.top)),
      }
    })
    expect(layout.overflow).toBeLessThanOrEqual(1)
    expect(layout.below).toBeLessThanOrEqual(1)
    expect(layout.above).toBeLessThanOrEqual(1)
    expect(layout.smallestTab).toBeGreaterThanOrEqual(24)
  })
}
