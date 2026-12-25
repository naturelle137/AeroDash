import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'
import { openAdvancedSections } from '../fixtures/advanced-open'
import { saveRunwayInputs } from '../runway-save'
import { msg } from '../fixtures/catalogue'

test.beforeEach(({ page }) => openAdvancedSections(page))

// Synthetic aircraft and aerodromes; wiring evidence only.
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
}

test('PDF backs the decision view with each aerodrome and entered fuel unit', async ({ page }, info) => {
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  const profile = { ...testPohAircraft(), registration: 'D-EBPN', icaoTypeDesignator: 'P208' }
  profile.weighingReports[0]!.bem = 500
  profile.certificationCategories[0]!.mtom = 650
  profile.loadPoints = [
    { name: 'Synthetic payload', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 1000, defaultQuantity: 100, unit: 'kg', allowableCategories: null, fuelTank: null },
    { name: 'Synthetic tank', kind: 'fuel', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 50, unit: 'kg', allowableCategories: null, fuelTank: { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } },
  ]
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic-order.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
  await page.getByRole('button', { name: 'Verify D-EBPN', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill('TS')
  await dialog.getByLabel('POH revision').fill('Synthetic wiring only')
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()
  await page.goto('/mass-balance')

  // Saved aerodromes first, then the flight, as a pilot with a populated library would find it.
  await saveRunway(page, 'LONG', '27', '100', '270', '2000', '1800')
  await saveRunway(page, 'SHRT', '09', '1500', '90', '900', '700')
  // A later session: the library is saved, the form is empty and closed.
  await page.reload()
  await page.getByTestId('disclaimer-gate-accept').click({ timeout: 2000 }).catch(() => undefined)
  const picker = page.getByLabel('Select aircraft', { exact: true })
  await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-EBPN' }).first().getAttribute('value'))!)
  await page.getByRole('textbox', { name: 'Synthetic payload', exact: true }).fill('100')
  await page.getByRole('textbox', { name: 'Synthetic tank', exact: true }).fill('50')
  await page.getByRole('textbox', { name: 'Synthetic tank', exact: true }).blur()
  const fuel = page.getByRole('region', { name: 'Fuel & Endurance', exact: true })
  await fuel.getByLabel('Planning method').selectOption('direct')
  await fuel.getByLabel('Trip Fuel unit').selectOption('L')
  await fuel.getByLabel('Trip Fuel (L)').fill('20')
  const flight = page.locator('#prep-card-flight')
  await flight.locator('#flight-departure').selectOption({ label: 'LONG runway 27' })
  await flight.getByLabel('Local flight: destination is the departure aerodrome').uncheck()
  await flight.locator('#flight-destination').selectOption({ label: 'SHRT runway 09' })
  await flight.locator('#flight-alternate').selectOption({ label: 'LONG runway 27' })
  await fuel.getByLabel('Alternate fuel (L)').fill('5')
  await page.locator('#weather-alternate-qnh').fill('1005')
  await page.locator('#weather-alternate-temperature').fill('10')
  await page.locator('#weather-alternate-wind-direction').fill('250')
  await page.locator('#weather-alternate-wind-speed').fill('4')
  await page.locator('#weather-qnh').fill('1013')
  await page.locator('#weather-temperature').fill('15')
  await page.locator('#weather-wind-direction').fill('270')
  await page.locator('#weather-wind-speed').fill('8')
  await page.locator('#weather-destination-qnh').fill('1003')
  await page.locator('#weather-destination-temperature').fill('18')
  await page.locator('#weather-destination-wind-direction').fill('90')
  await page.locator('#weather-destination-wind-speed').fill('6')

  const performance = page.getByRole('region', { name: 'Takeoff & landing', exact: true })
  await page.locator('select').filter({ hasText: 'Unknown or other configuration' }).selectOption('s9')
  for (const operation of ['takeoff', 'landing']) {
    await performance.locator(`#performance-${operation}-headwind`).fill('0')
    await performance.locator(`#performance-${operation}-slope`).fill('0')
  }
  const preview = page.getByRole('dialog', { name: 'Briefing Pack preview' })
  await page.getByRole('button', { name: 'Briefing Pack', exact: true }).click()
  await expect(preview.getByRole('region', { name: 'Destination: SHRT runway 09' })).toContainText('700')
  await expect(preview.getByRole('region', { name: 'Destination: SHRT runway 09' })).toContainText('90°')
  const fuelAppendix = preview.getByRole('region', { name: 'Fuel appendix' })
  await expect(preview.getByRole('region', { name: 'Alternate: LONG runway 27' })).toContainText('250°')
  await expect(fuelAppendix).toContainText('20.0 L')
  await expect(fuelAppendix).toContainText('5.0 L')
  await expect(fuelAppendix).not.toContainText('kg')
  expect(await preview.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  const out = `../docs/pr-artifacts/agent-10195`
  mkdirSync(out, { recursive: true })
  await page.screenshot({ path: `${out}/preview-${info.project.name}.png`, animations: 'disabled' })
  const download = page.waitForEvent('download')
  await preview.getByRole('button', { name: 'Download PDF' }).click()
  const gate = page.getByRole('alertdialog')
  if (await gate.isVisible()) {
    await gate.getByRole('button', { name: 'Review unverified data' }).click()
    await expect(gate.getByRole('region', { name: 'Unverified data review' })).toContainText('Destination: SHRT runway 09')
    await expect(gate.getByRole('region', { name: 'Unverified data review' })).toContainText('Alternate: LONG runway 27')
    await gate.getByRole('button', { name: 'Acknowledge unverified data and download PDF' }).click()
  }
  const lowFactor = gate.getByRole('button', { name: 'Continue with low safety factor' })
  if (await lowFactor.isVisible()) await lowFactor.click()
  const file = info.outputPath('briefing.pdf')
  await (await download).saveAs(file)
  const text = execFileSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8' })
  expect(text).toContain('Destination: SHRT runway 09')
  expect(text).toContain('Alternate: LONG runway 27')
  expect(text).toContain('700 m')
  expect(text).toMatch(/Landing distance from 50 ft\s+672 m\s+LDA 700 m/)
  expect(text).toContain('LDA 700 m')
  expect(text).toContain('90')
  expect(text).not.toContain('[POH:')
  const fuelText = text.split('Appendix')[1]!.split('Fuel')[1]!.split('Conversion uses')[0]!
  expect(fuelText).not.toContain('kg')
  expect(fuelText).toContain('20.0 L')
  expect(fuelText).toContain('5.0 L')
  const pages = text.split('\f')
  const disclaimer = pages.findIndex(page => page.includes('Disclaimer'))
  expect(disclaimer).toBeGreaterThanOrEqual(0)
  expect(disclaimer).toBeLessThan(3)
  execFileSync('pdftoppm', ['-png', '-scale-to', '1400', file, `${out}/pdf-${info.project.name}`])
})

/** Synthetic runway with a declared slope; the variation makes a magnetic wind computable. */
async function saveSlopedRunway(page: Page, icao: string, designator: string, heading: string, slope: string, direction?: 'up' | 'down') {
  const runway = page.getByRole('form', { name: 'Manual runway' })
  const fold = page.locator('details.runway-fold')
  if (!(await fold.evaluate((details: HTMLDetailsElement) => details.open))) await fold.locator('> summary').click()
  await runway.locator('details').evaluateAll((all) => all.forEach((details) => { (details as HTMLDetailsElement).open = true }))
  await runway.locator('#manual-runway-icao').fill(icao)
  await runway.locator('#manual-runway-designator').fill(designator)
  await runway.locator('#manual-runway-bearing').fill(heading)
  await runway.locator('#manual-runway-bearing-reference').selectOption('true')
  await runway.locator('#manual-runway-variation').fill('0')
  await runway.locator('#manual-runway-variation-direction').selectOption('E')
  await runway.locator('#manual-runway-tora').fill('2000')
  await runway.locator('#manual-runway-lda').fill('1800')
  await runway.locator('#manual-runway-elevation').fill('100')
  await runway.locator('#manual-runway-slope').fill(slope)
  if (direction) await runway.locator('#manual-runway-slope-direction').selectOption(direction)
  await runway.locator('#manual-runway-surface-type').selectOption('paved')
  await runway.locator('#manual-runway-surface-condition').selectOption('dry')
  await saveRunwayInputs(runway)
  await expect(runway.getByText('Manual runway inputs saved on this device.')).toBeVisible()
}

for (const language of ['de', 'en'] as const) {
  test(`the appendix states the entered wind reference and declared slope per aerodrome (${language})`, async ({ page }, info) => {
    test.setTimeout(180_000)
    await page.goto('/fleet')
    await page.getByTestId('disclaimer-gate-accept').click()
    const base = testPohAircraft()
    const rule = (reference: string) => ({ percent: -10, perUnits: 10, appliesTo: 'total', reference })
    const profile = {
      ...base, registration: 'D-EBPN', icaoTypeDesignator: 'P208', status: 'draft', schemaVersion: 4,
      weighingReports: [{ ...base.weighingReports[0]!, bem: 500 }],
      loadPoints: [{ name: 'Synthetic payload', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 1000, defaultQuantity: 100, unit: 'kg', allowableCategories: null, fuelTank: null }],
      // Headwind rules only: no source corrects a slope.
      performanceCorrections: { takeoff: { headwind: rule('SYNTHETIC p. 1') }, landing: { headwind: rule('SYNTHETIC p. 2') } },
    }
    await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic-slope.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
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

    await saveSlopedRunway(page, 'HOME', '27', '270', '0')
    await saveSlopedRunway(page, 'DEST', '09', '90', '2', 'down')
    await saveSlopedRunway(page, 'ALTN', '18', '180', '0')
    const flight = page.locator('#prep-card-flight')
    await flight.locator('#flight-departure').selectOption({ label: 'HOME runway 27' })
    await flight.locator('#flight-destination').selectOption({ label: 'DEST runway 09' })
    await flight.locator('#flight-alternate').selectOption({ label: 'ALTN runway 18' })
    for (const [prefix, direction, reference] of [['', '270', 'true'], ['destination-', '90', 'magnetic'], ['alternate-', '180', 'not-stated']] as const) {
      await page.locator(`#weather-${prefix}qnh`).fill('1013')
      await page.locator(`#weather-${prefix}temperature`).fill('15')
      await page.locator(`#weather-${prefix}wind-direction`).fill(direction)
      await page.locator(`#weather-${prefix}wind-speed`).fill('5')
      await page.locator(`#weather-${prefix}wind-reference`).selectOption(reference)
    }
    await page.waitForTimeout(1500)
    await page.evaluate((value) => localStorage.setItem('aerodash.disclaimer.lang.v1', value), language)
    await page.reload()
    await page.getByRole('button', { name: msg(language, 'bp.open'), exact: true }).click()

    const section = (role: 'departure' | 'destination' | 'alternate', aerodrome: string, designator: string) =>
      page.getByRole('region', { name: msg(language, 'bp.ap.title').replace('{role}', msg(language, `bp.role.${role}`)).replace('{aerodrome}', aerodrome).replace('{designator}', designator) })
    const slope = (percent: string) => msg(language, 'bp.ap.slopeInput').replace('{slope}', percent)
    const departure = section('departure', 'HOME', '27')
    const destination = section('destination', 'DEST', '09')
    const alternate = section('alternate', 'ALTN', '18')
    await expect(departure).toContainText(`270° ${msg(language, 'bp.ref.true')}, 5 kt`)
    await expect(destination).toContainText(`90° ${msg(language, 'bp.ref.magnetic')}, 5 kt`)
    await expect(alternate).toContainText(`180° ${msg(language, 'bp.ref.notStated')}, 5 kt`)
    await expect(departure).toContainText(slope('0'))
    await expect(destination).toContainText(slope('-2'))
    await expect(alternate).toContainText(slope('0'))

    // The level runways miss no slope correction; the 2 % downhill landing still does.
    const sheet = page.locator('.mb-print-sheet')
    const unapplied = (percent: string) => msg(language, 'perf.unavail.slopeNotApplied').replace('{value}', percent)
    await expect(sheet).toContainText(unapplied('-2'))
    await expect(sheet).not.toContainText(unapplied('0'))

    await destination.scrollIntoViewIfNeeded()
    const path = info.outputPath(`${language}-appendix-${info.project.name}.png`)
    await page.screenshot({ path, animations: 'disabled' })
    await info.attach(`${language}-appendix`, { path, contentType: 'image/png' })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false)
  })
}
