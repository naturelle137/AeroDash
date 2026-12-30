import { expect, test, type Page } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'
import { openAdvancedSections } from '../fixtures/advanced-open'
import { msg } from '../fixtures/catalogue'
import { saveRunwayInputs } from '../runway-save'

// Synthetic reports; no live weather service.
const SHOTS = process.env.WIND_RANGE_SHOTS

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
  await saveRunwayInputs(runway)
  await expect(runway.getByText('Manual runway inputs saved on this device.')).toBeVisible()
}

/** A synthetic aircraft with tables, its load and two runways: departure heading 270, destination heading 090. */
async function prepare(page: Page) {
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
  await saveRunway(page, 'SHRT', '09', '1500', '90', '900', '700')
}

async function serve(page: Page) {
  const reports: Record<string, string> = { LONG: '21004KT 160V250 CAVOK 15/08 Q1013', SHRT: 'VRB02KT CAVOK 18/07 Q1003' }
  await page.route('https://wxdecoder.com/api/wx/*', async (route) => {
    const station = route.request().url().split('/').pop()!
    const now = new Date()
    now.setUTCSeconds(0, 0)
    const stamp = now.toISOString().slice(8, 16).replace(/[T:]/g, '')
    const metar = { raw: `${station} ${stamp}Z ${reports[station]}`, station, reportTime: now.toISOString(), reportTimeKnown: true }
    return route.fulfill({ json: { metar }, headers: { 'access-control-allow-origin': '*' } })
  })
}

for (const lang of ['en', 'de'] as const) {
  test(`a changing wind is taken over with one tap and counted on every runway (${lang})`, async ({ page }) => {
    await serve(page)
    await prepare(page)
    const flight = page.locator('#prep-card-flight')
    await flight.locator('#flight-departure').selectOption({ label: 'LONG runway 27' })
    await flight.locator('#flight-destination').selectOption({ label: 'SHRT runway 09' })
    if (lang === 'de') {
      // The stored preparation is restored after the language reload.
      await page.waitForTimeout(1200)
      await page.evaluate(() => localStorage.setItem('aerodash.disclaimer.lang.v1', 'de'))
      await page.reload()
      await expect(page.locator('html')).toHaveAttribute('lang', 'de')
    }
    const width = page.viewportSize()!.width
    const weather = page.locator('#prep-card-weather')
    await weather.getByRole('button', { name: msg(lang, 'wx.all.button'), exact: true }).click()
    const uses = weather.getByRole('button', { name: msg(lang, 'wx.panel.use'), exact: true })
    await expect(uses).toHaveCount(2)
    const span = msg(lang, 'wx.range.span').replace('{from}', '160').replace('{to}', '250')
    const variable = msg(lang, 'wx.range.variable')
    await expect(weather.getByTestId('weather-proposal').first()).toContainText(span)
    await uses.nth(0).click()
    await uses.nth(1).click()

    await expect(page.locator('#weather-wind-direction')).toHaveValue('210')
    await expect(page.locator('#weather-wind-speed')).toHaveValue('4')
    await expect(page.locator('#weather-destination-wind-direction')).toHaveValue('')
    await expect(page.locator('#weather-destination-wind-speed')).toHaveValue('2')
    const departureRange = page.getByTestId('weather-wind-range')
    await expect(departureRange).toContainText(span)
    await expect(page.getByTestId('weather-destination-wind-range')).toContainText(variable)
    const remove = departureRange.getByRole('button', { name: msg(lang, 'wx.range.remove'), exact: true })
    expect((await remove.boundingBox())!.height).toBeGreaterThanOrEqual(44)

    // Runway 27: the range reaches 110 degrees off the heading. VRB counts in full against runway 09.
    const runways = page.getByTestId('decision-view').getByTestId('decision-block-runway')
    const number = (value: string) => lang === 'de' ? value.replace('.', ',') : value
    await expect(runways).toContainText(span)
    await expect(runways).toContainText(variable)
    await expect(runways).toContainText(number('1.4'))
    await expect(runways).not.toContainText(msg(lang, 'mbp.decision.in.takeoffWind'))
    await expect(runways).not.toContainText(msg(lang, 'mbp.decision.in.landingWind'))
    // This profile has no tailwind correction of its own: that is the input named as missing.
    const correction = msg(lang, 'mbp.decision.in.tailwindCorrection')
    await expect(runways).toContainText(correction)
    if (SHOTS) await runways.screenshot({ path: `${SHOTS}/${lang}-${width}-runways-no-tailwind-correction.png`, animations: 'disabled' })
    // The configuration of the tables supplies it: the distances are calculated with the same component.
    await page.locator('select').filter({ has: page.locator('option[value="s9"]') }).selectOption('s9')
    await expect(runways).not.toContainText(correction)
    await expect(runways).toContainText(number('1.4'))
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    if (SHOTS) {
      await departureRange.scrollIntoViewIfNeeded()
      await page.screenshot({ path: `${SHOTS}/${lang}-${width}-wind-entry.png`, animations: 'disabled' })
      await runways.screenshot({ path: `${SHOTS}/${lang}-${width}-runways.png`, animations: 'disabled' })
    }

    await page.getByRole('button', { name: msg(lang, 'bp.open'), exact: true }).click()
    const preview = page.getByRole('dialog')
    await expect(preview).toContainText(span)
    await expect(preview).toContainText(variable)
    if (SHOTS) await preview.getByText(span).last().screenshot({ path: `${SHOTS}/${lang}-${width}-briefing-line.png` })
    await page.keyboard.press('Escape')

    // Stored with the draft.
    await page.waitForTimeout(1200)
    await page.reload()
    await expect(page.getByTestId('weather-wind-range')).toContainText(span)
    await expect(page.getByTestId('weather-destination-wind-range')).toContainText(variable)

    // The flight back carries each aerodrome's range with it, and switching restores the outbound one.
    await page.getByRole('button', { name: msg(lang, 'mbp.return.plan'), exact: true }).click()
    await expect(page.getByText(msg(lang, 'mbp.return.done'))).toBeVisible()
    await expect(page.getByTestId('weather-wind-range')).toContainText(variable)
    await page.waitForTimeout(1200)
    await page.reload()
    await expect(page.getByTestId('weather-wind-range')).toContainText(variable)
    await page.getByTestId('switch-direction').click()
    await expect(page.getByTestId('weather-wind-range')).toContainText(span)
    await expect(page.getByTestId('weather-destination-wind-range')).toContainText(variable)

    // Removing the range leaves the mean direction; typing a direction removes it too.
    await page.getByTestId('weather-wind-range').getByRole('button').click()
    await expect(page.getByTestId('weather-wind-range')).toHaveCount(0)
    await expect(page.locator('#weather-wind-direction')).toHaveValue('210')
    await expect(runways).not.toContainText(span)
    await page.locator('#weather-destination-wind-direction').fill('90')
    await expect(page.getByTestId('weather-destination-wind-range')).toHaveCount(0)
    await expect(runways).not.toContainText(variable)
  })
}
