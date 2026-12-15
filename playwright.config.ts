import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, devices } from '@playwright/test'

// On macOS, give the test browser a private home for profile bookkeeping.
// Playwright clears test-results before the browser starts.
const firefoxHome = resolve('node_modules/.cache/atelier-firefox')
if (process.platform === 'darwin') mkdirSync(firefoxHome, { recursive: true })
const firefoxOptions =
  process.platform === 'darwin' ? { env: { CFFIXED_USER_HOME: firefoxHome } } : {}

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 20_000,
  expect: { timeout: 5_000 },
  reporter: 'list',
  workers: 3,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    // Keep the test instance independent of a developer's preview on another port.
    command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort --bypass-lock',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } } },
    {
      name: 'webkit',
      testIgnore: ['**/touch.spec.ts', '**/quota.spec.ts', '**/accessibility.spec.ts'],
      use: { ...devices['iPhone 13'] },
    },
    {
      name: 'desktop',
      testIgnore: ['**/touch.spec.ts'],
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'firefox',
      testIgnore: ['**/touch.spec.ts', '**/quota.spec.ts', '**/accessibility.spec.ts'],
      use: { ...devices['Desktop Firefox'], launchOptions: firefoxOptions },
    },
  ],
})
