import { defineConfig, devices } from '@playwright/test'

// This suite always serves the built artifact: the dev server has no service worker.
export default defineConfig({
  testDir: './tests/offline-production',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: 4,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report/offline', open: 'never' }]],
  // Traces keep DOM snapshots; the filmstrip costs CI time and artifact size.
  use: { baseURL: 'http://localhost:4278', headless: true, trace: { mode: 'on', screenshots: false } },
  webServer: { command: 'pnpm run preview --port 4278 --strictPort', port: 4278, reuseExistingServer: false },
  projects: [
    {
      name: 'chromium-320',
      testMatch: ['sticky-stack.spec.ts', 'trip-units-help.spec.ts'],
      use: { ...devices['Desktop Chrome'], viewport: { width: 320, height: 1000 } },
    },
    ...[390, 1440].map((width) => ({
      name: `chromium-${width}`,
      use: { ...devices['Desktop Chrome'], viewport: { width, height: 1000 } },
    })),
    {
      name: 'mobile-chromium',
      testMatch: ['offline.spec.ts', 'briefing-pack.spec.ts', 'offline-computation-cycle.spec.ts', 'theme-persistence.spec.ts'],
      use: { ...devices['Pixel 7'] },
    },
    ...(process.env.OFFLINE_WEBKIT === '1' ? [{
      name: 'mobile-webkit',
      testMatch: ['offline.spec.ts', 'briefing-pack.spec.ts', 'offline-computation-cycle.spec.ts', 'theme-persistence.spec.ts'],
      // Software-rendered WebKit on CI runs these flows 3-5x slower than Chromium.
      timeout: 240_000,
      use: { ...devices['iPhone 13'] },
    }] : []),
  ],
})
