import { expect, test } from '@playwright/test'
import { openUnit } from '../fixtures/unit-choice'
import { openAdvancedSections } from '../fixtures/advanced-open'
import { startAsLocalFlight } from '../fixtures/local-flight'

test.beforeEach(({ page }) => startAsLocalFlight(page))

test.beforeEach(({ page }) => openAdvancedSections(page))

test('QNH unit selectors sit on the same line right of their QNH fields without a visible heading', async ({ page }, info) => {
  await page.goto('/mass-balance')
  const accept = page.getByTestId('disclaimer-gate-accept')
  if (await accept.isVisible()) await accept.click()
  const forecast = page.getByRole('region', { name: 'Time-specific forecast' })
  await forecast.locator('details', { hasText: 'Pilot-entered forecast values (optional)' }).first().evaluate(item => { (item as HTMLDetailsElement).open = true })
  const pairs = [
    { field: page.locator('#weather-qnh'), unit: page.getByRole('button', { name: 'QNH unit: ' }).first() },
    { field: forecast.getByLabel('Forecast QNH (hPa)'), unit: forecast.getByLabel('QNH unit', { exact: true }) },
  ]
  for (const { field, unit } of pairs) {
    await field.scrollIntoViewIfNeeded()
    const a = (await field.boundingBox())!
    const b = (await unit.boundingBox())!
    expect(b.x).toBeGreaterThanOrEqual(a.x + a.width - 1)
    expect(Math.abs((b.y + b.height / 2) - (a.y + a.height / 2))).toBeLessThan(a.height / 2)
  }
  await expect(page.getByLabel('QNH unit', { exact: true })).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'QNH unit: ' })).toHaveCount(1)
  const weatherPath = info.outputPath(`weather-qnh-${info.project.name}.png`)
  await page.locator('fieldset.inputs').first().screenshot({ path: weatherPath, animations: 'disabled' })
  await info.attach('weather-qnh', { path: weatherPath, contentType: 'image/png' })
  const path = info.outputPath(`qnh-unit-inline-${info.project.name}.png`)
  await pairs[1]!.field.scrollIntoViewIfNeeded()
  await page.screenshot({ path, animations: 'disabled' })
  await info.attach('qnh-unit-inline', { path, contentType: 'image/png' })
})

test('temperature and wind speed unit selectors sit right of their fields with unchanged accessible names', async ({ page }, info) => {
  await page.goto('/mass-balance')
  const accept = page.getByTestId('disclaimer-gate-accept')
  if (await accept.isVisible()) await accept.click()
  const pairs = [
    { field: page.locator('#weather-temperature'), unit: page.getByRole('button', { name: 'Weather temperature unit: ' }) },
    { field: page.locator('#weather-wind-speed'), unit: page.getByRole('button', { name: 'Wind speed unit: ' }).first() },
  ]
  for (const { field, unit } of pairs) {
    await field.scrollIntoViewIfNeeded()
    const a = (await field.boundingBox())!
    const b = (await unit.boundingBox())!
    expect(b.x).toBeGreaterThanOrEqual(a.x + a.width - 1)
    expect(Math.abs((b.y + b.height / 2) - (a.y + a.height / 2))).toBeLessThan(a.height / 2)
  }
  await expect(page.getByTestId('weather-gust-unit')).toHaveText('kt')
  expect(await (await openUnit(page, 'Wind speed unit')).first().inputValue()).toBe('kt')
  const path = info.outputPath(`weather-temp-wind-${info.project.name}.png`)
  await page.locator('fieldset.inputs').first().screenshot({ path, animations: 'disabled' })
  await info.attach('weather-temp-wind', { path, contentType: 'image/png' })
})
