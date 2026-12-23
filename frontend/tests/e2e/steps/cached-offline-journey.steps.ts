import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { testPohAircraft } from '../../fixtures/poh-aircraft'
import { saveRunwayInputs } from '../../runway-save'
import { runwayPairsComputed } from '../../fixtures/overrides'

const { Given, When, Then } = createBdd()

Given('the Flight Prep viewport is {int} by {int} and a synthetic aircraft is cached', async ({ page }, width: number, height: number) => {
  await page.setViewportSize({ width, height })
  await page.goto('/fleet')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  const profile = testPohAircraft()
  profile.weighingReports[0]!.bem = 750
  profile.loadPoints = [
    { name: 'Synthetic payload', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 1000, defaultQuantity: 100, unit: 'kg', allowableCategories: null, fuelTank: null },
    { name: 'Synthetic tank', kind: 'fuel', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 50, unit: 'kg', allowableCategories: null, fuelTank: { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } },
  ]
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
  await page.getByRole('button', { name: 'Verify D-TEST', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill('TS')
  await dialog.getByLabel('POH revision').fill('Synthetic wiring only')
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()
})

When('the pilot reopens Flight Prep offline', async ({ page, context }) => {
  await context.setOffline(true)
  await page.goto('/mass-balance')
  expect(await page.evaluate(() => navigator.onLine)).toBe(false)
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  const picker = page.getByLabel('Select aircraft', { exact: true })
  await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-TEST' }).first().getAttribute('value'))!)
})

Then('online forecast data is unavailable', async ({ page }) => {
  const forecast = page.getByRole('region', { name: 'Time-specific forecast' })
  await forecast.locator('details', { hasText: 'US airport forecast (optional)' }).first().evaluate(item => { (item as HTMLDetailsElement).open = true })
  await expect(forecast.getByRole('status')).toContainText('Browser offline')
})

When('the pilot prepares mass, fuel and manual runway performance offline', async ({ page }) => {
  for (const [name, value] of [['Synthetic payload', '100'], ['Synthetic tank', '50']]) {
    const input = page.getByRole('textbox', { name, exact: true })
    await input.fill(value!)
    await input.blur()
  }
  const results = page.getByRole('region', { name: 'Calculation results' })
  await expect(results.locator('dt', { hasText: 'Takeoff Mass' }).locator('xpath=following-sibling::dd[1]')).toContainText('900.0')
  await expect(results.locator('dt', { hasText: 'Zero Fuel Mass' }).locator('xpath=following-sibling::dd[1]')).toContainText('850.0')
  const fuel = page.getByRole('region', { name: 'Fuel & Endurance', exact: true })
  await fuel.getByLabel('Planning method').selectOption('direct')
  await fuel.getByLabel('Trip Fuel (kg)').fill('20')
  const arrival = (label: string) => fuel.locator('dt', { hasText: label }).locator('xpath=following-sibling::dd[1]')
  await expect(arrival('Takeoff mass')).toHaveText('900.0 kg')
  await expect(arrival('Trip fuel burned')).toHaveText('20.0 kg')
  await expect(arrival('Estimated arrival mass')).toHaveText('880.0 kg')
  await expect(arrival('Usable fuel remaining on arrival')).toHaveText('30.0 kg')
  const performance = page.getByRole('region', { name: 'Takeoff & landing', exact: true })
  const runway = page.getByRole('form', { name: 'Manual runway', exact: true })
  await runway.getByLabel('ICAO location indicator', { exact: true }).fill('EDXX')
  await runway.getByLabel('Runway designator', { exact: true }).fill('18')
  await runway.locator('#manual-runway-variation').fill('0')
  await runway.locator('#manual-runway-variation-direction').selectOption('E')
  await runway.getByLabel('TORA — takeoff run available', { exact: true }).fill('1000')
  await runway.getByLabel('LDA — landing distance available', { exact: true }).fill('900')
  await runway.getByLabel('Field elevation', { exact: true }).fill('1000')
  await runway.getByLabel('Surface type', { exact: true }).selectOption('paved')
  await runway.getByLabel('Surface condition', { exact: true }).selectOption('dry')
  await saveRunwayInputs(runway)
  await performance.getByRole('radio', { name: 'Enter pressure altitude directly', exact: true }).check()
  await performance.getByLabel('Pressure altitude', { exact: true }).fill('1000')
  await performance.getByLabel('Temperature (°C)', { exact: true }).fill('10')
  // The pairs no longer wait for pressure altitude or temperature; the uncorrected table values are in the Briefing Pack appendix.
  await expect.poll(async () => {
    const rows = await runwayPairsComputed(page)
    return rows.length === 4 && rows.every(row => !/missing: (pressure altitude|temperature|loading|runway)/.test(row))
  }).toBe(true)
})

Then('the briefing preview contains the offline preparation', async ({ page }) => {
  await page.getByRole('button', { name: 'Briefing Pack', exact: true }).click()
  const preview = page.getByRole('dialog', { name: 'Briefing Pack preview' })
  await expect(preview.getByRole('heading', { name: 'M&B results' })).toBeVisible()
  await expect(preview.getByRole('region', { name: 'Fuel appendix' })).toBeVisible()
  await expect(preview.getByRole('row', { name: 'Takeoff 900.0 kg 1.000 m MTOM' })).toBeVisible()
  await expect(preview.getByRole('row', { name: 'Zero fuel 850.0 kg' })).toBeVisible()
  await expect(preview.getByRole('region', { name: 'Fuel appendix' }).getByRole('row', { name: /Trip/ })).toContainText('20.0 kg')
  await expect(preview.getByTestId('decision-view-print')).toContainText('880.0 kg')
  await expect(preview).toContainText('EDXX')
  await expect(preview.getByTestId('decision-block-runway')).toContainText('Takeoff roll (TOR)')
  await expect(preview.getByTestId('decision-block-runway')).toContainText('Landing roll (LR)')
})

Then('offline journey evidence is captured at {int} pixels', async ({ page, $testInfo }, width: number) => {
  await $testInfo.attach(`offline-journey-${width}`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
})

When('the pilot enters payload {string} kg before connectivity is lost', async ({ page }, value: string) => {
  await page.goto('/mass-balance')
  const picker = page.getByLabel('Select aircraft', { exact: true })
  await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-TEST' }).first().getAttribute('value'))!)
  const input = page.getByRole('textbox', { name: 'Synthetic payload', exact: true })
  await input.fill(value)
  await input.blur()
  await expect(input).toHaveValue(value)
})

Then('the payload {string} kg is still entered', async ({ page }, value: string) => {
  await expect(page.getByRole('textbox', { name: 'Synthetic payload', exact: true })).toHaveValue(value)
})
