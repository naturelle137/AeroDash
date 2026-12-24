import { expect, test, type Page } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'
import { openAdvancedSections } from '../fixtures/advanced-open'
import { saveRunwayInputs } from '../runway-save'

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
  await runway.locator('#manual-runway-tora').fill(tora)
  await runway.locator('#manual-runway-lda').fill(lda)
  await runway.locator('#manual-runway-elevation').fill(elevation)
  await runway.locator('#manual-runway-surface-type').selectOption('paved')
  await runway.locator('#manual-runway-surface-condition').selectOption('dry')
  await saveRunwayInputs(runway)
  await expect(runway.getByText('Manual runway inputs saved on this device.')).toBeVisible()
}

test('landing is assessed at the destination with arrival mass and its own runway and conditions', async ({ page }, info) => {
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  // The accepted manual excerpt (type P208, 650 kg) makes the correction rules reachable.
  const profile = { ...testPohAircraft(), registration: 'D-EBPN', icaoTypeDesignator: 'P208' }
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

  await saveRunway(page, 'LONG', '27', '100', '270', '2000', '1800')
  await saveRunway(page, 'SHRT', '09', '1500', '90', '900', '200')
  const flight = page.locator('#prep-card-flight')
  await flight.locator('#flight-departure').selectOption({ label: 'LONG runway 27' })
  // A new preparation is a cross-country flight: the destination is asked for and landing waits for it.
  await expect(flight.getByLabel('Local flight: destination is the departure aerodrome')).not.toBeChecked()
  await expect(flight.locator('#flight-destination')).toBeVisible()
  const open = page.getByTestId('decision-view').locator('[data-state="missing"]').filter({ hasText: 'missing: destination aerodrome' })
  await expect(open).toHaveCount(2)
  const fresh = info.outputPath(`fresh-flight-${info.project.name}.png`)
  // The runway entry form is not the subject of this picture; without it the three selectors fit.
  await flight.screenshot({ path: fresh, animations: 'disabled', style: 'details.runway-fold { display: none !important }' })
  await info.attach('fresh-flight', { path: fresh, contentType: 'image/png' })
  await open.first().scrollIntoViewIfNeeded()
  const pairs = info.outputPath(`fresh-landing-${info.project.name}.png`)
  await page.screenshot({ path: pairs, animations: 'disabled' })
  await info.attach('fresh-landing', { path: pairs, contentType: 'image/png' })
  await flight.locator('#flight-destination').selectOption({ label: 'SHRT runway 09' })
  await page.locator('#weather-qnh').fill('1013')
  await page.locator('#weather-temperature').fill('15')
  await page.locator('#weather-destination-qnh').fill('1003')
  await page.locator('#weather-destination-temperature').fill('18')

  const performance = page.getByRole('region', { name: 'Takeoff & landing', exact: true })
  await page.locator('select').filter({ hasText: 'Unknown or other configuration' }).selectOption('s9')
  for (const operation of ['takeoff', 'landing']) {
    await performance.locator(`#performance-${operation}-headwind`).fill('0')
    await performance.locator(`#performance-${operation}-slope`).fill('0')
  }

  // Takeoff stays on the long departure runway with takeoff mass; landing is judged at the short destination runway.
  const takeoff = performance.locator('[data-corrected="takeoff"]')
  const landing = performance.locator('[data-corrected="landing"]')
  await expect(takeoff).toContainText('Takeoff LONG 27 corrected distances')
  await expect(takeoff.locator('[data-comparison="sufficient"]')).toContainText('TORA 2,000.0 m')
  await expect(landing).toContainText('Landing SHRT 09 corrected distances')
  await expect(landing.locator('[data-comparison="insufficient"]')).toContainText('LDA 200.0 m')
  await expect(performance.locator('[data-landing-conditions]')).toContainText('Landing SHRT 09: pressure altitude')

  async function shot(name: string) {
    await landing.scrollIntoViewIfNeeded()
    const path = info.outputPath(`${name}-${info.project.name}.png`)
    await page.screenshot({ path, animations: 'disabled' })
    await info.attach(name, { path, contentType: 'image/png' })
  }
  await shot('destination-no-fit')
  await page.getByRole('button', { name: 'Briefing Pack', exact: true }).click()
  const preview = page.getByRole('dialog', { name: 'Briefing Pack preview' })
  await expect(preview).toContainText('Landing SHRT 09')
  await expect(preview).toContainText('Takeoff LONG 27')
  await expect(preview.getByRole('region', { name: 'Destination: SHRT runway 09' })).toContainText('18 °C / 1003 hPa')
  await page.keyboard.press('Escape')

  // The same flight with the long runway as destination fits.
  await flight.locator('#flight-destination').selectOption({ label: 'LONG runway 27' })
  await expect(landing).toContainText('Landing LONG 27 corrected distances')
  await expect(landing.locator('[data-comparison="sufficient"]')).toContainText('LDA 1,800.0 m')
  await shot('destination-fit')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
  expect(overflow).toBe(false)
})
