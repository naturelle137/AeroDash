import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { Then } = createBdd()
const leg = (page: Page, role: string) => page.locator(`[data-leg="${role}"]`)

Then('the wind limits of the {string} are reported as not checked', async ({ page }, role: string) => {
  await expect(leg(page, role)).toContainText('Wind limits not checked')
  await expect(leg(page, role)).toContainText('wind direction missing, wind speed missing')
  await expect(page.getByTestId('wind-limits-unavailable')).toBeVisible()
})

Then('the {string} shows {string}', async ({ page }, role: string, text: string) => {
  await expect(leg(page, role)).toContainText(text)
})

Then('the destination and alternate wind limits are captured as {string}', async ({ page, $testInfo }, name: string) => {
  const section = page.locator('.leg-wind-limits')
  // Tall viewport keeps sticky bars from covering the capture.
  const viewport = page.viewportSize()!
  await page.setViewportSize({ width: viewport.width, height: 4000 })
  expect(await section.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  const path = $testInfo.outputPath(`leg-wind-limits-${name}.png`)
  await section.screenshot({ path, animations: 'disabled' })
  await $testInfo.attach(name, { path, contentType: 'image/png' })
  await page.setViewportSize(viewport)
})

Then('the briefing pack wind limits of the {string} are captured as {string}', async ({ page, $testInfo }, role: string, name: string) => {
  const section = page.getByRole('dialog', { name: 'Briefing Pack preview' }).getByRole('region', { name: new RegExp(`Wind limits · ${role}`, 'i') })
  await section.evaluate(el => el.scrollIntoView({ block: 'center' }))
  const path = $testInfo.outputPath(`leg-wind-limits-${name}.png`)
  await section.screenshot({ path })
  await $testInfo.attach(name, { path, contentType: 'image/png' })
})
