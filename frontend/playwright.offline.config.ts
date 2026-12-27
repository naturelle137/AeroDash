import { defineConfig, devices } from '@playwright/test'

// This suite always serves the built artifact: the dev server has no service worker.
export default defineConfig({
  testDir: './tests/offline-production',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: 4,
  // Shared CI runners occasionally stall one chromium-1440 page (different spec each time, also on develop);
  // one retry isolates the stall without raising any timeout. Local runs stay strict.
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report/offline', open: 'never' }]],
  // Traces keep DOM snapshots; the filmstrip costs CI time and artifact size.
  use: { baseURL: 'http://localhost:4278', headless: true, trace: { mode: 'on', screenshots: false } },
  webServer: { command: 'pnpm run preview --port 4278 --strictPort', port: 4278, reuseExistingServer: false },
  projects: [
    {
      name: 'chromium-320',
      // One spec per line, sorted, so parallel PRs add entries without conflicts.
      testMatch: [
        'conditions-fit.spec.ts',
        'fleet-contextual-help.spec.ts',
        'flight-prep-json.spec.ts',
        'handover-help.spec.ts',
        'mass-balance-result-help.spec.ts',
        'mass-balance-selector-help.spec.ts',
        'poh-correction-help.spec.ts',
        'sticky-stack.spec.ts',
        'trip-units-help.spec.ts',
        'weather-field-help.spec.ts',
        'wind-input-help.spec.ts',
      ],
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
