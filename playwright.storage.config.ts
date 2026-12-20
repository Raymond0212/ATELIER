import { defineConfig } from '@playwright/test'
import base from './playwright.config'

// Opt in separately. One large set at a time limits peak memory, and tracing
// the photo transfers would duplicate hundreds of megabytes of fixture data.
export default defineConfig({
  ...base,
  testMatch: '**/*.storage.ts',
  workers: 1,
  timeout: 180_000,
  expect: { timeout: 45_000 },
  use: { ...base.use, trace: 'off' },
})
