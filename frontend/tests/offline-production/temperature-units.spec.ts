import { expect, test } from '@playwright/test'
import { chooseUnit } from '../fixtures/unit-choice'
import { openAdvancedSections } from '../fixtures/advanced-open'

test.beforeEach(({ page }) => openAdvancedSections(page))

test('temperature entry converts and retains units offline', async ({ page, context }, info) => {
  await page.goto('/mass-balance')
  const accept = page.getByTestId('disclaimer-gate-accept')
  if (await accept.isVisible()) await accept.click()
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await context.setOffline(true)
  await page.locator('#weather-temperature').fill('15')
  await chooseUnit(page, 'Weather temperature unit', '°F')
  await expect(page.locator('#weather-temperature')).toHaveValue('59')
  await page.locator('#weather-temperature').scrollIntoViewIfNeeded()
  const weatherShot = info.outputPath('temperature-weather.png')
  await page.screenshot({ path: weatherShot, animations: 'disabled' })
  await info.attach('Weather temperature', { path: weatherShot, contentType: 'image/png' })
  const performance = page.getByRole('region', { name: 'Takeoff & landing', exact: true })
  await performance.getByLabel('Performance temperature unit').selectOption('°F')
  await performance.locator('#performance-temperature').fill('122.1')
  await expect(performance).toContainText('Temperature 122.1 °F')
  await performance.locator('#performance-temperature').scrollIntoViewIfNeeded()
  const performanceShot = info.outputPath('temperature-performance.png')
  await page.screenshot({ path: performanceShot, animations: 'disabled' })
  await info.attach('Performance temperature', { path: performanceShot, contentType: 'image/png' })
  await performance.locator('#performance-temperature').fill('invalid')
  await performance.getByLabel('Performance temperature unit').selectOption('°C')
  await expect(performance.locator('#performance-temperature')).toHaveValue('invalid')
})
