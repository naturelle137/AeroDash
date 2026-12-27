import { expect, test } from '@playwright/test'
import { startAsLocalFlight } from '../fixtures/local-flight'

test.beforeEach(({ page }) => startAsLocalFlight(page))

test('forecast tools sit in the closed More tools area and temperature controls', async ({ page, context }, info) => {
  await page.goto('/mass-balance')
  const accept = page.getByTestId('disclaimer-gate-accept')
  if (await accept.isVisible()) await accept.click()
  const forecast = page.getByRole('region', { name: 'Time-specific forecast' })
  await expect(forecast.getByRole('button', { name: 'Retrieve US forecast' })).toBeHidden()
  await expect(page.locator('#prep-card-weather').getByRole('region', { name: 'Time-specific forecast' })).toHaveCount(0)
  const temperature = await page.locator('#weather-temperature').boundingBox()
  const unit = await page.getByRole('button', { name: 'Weather temperature unit: ' }).boundingBox()
  expect(temperature).not.toBeNull()
  expect(unit).not.toBeNull()
  expect(Math.abs(temperature!.y - unit!.y)).toBeLessThan(5)
  await page.locator('#prep-card-weather').screenshot({ path: info.outputPath(`weather-${info.project.name}.png`), animations: 'disabled' })
  await page.getByText('More tools', { exact: true }).click()
  await forecast.getByText('US airport forecast (optional)').click()
  await expect(forecast.getByRole('button', { name: 'Retrieve US forecast' })).toBeVisible()
  await context.setOffline(true)
  await expect(forecast.getByRole('status')).toContainText('Browser offline')
})
