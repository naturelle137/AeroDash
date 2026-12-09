import { expect, test } from '@playwright/test'

test('weather forecast fold and temperature controls', async ({ page, context }, info) => {
  await page.goto('/mass-balance')
  const accept = page.getByTestId('disclaimer-gate-accept')
  if (await accept.isVisible()) await accept.click()
  const forecast = page.getByRole('region', { name: 'Time-specific forecast' })
  await expect(forecast.getByRole('button', { name: 'Retrieve US forecast' })).toHaveCount(0)
  const temperature = await page.locator('#weather-temperature').boundingBox()
  const unit = await page.getByLabel('Weather temperature unit').boundingBox()
  expect(temperature).not.toBeNull()
  expect(unit).not.toBeNull()
  expect(Math.abs(temperature!.y - unit!.y)).toBeLessThan(5)
  await page.locator('#prep-card-weather').screenshot({ path: info.outputPath(`weather-${info.project.name}.png`), animations: 'disabled' })
  await forecast.getByText('US airport forecast (optional)').click()
  await expect(forecast.getByRole('button', { name: 'Retrieve US forecast' })).toBeVisible()
  await context.setOffline(true)
  await expect(forecast.getByRole('status')).toContainText('Browser offline')
})
