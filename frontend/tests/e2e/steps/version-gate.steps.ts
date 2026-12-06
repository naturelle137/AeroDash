import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { mkdirSync } from 'node:fs'

const { Given, When, Then } = createBdd()

const RAISED_FLOOR = '99.0.0'

Given('the minimum safe version is raised above the running build', async ({ page }) => {
  await page.route('**/version.json', route =>
    route.fulfill({ json: { minSafeVersion: RAISED_FLOOR } }),
  )
})

When('the pilot opens AeroDash at {int} px', async ({ page }, width: number) => {
  await page.setViewportSize({ width, height: 900 })
  await page.goto('/')
})

Then('the update-required screen blocks the app', async ({ page }) => {
  const screen = page.getByTestId('version-blocked-screen')
  await expect(screen).toBeVisible()
  await expect(screen.getByRole('heading', { name: 'Application Update Required' })).toBeVisible()
  const width = page.viewportSize()?.width ?? 0
  mkdirSync('../docs/pr-artifacts/version-gate', { recursive: true })
  await page.screenshot({ path: `../docs/pr-artifacts/version-gate/blocked-${width}.png` })
})

Then('the update-required screen names the running and the required version', async ({ page }) => {
  const screen = page.getByTestId('version-blocked-screen')
  await expect(screen).toContainText(RAISED_FLOOR)
  await expect(screen.locator('strong').first()).toHaveText(/^\d+\.\d+\.\d+/)
})

Given('the pilot has opened AeroDash', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'AeroDash home' })).toBeVisible()
})

When('a new version is waiting', async ({ page }) => {
  await page.evaluate(async () => {
    type Pinia = { _s: Map<string, { onNeedsRefresh: () => void }> }
    const root = document.querySelector('#app') as unknown as {
      __vue_app__: { config: { globalProperties: { $pinia: Pinia } } }
    }
    root.__vue_app__.config.globalProperties.$pinia._s.get('pwaUpdate')!.onNeedsRefresh()
  })
})

Then('the update prompt offers only a reload', async ({ page }) => {
  const banner = page.getByRole('status').filter({ hasText: 'A new version of AeroDash is available.' })
  await expect(banner.getByRole('button')).toHaveText(['Reload to update'])
})
