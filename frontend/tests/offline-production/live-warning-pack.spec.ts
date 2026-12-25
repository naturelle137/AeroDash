import { execFileSync } from 'node:child_process'
import { expect, test } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'
import { openAdvancedSections } from '../fixtures/advanced-open'
import { declareObstacle, deleteAllObstacles } from '../e2e/steps/obstacle-helpers'
import { saveRunwayInputs } from '../runway-save'
import { expectCellCount, rawCells } from '../fixtures/overrides'
import { startAsLocalFlight } from '../fixtures/local-flight'

test.beforeEach(({ page }) => startAsLocalFlight(page))

test.beforeEach(({ page }) => openAdvancedSections(page))

const obstacle = { description: 'Synthetic tree line', height: '50', heightUnit: 'ft', distance: '1000', distanceUnit: 'm' }

// Synthetic data establishes software wiring only, never aircraft applicability.
test('live partial edits recover, warnings follow their values and inline units fit 320px', async ({ page, context }, info) => {
  // Each derivation read opens and closes the Briefing Pack.
  test.setTimeout(180_000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  const profile = testPohAircraft()
  profile.weighingReports[0]!.bem = 750
  for (const table of profile.performanceProfiles!) {
    for (const point of table.dataPoints) if (point.mass === 800) point.mass = 757.4992579000001
  }
  profile.loadPoints = [
    { name: 'Synthetic payload', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 1000, defaultQuantity: 100, unit: 'kg', allowableCategories: null, fuelTank: null },
    { name: 'Synthetic tank', kind: 'fuel', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 50, unit: 'kg', allowableCategories: null, fuelTank: { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } },
  ]
  profile.windLimits = [{ component: 'MaxTotalWind', value: 15, classification: 'Limit' }]
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic-live.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
  await page.getByRole('button', { name: 'Verify D-TEST', exact: true }).click()
  const verification = page.getByRole('dialog')
  await verification.getByLabel('Verifier initials').fill('QA')
  await verification.getByLabel('POH revision').fill('Synthetic browser wiring only')
  await verification.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(verification).toBeHidden()
  await page.goto('/mass-balance')
  const picker = page.getByLabel('Select aircraft', { exact: true })
  await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-TEST' }).getAttribute('value'))!)
  const runway = page.getByRole('form', { name: 'Manual runway' })
  await runway.locator('#manual-runway-icao').fill('TEST')
  await runway.locator('#manual-runway-designator').fill('27')
  await runway.locator('#manual-runway-variation').fill('0')
  await runway.locator('#manual-runway-variation-direction').selectOption('E')
  await runway.locator('#manual-runway-tora').fill('1000')
  await runway.locator('#manual-runway-lda').fill('900')
  await runway.locator('#manual-runway-elevation').fill('0')
  await runway.locator('#manual-runway-surface-type').selectOption('paved')
  await runway.locator('#manual-runway-surface-condition').selectOption('dry')
  await saveRunwayInputs(runway)
  // Notifications now stand in their sections; the view as a whole is searched for them.
  const summary = page.locator('.fp-view')
  const decision = page.getByTestId('decision-view')
  await expect(page.getByText('Overall status')).toHaveCount(0)
  await expect(summary).toContainText('Unavailable assessments:')
  const perf = page.getByRole('region', { name: 'Takeoff & landing', exact: true })
  const fuel = page.getByRole('region', { name: 'Fuel & Endurance', exact: true })
  const action = page.getByRole('button', { name: 'Briefing Pack', exact: true })
  const preview = page.getByRole('dialog', { name: 'Briefing Pack preview' })
  for (const offline of [false, true]) {
    if (offline) { await context.setOffline(true); expect((await page.reload())?.fromServiceWorker()).toBe(true) }
    await expect(perf).not.toContainText('757.4992579000001')
    await expect(perf.getByRole('button', { name: /Compute|Calculate/ })).toHaveCount(0)
    const windUnassessed = /Unavailable assessments: [^.]*Wind limits/
    await expect(summary).toContainText(windUnassessed)
    await perf.getByLabel('Wind from (°, 1–360)').fill('270')
    await perf.getByLabel('Wind speed', { exact: true }).fill('40')
    await expect(summary).toContainText(windUnassessed)
    await expect(summary).not.toContainText('CRIT-WX-001')
    await perf.getByTestId('wind-limits-unavailable').screenshot({ path: info.outputPath(`wind-unassessed-${info.project.name}-${offline}.png`) })
    await perf.getByLabel('Runway heading (°, 1–360)').fill('270')
    await expect(summary).not.toContainText(windUnassessed)
    await expect(summary).toContainText('CRIT-WX-001')
    await expect(page.getByText('Overall status')).toHaveCount(0)
    for (const label of ['Runway heading (°, 1–360)', 'Wind from (°, 1–360)']) await perf.getByLabel(label).fill('')
    await perf.getByLabel('Wind speed', { exact: true }).fill('')
    await expect(summary).toContainText(windUnassessed)
    await expect(summary).not.toContainText('CRIT-WX-001')
    const ids = await page.locator('.fp-view > section[id^="prep-card-"]').evaluateAll(nodes => nodes.map(n => n.id))
    // The DOM order is also the natural focus order; sticky metadata is checked after scrolling.
    expect(ids.indexOf('prep-card-fuel')).toBeLessThan(ids.indexOf('prep-card-performance'))
    await fuel.getByLabel('Planning method').selectOption('duration')
    await fuel.getByLabel('Planned average consumption (kg/h)').fill('20')
    await fuel.getByLabel('Planned flight duration (min)').fill('60')
    await fuel.getByLabel('Reserve duration (min)').fill('120')
    await expect(summary).toContainText('WARN-FE-001')
    await expect(page.getByText('Overall status')).toHaveCount(0)
    await fuel.getByLabel('Reserve duration (min)').fill('0')
    await expect(summary).not.toContainText('WARN-FE-001')
    await fuel.getByLabel('Reserve duration (min)').fill('120')
    await fuel.getByRole('button', { name: 'Dismiss fuel shortfall warning' }).click()
    await expect(fuel.getByRole('button', { name: 'Dismiss fuel shortfall warning' })).toHaveCount(0)
    await expect(decision).toContainText('short by')
    // Obstacles are saved once with the runway; drop any left from the previous pass first.
    if (await page.locator('[data-obstacle-editor]').count()) await deleteAllObstacles(page)
    await declareObstacle(page, obstacle)
    await expect(decision).toContainText('missing: POH climb table (aircraft profile)')
    await expect(summary).not.toContainText('WARN-PF-001')
    await expect(decision).toContainText('short by')
    const payload = page.getByRole('textbox', { name: 'Synthetic payload', exact: true })
    await payload.fill('500'); await payload.blur()
    await expect(page.getByTestId('state-banner')).toContainText('CRITICAL')
    await expect(decision).toContainText('missing: POH climb table (aircraft profile)')
    await expect(page.getByText('Overall status')).toHaveCount(0)
    await expect(decision).toContainText('Unverified data')
    await decision.scrollIntoViewIfNeeded()
    await decision.screenshot({ path: info.outputPath(`decision-view-critical-${info.project.name}-${offline}.png`) })
    await payload.fill('100'); await payload.blur()
    await expect(page.getByTestId('state-banner')).not.toContainText('CRITICAL')
    await expect(page.getByText('Overall status')).toHaveCount(0)
    await decision.screenshot({ path: info.outputPath(`decision-view-warning-${info.project.name}-${offline}.png`) })
    await expect(decision).toContainText('short by')
    await deleteAllObstacles(page)
    await expect(decision).not.toContainText('missing: POH climb table (aircraft profile)')
    await expect(decision).toContainText('short by')
    await declareObstacle(page, obstacle)
    await perf.getByRole('radio', { name: 'Derive from QNH and field elevation' }).check()
    await perf.getByLabel('QNH', { exact: true }).fill('940')
    await perf.getByLabel('Pressure-altitude field elevation', { exact: true }).fill('-100')
    await perf.getByLabel('Temperature (°C)', { exact: true }).fill('10')
    await expect(summary).toContainText('WARN-UI-001')
    await expect(summary).toContainText('QNH 940 hPa is outside the standard')
    await perf.getByLabel('QNH', { exact: true }).fill('1000')
    await expect(summary).not.toContainText('WARN-UI-001')
    await perf.getByLabel('QNH', { exact: true }).fill('940')
    await expect(summary).toContainText('WARN-UI-001')
    await perf.screenshot({ path: info.outputPath(`summary-qnh-${info.project.name}-${offline}.png`) })
    await expect(decision).toContainText('short by')
    await expectCellCount(page, 'Landing', 2)
    const old = (await rawCells(page, 'Landing'))[0]!
    await fuel.getByLabel('Planned flight duration (min)').fill('90')
    await expect.poll(async () => (await rawCells(page, 'Landing'))[0]).not.toBe(old)
    await fuel.getByLabel('Planned flight duration (min)').fill('')
    await expectCellCount(page, 'Landing', 0)
    await expectCellCount(page, 'Takeoff', 2)
    await fuel.getByLabel('Planned flight duration (min)').fill('60')
    await expectCellCount(page, 'Landing', 2)
    const temperature = perf.getByLabel('Temperature (°C)', { exact: true })
    for (const invalid of ['', '-', '1e', 'Infinity']) {
      await temperature.fill(invalid)
      await expectCellCount(page, 'Takeoff', 0)
    }
    await temperature.fill('10')
    await expectCellCount(page, 'Takeoff', 2)
    await decision.scrollIntoViewIfNeeded()
    const summaryScreenshot = info.outputPath(`notification-summary-${info.project.name}-${offline}.png`)
    await page.screenshot({ path: summaryScreenshot })
    await info.attach(`notification-summary-${info.project.name}-${offline}`, { path: summaryScreenshot, contentType: 'image/png' })
    const originalViewport = page.viewportSize()!
    for (const width of [originalViewport.width, 320]) {
      await page.setViewportSize({ width, height: 1000 })
      for (const [inputId, unitId] of [['pa-qnh', 'pa-qnh-unit'], ['pa-elevation', 'pa-elevation-unit'], ['manual-runway-tora', 'manual-runway-tora-unit'], ['manual-runway-lda', 'manual-runway-lda-unit'], ['manual-runway-elevation', 'manual-runway-elevation-unit']]) {
        const scope = inputId.startsWith('manual-runway') ? page : perf
        const input = scope.locator(`#${inputId}`); const unit = scope.locator(`#${unitId}`)
        await input.scrollIntoViewIfNeeded()
        const a = (await input.boundingBox())!; const b = (await unit.boundingBox())!
        expect(b.x).toBeGreaterThanOrEqual(a.x + a.width)
        expect(Math.abs((b.y + b.height / 2) - (a.y + a.height / 2))).toBeLessThanOrEqual(4)
        expect(b.x + b.width).toBeLessThanOrEqual(width)
      }
      expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(width)
      await page.screenshot({ path: info.outputPath(`inline-${width}-${offline}.png`) })
    }
    await page.setViewportSize(originalViewport)
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    const sticky = page.getByRole('navigation', { name: 'Scrolled-past sections' })
    await expect(sticky.getByRole('button', { name: /Fuel & Endurance.*scroll to section/ })).toBeVisible()
    await expect(sticky.getByRole('button', { name: /Takeoff & landing.*scroll to section/ })).toBeVisible()
    const navigation = await sticky.getByRole('button').allTextContents()
    expect(navigation.findIndex(s => s.includes('Fuel & Endurance'))).toBeLessThan(navigation.findIndex(s => s.includes('Takeoff & landing')))
    const unassessed = await perf.getByTestId('wind-limits-unavailable').textContent()
    await action.click()
    const decisionPage = preview.getByTestId('decision-view-print')
    await expect(preview).not.toContainText('Overall status')
    await expect(preview).not.toContainText('Advisory preparation status')
    await expect(unassessed).toContain('Wind limits')
    await expect(decisionPage).toContainText('Load')
    await expect(decisionPage).toContainText('Fuel')
    await expect(decisionPage).toContainText('Runway')
    await decisionPage.scrollIntoViewIfNeeded()
    await page.screenshot({ path: info.outputPath(`briefing-decision-${originalViewport.width}-${offline}.png`) })
    await expect(preview.locator('.briefing-warning').filter({ hasText: 'Insufficient fuel for the entered trip plus reserve.' }).first()).toBeVisible()
    await expect(preview.locator('.briefing-warning').filter({ hasText: 'QNH 940 hPa is outside the standard 950–1100 hPa range' }).first()).toBeVisible()
    await expect(preview).not.toContainText('WARN-UI-001')
    await preview.getByText('QNH 940 hPa is outside the standard 950–1100 hPa range', { exact: false }).first().scrollIntoViewIfNeeded()
    const screenshot = info.outputPath(`briefing-qnh-${originalViewport.width}-${offline}.png`)
    await page.screenshot({ path: screenshot })
    await info.attach(`briefing-qnh-${originalViewport.width}-${offline}`, { path: screenshot, contentType: 'image/png' })
    await preview.getByRole('button', { name: 'Print Briefing Pack', exact: true }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Acknowledge unverified data and print' }).click()
    const pdf = info.outputPath(`value-warnings-${offline}.pdf`)
    await page.emulateMedia({ media: 'print' })
    await page.pdf({ path: pdf, preferCSSPageSize: true, printBackground: false })
    await page.emulateMedia({ media: 'screen' })
    await info.attach('native-value-warnings', { path: pdf, contentType: 'application/pdf' })
    // Inspect the captured artifact for the condition and fuel warnings.
    const pdfText = execFileSync('pdftotext', ['-layout', pdf, '-'], { encoding: 'utf8' })
      // A table cell may hyphenate a word across two lines.
      .replace(/\u2010\s+/g, '').replace(/\s+/g, ' ')
    expect(pdfText).toContain('Flight Preparation Briefing Pack')
    expect(pdfText).toContain('1962 ft, derived from QNH and field elevation (unrounded value used)')
    for (const control of ['Back to preparation', 'Print Briefing Pack', 'Select aircraft', 'Planning method']) {
      expect(pdfText).not.toContain(control)
    }
    expect(pdfText).not.toContain('WARN-UI-001')
    const qnhWarning = 'WARNING: QNH 940 hPa is outside the standard 950–1100 hPa range. Check the value.'
    expect(pdfText).toContain(qnhWarning)
    expect(pdfText).not.toContain('Overall status')
    expect(pdfText).not.toContain('Advisory preparation status')
    const fuelWarning = 'Insufficient fuel for the entered trip plus reserve.'
    expect(pdfText).toContain(fuelWarning)
    await page.keyboard.press('Escape')
    await fuel.getByLabel('Planning method').selectOption('direct')
    await fuel.getByLabel('Trip Fuel (kg)', { exact: true }).fill('20')
    await expectCellCount(page, 'Landing', 2)
    await fuel.getByLabel('Trip Fuel (kg)', { exact: true }).fill('999')
    await expectCellCount(page, 'Landing', 0)
    await expectCellCount(page, 'Takeoff', 2)
    // Reading the pack opened a fresh preview; a changed entry invalidates it again.
    await fuel.getByLabel('Trip Fuel (kg)', { exact: true }).fill('998')
    await page.keyboard.press('Control+p')
    await page.emulateMedia({ media: 'print' })
    await expect(page.locator('.mb-print-guard')).toBeVisible()
    await page.pdf({ path: info.outputPath(`closed-native-guard-${offline}.pdf`), preferCSSPageSize: true })
    await page.emulateMedia({ media: 'screen' })
  }
  expect(errors).toEqual([])
})
