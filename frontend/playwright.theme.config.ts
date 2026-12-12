import { defineConfig, devices } from '@playwright/test'

// Screenshot audit of the main views in both themes: desktop at both reference widths,
// mobile engines at their device width. WebKit (iPhone 13) is installed in CI only;
// locally enable it with THEME_WEBKIT=1.
// Output goes to THEME_AUDIT_DIR (default test-results-theme/theme-audit).
export default defineConfig({
  testDir: 'tests/theme-audit',
  outputDir: 'test-results-theme',
  use: { baseURL: 'http://localhost:4278', headless: true },
  webServer: { command: 'pnpm run preview --port 4278', port: 4278, reuseExistingServer: false },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    ...(process.env.CI || process.env.THEME_WEBKIT === '1' ? [{
      name: 'mobile-webkit',
      // Software-rendered WebKit on CI is several times slower than Chromium.
      timeout: 240_000,
      use: { ...devices['iPhone 13'] },
    }] : []),
    { name: 'mobile-android', use: { ...devices['Pixel 7'] } },
  ],
})
