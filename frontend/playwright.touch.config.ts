import { defineConfig, devices } from '@playwright/test'
import base from './playwright.config'

export default defineConfig({
  ...base,
  grep: /@touch-flow/,
  outputDir: 'test-results-touch',
  use: { ...base.use, baseURL: 'http://localhost:4275', trace: 'on', headless: true },
  webServer: { command: 'pnpm run preview --port 4275', port: 4275, reuseExistingServer: false },
  projects: [
    { name: 'touch-390', use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: 'touch-android', use: { ...devices['Pixel 7'] } },
    // WebKit (iPhone 13) is installed in CI only; locally enable with TOUCH_WEBKIT=1.
    ...(process.env.CI || process.env.TOUCH_WEBKIT === '1' ? [{
      name: 'touch-webkit',
      // Software-rendered WebKit on CI runs these flows several times slower than Chromium.
      timeout: 240_000,
      use: { ...devices['iPhone 13'] },
    }] : []),
    { name: 'desktop-1440', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1000 } } },
  ],
})
