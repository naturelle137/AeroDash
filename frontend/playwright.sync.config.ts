import { defineConfig, devices } from '@playwright/test'

// Sign-in is compiled in only when the sync variables are set at build time, so this suite builds
// its own artifact into dist/sync and serves it. The values match docker-compose.yml.
const buildEnv = {
  VITE_SYNC_API_URL: 'http://localhost:3000',
  VITE_OIDC_ISSUER: 'http://localhost:8080/default',
  VITE_OIDC_CLIENT_ID: 'aerodash-spa',
}

export default defineConfig({
  testDir: './tests/sync-e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: 2,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report/sync', open: 'never' }]],
  use: { baseURL: 'http://localhost:4279', headless: true },
  projects: [1440, 390].map((width) => ({
    name: `chromium-${width}`,
    use: { ...devices['Desktop Chrome'], viewport: { width, height: 900 } },
  })),
  webServer: {
    command: 'pnpm exec vite build --outDir dist/sync && pnpm exec vite preview --outDir dist/sync --port 4279 --strictPort',
    port: 4279,
    reuseExistingServer: false,
    env: buildEnv,
    timeout: 240_000,
  },
})
