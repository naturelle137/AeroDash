import { expect, test, type Page, type TestInfo } from '@playwright/test'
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
  await runway.locator('#manual-runway-bearing-reference').selectOption('true')
  await runway.locator('#manual-runway-tora').fill(tora)
  await runway.locator('#manual-runway-lda').fill(lda)
  await runway.locator('#manual-runway-elevation').fill(elevation)
  await runway.locator('#manual-runway-slope').fill('0.5')
  await runway.locator('#manual-runway-slope-direction').selectOption('up')
  await runway.locator('#manual-runway-surface-type').selectOption('paved')
  await runway.locator('#manual-runway-surface-condition').selectOption('dry')
  await saveRunwayInputs(runway)
  await expect(runway.getByText('Manual runway inputs saved on this device.')).toBeVisible()
}


// Synthetic aircraft with 100 kg payload and 50 kg fuel; trip 20 kg, alternate 10 kg.
async function prepare(page: Page, alternateLda: string | null) {
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  const profile = { ...testPohAircraft(), registration: 'D-EBPN', icaoTypeDesignator: 'P208' }
  profile.weighingReports[0]!.bem = 500
  profile.certificationCategories[0]!.mtom = 650
  profile.loadPoints = [
    { name: 'Synthetic payload', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 1000, defaultQuantity: 100, unit: 'kg', allowableCategories: null, fuelTank: null },
    { name: 'Synthetic tank', kind: 'fuel', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 50, unit: 'kg', allowableCategories: null, fuelTank: { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } },
  ]
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic-alternate.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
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
  if (alternateLda) await saveRunway(page, 'ALTN', '09', '1500', '90', alternateLda, alternateLda)
  const flight = page.locator('#prep-card-flight')
  await flight.locator('#flight-departure').selectOption({ label: 'LONG runway 27' })
  await page.locator('#weather-qnh').fill('1013')
  await page.locator('#weather-temperature').fill('15')
  if (alternateLda) {
    await flight.locator('#flight-alternate').selectOption({ label: 'ALTN runway 09' })
    await fuel.locator('#fe-alternate-fuel').fill('10')
    await page.locator('#weather-alternate-qnh').fill('1003')
    await page.locator('#weather-alternate-temperature').fill('18')
    await page.locator('#weather-alternate-wind-direction').fill('90')
    await page.locator('#weather-alternate-wind-speed').fill('5')
    await page.locator('#weather-alternate-wind-reference').selectOption('true')
  }
  await page.locator('select').filter({ hasText: 'Unknown or other configuration' }).selectOption('s9')
  const performance = page.getByRole('region', { name: 'Takeoff & landing', exact: true })
  for (const operation of ['takeoff', 'landing']) {
    await performance.locator(`#performance-${operation}-headwind`).fill('0')
    await performance.locator(`#performance-${operation}-slope`).fill('0')
  }
}

async function shot(page: Page, info: TestInfo, name: string) {
  const alternate = page.getByTestId('decision-block-alternate-landing')
  await (await alternate.count() ? alternate : page.getByTestId('decision-view')).scrollIntoViewIfNeeded()
  const path = info.outputPath(`${name}-${info.project.name}.png`)
  await page.screenshot({ path, animations: 'disabled' })
  await info.attach(name, { path, contentType: 'image/png' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false)
}

test('an alternate with enough LDA is judged with its own conditions and the lighter arrival mass', async ({ page }, info) => {
  await prepare(page, '1200')
  const group = page.getByTestId('decision-block-alternate-landing')
  await expect(group).toContainText('Alternate: ALTN 09')
  await expect(group).toContainText('Mass at the alternate')
  await expect(page.getByTestId('decision-row-alternate-landing-ld')).toHaveAttribute('data-state', 'ok')
  await expect(page.getByTestId('decision-row-alternate-landing-lr')).toHaveAttribute('data-state', 'ok')
  // The landing mass row keeps the destination (trip) arrival mass.
  await expect(page.getByTestId('decision-row-load-landing-mass')).toBeVisible()
  await shot(page, info, 'alternate-fit')
  await page.getByRole('button', { name: 'Briefing Pack', exact: true }).click()
  const preview = page.getByRole('dialog', { name: 'Briefing Pack preview' })
  await expect(preview).toContainText('Alternate: ALTN 09')
  const alternate = preview.getByRole('region', { name: 'Alternate: ALTN runway 09' })
  await expect(alternate).toContainText('18 °C / 1003 hPa')
  await expect(alternate).toContainText('Landing componentHeadwind 5 kt; crosswind 0 kt')
  await expect(alternate).toContainText('Landing slope input0.5 %')
})

test('a short alternate LDA stands out', async ({ page }, info) => {
  await prepare(page, '150')
  await expect(page.getByTestId('decision-row-alternate-landing-ld')).toHaveAttribute('data-state', 'failing')
  await shot(page, info, 'alternate-short')
})

test('a missing alternate value is named at its input, and no alternate shows nothing', async ({ page }, info) => {
  await prepare(page, '1200')
  await page.locator('#weather-alternate-qnh').fill('')
  await expect(page.getByTestId('decision-row-alternate-landing-ld')).toContainText('missing: alternate QNH')
  await page.locator('#flight-alternate').selectOption({ label: 'No alternate' })
  await expect(page.getByTestId('decision-block-alternate-landing')).toHaveCount(0)
  await expect(page.getByTestId('conditions-alternate')).toHaveCount(0)
  await shot(page, info, 'alternate-none')
})
