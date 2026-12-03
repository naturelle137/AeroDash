import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { When, Then } = createBdd()

When('the pilot dismisses the warning banner', async ({ page }) => {
  await page.getByRole('button', { name: 'Dismiss warning' }).click()
})

When('the pilot prefers {word} motion', async ({ page }, motion: string) => {
  await page.emulateMedia({ reducedMotion: motion === 'reduced' ? 'reduce' : 'no-preference' })
})

Then('the Mass & Balance banner is labelled {string}', async ({ page, $testInfo }, label: string) => {
  const banner = page.getByTestId('state-banner')
  await expect(banner).toBeVisible()
  await expect(banner.locator('.state-banner__label')).toHaveText(label)
  await $testInfo.attach('banner', { body: await page.screenshot(), contentType: 'image/png' })
})

Then('the Mass & Balance banner is not displayed', async ({ page }) => {
  await expect(page.getByTestId('state-banner')).toHaveCount(0)
})

Then('the Mass & Balance banner offers no dismiss control', async ({ page }) => {
  await expect(page.getByTestId('state-banner').getByRole('button')).toHaveCount(0)
})

Then('the active preparation notifications still list {string}', async ({ page }, message: string) => {
  await expect(page.getByRole('region', { name: 'Active preparation notifications' })).toContainText(message)
})

Then('the critical banner is {word}', async ({ page }, rendering: string) => {
  const animation = await page.getByTestId('state-banner').evaluate(el => getComputedStyle(el).animationName)
  // Vue scopes keyframe names with a hash suffix.
  if (rendering === 'flashing') expect(animation).toMatch(/^banner-flash/)
  else expect(animation).toBe('none')
})

Then('the CRITICAL alert {string} is {word} without a dismiss control', async ({ page, $testInfo }, text: string, rendering: string) => {
  const alert = page.getByRole('alert').filter({ hasText: text }).last()
  await expect(alert).toBeVisible()
  await expect(alert.getByRole('button')).toHaveCount(0)
  await expect(alert).toHaveCSS('border-left-width', '3px')
  await expect(alert).toHaveCSS('animation-name', rendering === 'flashing' ? 'banner-flash' : 'none')
  await alert.scrollIntoViewIfNeeded()
  const path = $testInfo.outputPath(`critical-${text.split(/[ :]/).join('-')}-${rendering}-${page.viewportSize()!.width}.png`)
  await page.screenshot({ path, animations: 'disabled' })
  await $testInfo.attach('critical-alert', { path, contentType: 'image/png' })
})
