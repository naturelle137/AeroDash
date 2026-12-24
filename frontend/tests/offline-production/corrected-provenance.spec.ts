import { expect, test } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'
import { openAdvancedSections } from '../fixtures/advanced-open'
import { saveRunwayInputs } from '../runway-save'
import { closeBriefing, correctedSection, openBriefing } from '../fixtures/overrides'

const runwayAnswer = (page: import('@playwright/test').Page) => page.locator('#prep-card-summary').getByTestId('decision-block-runway')

test.beforeEach(({ page }) => openAdvancedSections(page))

for (const phase of ['TakeoffRoll', 'TakeoffDistance50ft'] as const) {
  test(`corrected provenance with missing ${phase}`, async ({ page }, info) => {
    await page.goto('/fleet')
    await page.getByTestId('disclaimer-gate-accept').click()
    const profile = testPohAircraft()
    profile.registration = 'D-EBPN'; profile.icaoTypeDesignator = 'P208'
    profile.weighingReports[0]!.bem = 600
    profile.certificationCategories[0]!.mtom = 650
    for (const table of profile.performanceProfiles!) for (const point of table.dataPoints) point.mass = point.mass === 800 ? 500 : 650
    profile.performanceProfiles = profile.performanceProfiles!.filter(table => table.flightPhase !== phase)
    await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
    await page.getByRole('button', { name: 'Verify D-EBPN', exact: true }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Verifier initials').fill('TS')
    await dialog.getByLabel('POH revision').fill('Synthetic wiring only')
    await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
    await expect(dialog).toBeHidden()
    await page.goto('/mass-balance')
    const picker = page.getByLabel('Select aircraft', { exact: true })
    await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-EBPN' }).first().getAttribute('value'))!)
    const perf = page.getByRole('region', { name: 'Takeoff & landing', exact: true })
    const runway = page.getByRole('form', { name: 'Manual runway', exact: true })
    await runway.getByLabel('ICAO location indicator', { exact: true }).fill('TEST')
    await runway.getByLabel('Runway designator', { exact: true }).fill('18')
    await runway.getByLabel('TORA — takeoff run available', { exact: true }).fill('100')
    await runway.getByLabel('TODA — takeoff distance available (optional)', { exact: true }).fill('5000')
    await runway.getByLabel('LDA — landing distance available', { exact: true }).fill('900')
    await runway.getByLabel('Field elevation', { exact: true }).fill('100')
    await runway.getByLabel('Surface type', { exact: true }).selectOption('paved')
    await runway.getByLabel('Surface condition', { exact: true }).selectOption('dry')
    await saveRunwayInputs(runway)
    await perf.getByRole('radio', { name: 'Enter pressure altitude directly', exact: true }).check()
    await perf.getByLabel('Pressure altitude', { exact: true }).fill('1000')
    await perf.getByLabel('Temperature (°C)', { exact: true }).fill('10')
    await page.getByRole('combobox', { name: 'Applicable manual configuration' }).selectOption('s9')
    await page.locator(`#performance-takeoff-headwind`).fill('0')
    await page.locator(`#performance-takeoff-slope`).fill('0')
    const marker = 'ESTIMATED (CAA SSL 07)'
    const answer = runwayAnswer(page)
    await expect(answer).toContainText(marker)
    await openBriefing(page)
    const corrected = correctedSection(page, 'Takeoff')
    await expect(corrected).toContainText(marker)
    await expect(corrected).toContainText('ground roll')
    await corrected.scrollIntoViewIfNeeded()
    const path = info.outputPath(`corrected-${phase}-${info.project.name}.png`)
    await page.screenshot({ path, animations: 'disabled' })
    await info.attach('corrected-provenance', { path, contentType: 'image/png' })
    await closeBriefing(page)
    await page.getByRole('button', { name: 'Briefing Pack', exact: true }).click()
    const briefing = page.getByRole('dialog', { name: 'Briefing Pack preview' })
    const decision = briefing.getByTestId('decision-block-runway')
    const rollRow = decision.locator('tr').filter({ hasText: 'Takeoff roll (TOR)' })
    const distanceRow = decision.locator('tr').filter({ hasText: 'Takeoff distance to 50 ft' })
    if (phase === 'TakeoffRoll') await expect(rollRow).toContainText(marker)
    else await expect(rollRow).not.toContainText(marker)
    await expect(distanceRow).toContainText(marker)

  })
}

test('FSM corrections retain extrapolated and estimated provenance in the briefing pack', async ({ page }, info) => {
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  const profile = testPohAircraft()
  profile.registration = 'D-TEST'
  profile.weighingReports[0]!.bem = 600
  profile.certificationCategories[0]!.mtom = 650
  for (const table of profile.performanceProfiles!) for (const point of table.dataPoints) point.mass = point.mass === 800 ? 500 : 650
  profile.performanceProfiles = profile.performanceProfiles!.filter(table => table.flightPhase !== 'TakeoffDistance50ft')
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
  await page.getByRole('button', { name: 'Verify D-TEST', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill('TS')
  await dialog.getByLabel('POH revision').fill('Synthetic wiring only')
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()
  await page.goto('/mass-balance')
  const picker = page.getByLabel('Select aircraft', { exact: true })
  await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-TEST' }).first().getAttribute('value'))!)
  const perf = page.getByRole('region', { name: 'Takeoff & landing', exact: true })
  const runway = page.getByRole('form', { name: 'Manual runway', exact: true })
  for (const [label, value] of [['ICAO location indicator', 'TEST'], ['Runway designator', '18'], ['TORA — takeoff run available', '100'], ['TODA — takeoff distance available (optional)', '5000'], ['LDA — landing distance available', '900'], ['Field elevation', '100']]) await runway.getByLabel(label!, { exact: true }).fill(value!)
  await runway.getByLabel('Surface type', { exact: true }).selectOption('paved')
  await runway.getByLabel('Surface condition', { exact: true }).selectOption('dry')
  await saveRunwayInputs(runway)
  await perf.getByRole('radio', { name: 'Enter pressure altitude directly', exact: true }).check()
  await perf.getByLabel('Pressure altitude', { exact: true }).fill('2100')
  await perf.getByLabel('Temperature (°C)', { exact: true }).fill('10')
  await page.locator(`#performance-takeoff-headwind`).fill('0')
  await page.locator(`#performance-takeoff-slope`).fill('2')
  await perf.getByLabel('Pilot-in-Command acknowledges extrapolated data').check()
  const marker = 'ESTIMATED — EXTRAPOLATED (+20 % penalty)'
  const answer = runwayAnswer(page)
  await expect(answer).toContainText(marker)
  const path = info.outputPath(`extrapolated-corrected-${info.project.name}.png`)
  await answer.scrollIntoViewIfNeeded()
  await page.screenshot({ path, animations: 'disabled' })
  await info.attach('extrapolated-corrected', { path, contentType: 'image/png' })
  await page.getByRole('button', { name: 'Briefing Pack', exact: true }).click()
  const briefing = page.getByRole('dialog', { name: 'Briefing Pack preview' })
  const decision = briefing.getByTestId('decision-block-runway')
  await expect(decision).toContainText(marker)
  await expect(decision).toContainText('ESTIMATED (CAA SSL 07)')
  await expect(decision).toContainText('ESTIMATED (FSM 3/75)')

})

for (const width of [1440, 390]) {
  test(`partial manual corrections at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/fleet')
    await page.getByTestId('disclaimer-gate-accept').click()
    const profile = testPohAircraft()
    profile.registration = 'D-EBPN'; profile.icaoTypeDesignator = 'P208'
    profile.weighingReports[0]!.bem = 600
    profile.certificationCategories[0]!.mtom = 650
    for (const table of profile.performanceProfiles!) for (const point of table.dataPoints) point.mass = point.mass === 800 ? 500 : 650
    await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
    await page.getByRole('button', { name: 'Verify D-EBPN', exact: true }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Verifier initials').fill('TS')
    await dialog.getByLabel('POH revision').fill('Synthetic wiring only')
    await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
    await expect(dialog).toBeHidden()
    await page.goto('/mass-balance')
    const picker = page.getByLabel('Select aircraft', { exact: true })
    await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-EBPN' }).first().getAttribute('value'))!)
    const perf = page.getByRole('region', { name: 'Takeoff & landing', exact: true })
    const runway = page.getByRole('form', { name: 'Manual runway', exact: true })
    await runway.getByLabel('ICAO location indicator', { exact: true }).fill('TEST')
    await runway.getByLabel('Runway designator', { exact: true }).fill('18')
    await runway.getByLabel('TORA — takeoff run available', { exact: true }).fill('100')
    await runway.getByLabel('TODA — takeoff distance available (optional)', { exact: true }).fill('5000')
    await runway.getByLabel('LDA — landing distance available', { exact: true }).fill('900')
    await runway.getByLabel('Field elevation', { exact: true }).fill('100')
    await runway.getByLabel('Surface type', { exact: true }).selectOption('paved')
    await runway.getByLabel('Surface condition', { exact: true }).selectOption('wet')
    await saveRunwayInputs(runway)
    await perf.getByRole('radio', { name: 'Enter pressure altitude directly', exact: true }).check()
    await perf.getByLabel('Pressure altitude', { exact: true }).fill('1000')
    await perf.getByLabel('Temperature (°C)', { exact: true }).fill('10')
    await page.getByRole('combobox', { name: 'Applicable manual configuration' }).selectOption('s9')
    await page.locator(`#performance-takeoff-headwind`).fill('-2')
    await page.locator(`#performance-takeoff-slope`).fill('1')
    const before = await runwayAnswer(page).innerText()
    await openBriefing(page)
    const corrected = correctedSection(page, 'Takeoff')
    await expect(corrected).toContainText('surface correction missing')
    await closeBriefing(page)
    await page.locator(`#performance-takeoff-headwind`).fill('-4')
    await expect.poll(() => runwayAnswer(page).innerText()).not.toBe(before)
    await runwayAnswer(page).scrollIntoViewIfNeeded()
    const path = info.outputPath(`partial-${width}.png`)
    await page.screenshot({ path, animations: 'disabled' })
    await info.attach(`partial-${width}`, { path, contentType: 'image/png' })
  })
}
