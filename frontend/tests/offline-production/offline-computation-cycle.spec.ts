import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { answerValue } from '../fixtures/answers'
import { testPohAircraft } from '../fixtures/poh-aircraft'
import { openAdvancedSections } from '../fixtures/advanced-open'
import { startAsLocalFlight } from '../fixtures/local-flight'

test.beforeEach(({ page }) => startAsLocalFlight(page))

test.beforeEach(({ page }) => openAdvancedSections(page))

async function capture(page: Page, info: TestInfo, name: string) {
  const path = info.outputPath(`${name}.png`)
  await page.screenshot({ path, animations: 'disabled' })
  await info.attach(name, { path, contentType: 'image/png' })
}

// Synthetic 750 kg BEM + 100 kg payload + 50 kg fuel at arm 1 m. Linear table formula:
// 100 + phaseIndex*100 + mass-800 + PA/100 + temperature (metres), at PA 1000 ft and 10 °C.
test('cached app completes aircraft selection, Mass & Balance and Performance offline', async ({ page, context }, info) => {
  await page.addInitScript(() => localStorage.removeItem('aerodash:flightprep:draft'))
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)

  const profile = testPohAircraft()
  profile.weighingReports[0]!.bem = 750
  profile.loadPoints = [
    { name: 'Synthetic payload', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 1000, defaultQuantity: 100, unit: 'kg', allowableCategories: null, fuelTank: null },
    { name: 'Synthetic tank', kind: 'fuel', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 50, unit: 'kg', allowableCategories: null, fuelTank: { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } },
  ]
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({
    name: 'synthetic-cycle.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })),
  })
  await page.getByRole('button', { name: 'Verify D-TEST', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill('TS')
  await dialog.getByLabel('POH revision').fill('Synthetic wiring only - no real POH')
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()

  await context.setOffline(true)
  const reopened = await page.goto('/mass-balance')
  expect(reopened?.fromServiceWorker()).toBe(true)
  await expect(page.getByRole('banner').getByRole('status')).toHaveText('Browser offline')

  const picker = page.getByLabel('Select aircraft', { exact: true })
  const option = picker.locator('option').filter({ hasText: 'D-TEST' }).first()
  await picker.selectOption((await option.getAttribute('value'))!)
  const payload = page.getByRole('textbox', { name: 'Synthetic payload', exact: true })
  const tank = page.getByRole('textbox', { name: 'Synthetic tank', exact: true })
  await payload.fill('100'); await payload.blur()
  await tank.fill('50'); await tank.blur()

  const results = page.getByRole('region', { name: 'Calculation results', exact: true })
  const badge = page.locator('.state-badge')
  await expect(answerValue(page, 'load', 'tom')).toHaveText('900.0 kg')
  await expect(badge).toHaveText('WITHIN LIMITS')
  await results.scrollIntoViewIfNeeded()
  await capture(page, info, 'offline-cycle-mb-within')

  const performance = page.getByRole('region', { name: 'Takeoff & landing', exact: true })
  const takeoff = performance.getByRole('group', { name: 'Takeoff raw distances' })
  const landing = performance.getByRole('group', { name: 'Landing raw distances' })
  await performance.getByRole('radio', { name: 'Enter pressure altitude directly', exact: true }).check()
  await performance.getByLabel('Pressure altitude', { exact: true }).fill('1000')
  await performance.getByLabel('Temperature (°C)', { exact: true }).fill('10')
  const fuel = page.getByRole('region', { name: 'Fuel & Endurance', exact: true })
  await fuel.getByLabel('Planning method').selectOption('direct')
  await fuel.getByLabel('Trip Fuel (kg)').fill('20')
  await expect(takeoff).toContainText('900.0 kg')
  await expect(takeoff.locator('dd')).toHaveText(['220.0 m', '320.0 m'])
  await expect(landing).toContainText('880.0 kg')
  await expect(landing.locator('dd')).toHaveText(['400.0 m', '500.0 m'])

  const runway = page.getByRole('form', { name: 'Manual runway', exact: true })
  await runway.getByLabel('ICAO location indicator', { exact: true }).fill('EDXX')
  await runway.getByLabel('Runway designator', { exact: true }).fill('09')
  await runway.getByLabel('TORA — takeoff run available', { exact: true }).fill('1000')
  await runway.getByLabel('LDA — landing distance available', { exact: true }).fill('900')
  await runway.getByLabel('Field elevation', { exact: true }).fill('100')
  await takeoff.scrollIntoViewIfNeeded()
  await capture(page, info, 'offline-cycle-performance')

  // Over the synthetic 1200 kg limit the result must flip to the outside-envelope state.
  await payload.fill('450'); await payload.blur()
  await expect(badge).toHaveText('CRITICAL')
  await results.scrollIntoViewIfNeeded()
  await capture(page, info, 'offline-cycle-mb-outside')
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
})
