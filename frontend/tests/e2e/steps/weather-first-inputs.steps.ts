import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { chooseUnit } from '../../fixtures/unit-choice'
import { saveSyntheticRunway } from './manual-wind-components.steps'

const { When, Then } = createBdd()

When('the pilot enters temperature {string}, wind from {string} at {string} kt and QNH {string} in Weather',
  async ({ page }, temperature: string, direction: string, speed: string, qnh: string) => {
    await page.locator('#weather-temperature').fill(temperature)
    await page.locator('#weather-wind-direction').fill(direction)
    await page.locator('#weather-wind-speed').fill(speed)
    await page.locator('#weather-qnh').fill(qnh)
  })

When('the pilot enters runway heading {string} in Performance', async ({ page }, heading: string) => {
  await saveSyntheticRunway(page, '27', heading)
  const references = page.locator('details.advanced-section', { has: page.locator(':scope > summary', { hasText: 'Runway heading and references' }) })
  if (!(await references.evaluate((details: HTMLDetailsElement) => details.open))) await references.locator('summary').click()
  await page.locator('#wind-runway-heading').fill(heading)
})

Then('Performance shows the Weather temperature, wind and QNH as coming from Weather', async ({ page }) => {
  await expect(page.locator('#performance-temperature-used')).toHaveText('Temperature used: 15 °C')
  await expect(page.locator('#performance-temperature')).toBeHidden()
  await expect(page.locator('#wind-used')).toHaveText('Wind used: from 330°, 20 kt')
  await expect(page.locator('#wind-speed')).toBeHidden()
  await expect(page.locator('#performance-temperature-source')).toContainText('From Weather')
  await expect(page.getByText('Wind from Weather (manual entry)')).toBeVisible()
  await expect(page.locator('[aria-label="Wind components"]')).toContainText('Headwind10.0 kt')
  await expect(page.getByRole('radio', { name: 'Derive from QNH and field elevation', exact: true })).toBeHidden()
  await page.locator('summary', { hasText: 'Pressure altitude source override' }).click()
  await page.getByRole('radio', { name: 'Derive from QNH and field elevation', exact: true }).check()
  await expect(page.locator('#pa-qnh-source')).toContainText('QNH used: 1013 hPa')
  await expect(page.locator('#pa-qnh-source')).toContainText('From Weather')
})

When('the pilot types temperature {string} in Performance', async ({ page }, value: string) => {
  await page.locator('#prep-card-performance summary', { hasText: 'Temperature override' }).click()
  await page.locator('#performance-temperature').fill(value)
})

Then('Performance states that its temperature overrides Weather', async ({ page }) => {
  await expect(page.locator('#performance-temperature-source')).toContainText('overrides the Weather value')
  await expect(page.locator('#performance-temperature-used')).toHaveText('Temperature used: 30 °C')
  await expect(page.locator('#prep-card-performance summary', { hasText: 'Temperature override' })).toContainText('active')
  await expect(page.locator('#weather-temperature')).toHaveValue('15')
})

When('the pilot overrides the takeoff headwind with {string} kt in Performance', async ({ page }, value: string) => {
  await page.getByRole('group', { name: 'Wind and slope', exact: true }).locator('summary', { hasText: 'Advanced override' }).click()
  await page.locator('#performance-takeoff-headwind').fill(value)
})

Then('Performance shows {string} kt as the active takeoff headwind override', async ({ page }, value: string) => {
  const group = page.getByRole('group', { name: 'Wind and slope', exact: true })
  await expect(group.locator('[data-headwind-used~="takeoff"]')).toContainText(`Headwind used: ${value} kt (pilot-entered override)`)
  await expect(group.locator('summary', { hasText: 'Advanced override' })).toContainText('active')
  const landing = group.locator('[data-headwind-used~="landing"]')
  await expect(landing).toContainText('kt; crosswind')
  await expect(landing).not.toContainText('pilot-entered override')
})

When('the pilot follows the temperature link to Weather', async ({ page }) => {
  await page.getByRole('link', { name: 'Edit temperature in Weather', exact: true }).click()
})

Then('the Weather temperature field has focus', async ({ page }) => {
  await expect(page.locator('#weather-temperature')).toBeFocused()
})

Then('the weather-first evidence is captured as {string}', async ({ page, $testInfo }, name: string) => {
  const path = $testInfo.outputPath(`weather-first-${name}.png`)
  await page.locator('#prep-card-performance').scrollIntoViewIfNeeded()
  await page.screenshot({ path })
  await $testInfo.attach(`weather-first-${name}`, { path, contentType: 'image/png' })
})

When('the pilot changes the Weather wind unit to {string} and QNH unit to {string}', async ({ page }, windUnit: string, qnhUnit: string) => {
  const conditions = page.getByRole('region', { name: 'Conditions', exact: true })
  await chooseUnit(conditions, 'Wind speed unit', windUnit)
  await chooseUnit(conditions, 'QNH unit', qnhUnit)
})

Then('the Weather wind speed reads {string} and the QNH reads {string}', async ({ page }, speed: string, qnh: string) => {
  await expect(page.locator('#weather-wind-speed')).toHaveValue(speed)
  await expect(page.locator('#weather-qnh')).toHaveValue(qnh)
})

Then('the weather units evidence is captured as {string}', async ({ page, $testInfo }, name: string) => {
  const path = $testInfo.outputPath(`weather-units-${name}.png`)
  await page.screenshot({ path, fullPage: true })
  await $testInfo.attach(`Weather units ${name}`, { path, contentType: 'image/png' })
})

Then('Performance reports the missing temperature and wind once each with Weather links', async ({ page }) => {
  await expect(page.locator('#performance-temperature-used')).toContainText('Not entered · Edit temperature in Weather')
  await expect(page.locator('#wind-used')).toContainText('Not entered · Edit wind in Weather')
  await expect(page.locator('#performance-temperature-source')).toHaveCount(0)
  await expect(page.locator('#prep-card-performance').getByText('Edit temperature in Weather')).toHaveCount(1)
  await expect(page.locator('#prep-card-performance').getByText('Edit wind in Weather')).toHaveCount(1)
  await expect(page.locator('#prep-card-performance').getByText('Enter temperature here or in Weather')).toHaveCount(0)
  await expect(page.locator('#prep-card-performance').getByText('No wind entered')).toHaveCount(0)
})

Then('the missing pressure-altitude method is reported by its alert only', async ({ page }) => {
  const card = page.locator('#prep-card-performance')
  await expect(card.getByRole('alert').filter({ hasText: 'Choose a pressure altitude source.' })).toBeVisible()
  await expect(card.getByText('No method selected.')).toHaveCount(0)
})
