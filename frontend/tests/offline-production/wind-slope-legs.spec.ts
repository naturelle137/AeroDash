import { expect, test, type Page } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'
import { openAdvancedSections } from '../fixtures/advanced-open'

test.beforeEach(({ page }) => openAdvancedSections(page))

// Synthetic aerodromes and tables; not published declarations or POH values.
async function saveRunway(page: Page, icao: string, designator: string, elevation: string, heading: string, tora: string, lda: string) {
  const runway = page.getByRole('form', { name: 'Manual runway' })
  const fold = page.locator('details.runway-fold')
  if (!(await fold.evaluate((details: HTMLDetailsElement) => details.open))) await fold.locator('> summary').click()
  await runway.locator('details').evaluateAll((all) => all.forEach((details) => { (details as HTMLDetailsElement).open = true }))
  await runway.locator('#manual-runway-icao').fill(icao)
  await runway.locator('#manual-runway-designator').fill(designator)
  await runway.locator('#manual-runway-bearing').fill(heading)
  await runway.locator('#manual-runway-bearing-reference').selectOption('true')
  await runway.locator('#manual-runway-slope').fill('0')
  await runway.locator('#manual-runway-tora').fill(tora)
  await runway.locator('#manual-runway-lda').fill(lda)
  await runway.locator('#manual-runway-elevation').fill(elevation)
  await runway.locator('#manual-runway-surface-type').selectOption('paved')
  await runway.locator('#manual-runway-surface-condition').selectOption('dry')
  await runway.getByRole('button', { name: 'Save runway inputs' }).click()
  await expect(runway.getByText('Manual runway inputs saved on this device.')).toBeVisible()
}

test('stored level runways and per-leg wind survive reload and count a tailwind', async ({ page }, info) => {
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  // Synthetic rules and tables exercise the correction path; they are not POH data.
  const profile = { ...testPohAircraft(), registration: 'D-EBPN', icaoTypeDesignator: 'P208', schemaVersion: 4,
    performanceCorrections: { landing: { tailwind: { percent: 10, perUnits: 2, appliesTo: 'all', reference: 'SYNTHETIC p. 1' } } } }
  profile.weighingReports[0]!.bem = 500
  profile.certificationCategories[0]!.mtom = 650
  profile.loadPoints = [
    { name: 'Synthetic payload', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 1000, defaultQuantity: 100, unit: 'kg', allowableCategories: null, fuelTank: null },
    { name: 'Synthetic tank', kind: 'fuel', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 50, unit: 'kg', allowableCategories: null, fuelTank: { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } },
  ]
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic-destination.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
  await page.getByRole('button', { name: 'Verify D-EBPN', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill('TS')
  await dialog.getByLabel('POH revision').fill('Synthetic wiring only')
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()
  await page.goto('/mass-balance')
  const picker = page.getByLabel('Select aircraft', { exact: true })
  await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-EBPN' }).first().getAttribute('value'))!)
  await page.getByRole('textbox', { name: 'Synthetic payload', exact: true }).fill('100')
  await page.getByRole('textbox', { name: 'Synthetic tank', exact: true }).fill('50')
  await page.getByRole('textbox', { name: 'Synthetic tank', exact: true }).blur()
  const fuel = page.getByRole('region', { name: 'Fuel & Endurance', exact: true })
  await fuel.getByLabel('Planning method').selectOption('direct')
  await fuel.getByLabel('Trip Fuel (kg)').fill('20')

  await saveRunway(page, 'EDXA', '26', '100', '257', '2000', '1800')
  await saveRunway(page, 'EDXB', '05', '1500', '48', '1800', '1600')
  const flight = page.locator('#prep-card-flight')
  await flight.locator('#flight-departure').selectOption({ label: 'EDXA runway 26' })
  await flight.getByLabel('Local flight: destination is the departure aerodrome').uncheck()
  await flight.locator('#flight-destination').selectOption({ label: 'EDXB runway 05' })
  await page.locator('#weather-qnh').fill('1013')
  await page.locator('#weather-temperature').fill('15')
  await page.locator('#weather-destination-qnh').fill('1003')
  await page.locator('#weather-destination-temperature').fill('18')

  await page.locator('#weather-wind-direction').fill('230')
  await page.locator('#weather-wind-speed').fill('12')
  await page.locator('#weather-wind-reference').selectOption('true')
  await page.locator('#weather-destination-wind-direction').fill('70')
  await page.locator('#weather-destination-wind-speed').fill('8')
  await page.locator('#weather-destination-wind-reference').selectOption('true')
  const departure = flight.getByTestId('flight-leg-departure')
  const destination = flight.getByTestId('flight-leg-destination')
  await expect(departure).toContainText('headwind 10.6 kt')
  await expect(destination).toContainText('headwind 7.4 kt')
  const performance = page.getByRole('region', { name: 'Takeoff & landing', exact: true })
  await page.locator('select').filter({ hasText: 'Unknown or other configuration' }).selectOption('s9')
  await expect(performance.locator('[data-headwind-used~="takeoff"]')).toContainText('10.6 kt')
  await expect(performance.locator('[data-headwind-used~="landing"]')).toContainText('7.4 kt')
  await expect(performance).toContainText('0 % (declared runway slope')
  await expect(performance.locator('[data-corrected="landing"]')).not.toContainText('ERR-SYS-001')
  await expect(performance.locator('[data-comparison="insufficient"]')).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  for (const card of [departure, destination]) {
    const box = await card.boundingBox()
    expect(box).not.toBeNull()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(info.project.use.viewport!.width)
  }
  for (const [name, card] of [['departure', departure], ['destination', destination]] as const) {
    await card.evaluate(element => element.scrollIntoView({ block: 'center' }))
    await page.screenshot({ path: info.outputPath(`${name}-${info.project.name}.png`), animations: 'disabled' })
  }
  await page.reload()
  await expect(page.locator('#weather-wind-reference')).toHaveValue('true')
  await expect(page.locator('#weather-destination-wind-reference')).toHaveValue('true')
  await expect(departure).toContainText('headwind 10.6 kt')
  await expect(destination).toContainText('headwind 7.4 kt')
  const landingDistance = performance.locator('[data-corrected="landing"] .distances dd').last()
  const headwindDistance = Number((await landingDistance.innerText()).match(/^[\d,.]+/)![0].replaceAll(',', ''))
  await page.locator('#weather-destination-wind-direction').fill('230')
  await expect(destination).toContainText('tailwind')
  await expect(performance.locator('[data-headwind-used~="landing"]')).toContainText('tailwind')
  await expect.poll(async () => Number((await landingDistance.innerText()).match(/^[\d,.]+/)![0].replaceAll(',', ''))).toBeGreaterThan(headwindDistance)
  await page.locator('#weather-destination-wind-reference').selectOption('magnetic')
  await destination.getByRole('link', { name: 'missing: magnetic variation of EDXB' }).click()
  await expect(page.locator('#manual-runway-icao')).toHaveValue('EDXB')
  await page.locator('#manual-runway-variation').fill('2')
  await page.locator('#manual-runway-variation-direction').selectOption('E')
  await page.getByRole('form', { name: 'Manual runway' }).getByRole('button', { name: 'Save runway inputs' }).click()
  await expect(page.locator('#flight-departure')).toHaveValue('edxa|26')
  await expect(destination).toContainText('tailwind')
  await page.reload()
  await expect(destination).toContainText('tailwind')
  await expect(page.locator('#flight-departure')).toHaveValue('edxa|26')
})
