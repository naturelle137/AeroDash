import { expect, test } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'
import { openAdvancedSections } from '../fixtures/advanced-open'
import { saveBriefingRunway } from '../fixtures/briefing-runway'
import { startAsLocalFlight } from '../fixtures/local-flight'

test.beforeEach(({ page }) => startAsLocalFlight(page))

test.beforeEach(({ page }) => openAdvancedSections(page))

test('estimated distances appear in the briefing online and offline', async ({ page, context }, info) => {
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  const profile = testPohAircraft()
  profile.weighingReports[0]!.bem = 900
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
  await saveBriefingRunway(page)
  const perf = page.getByRole('region', { name: 'Takeoff & landing', exact: true })
  async function calculate() {
    await perf.getByRole('radio', { name: 'Enter pressure altitude directly', exact: true }).check()
    await perf.getByLabel('Pressure altitude', { exact: true }).fill('1000')
    await perf.getByLabel('Temperature (°C)', { exact: true }).fill('10')
    await expect(perf.getByRole('group', { name: 'Takeoff raw distances' })).toContainText('418.0 mESTIMATED (CAA SSL 07)')
  }
  for (const offline of [false, true]) {
    if (offline) {
      await context.setOffline(true)
      expect((await page.reload())?.fromServiceWorker()).toBe(true)
      await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-TEST' }).first().getAttribute('value'))!)
    }
    await calculate()
    await page.getByRole('button', { name: 'Briefing Pack', exact: true }).click()
    const preview = page.getByRole('dialog', { name: 'Briefing Pack preview' })
    const distance = preview.getByTestId('decision-block-runway').getByRole('row').filter({ hasText: 'Takeoff distance to 50 ft' })
    await expect(distance).toContainText('523 m')
    await expect(distance).toContainText('ESTIMATED (CAA SSL 07)')
    const path = info.outputPath(`estimated-${offline ? 'offline' : 'online'}-${info.project.name}.png`)
    await page.screenshot({ path, animations: 'disabled', fullPage: true })
    await info.attach(`estimated-${offline ? 'offline' : 'online'}`, { path, contentType: 'image/png' })
    await page.keyboard.press('Escape')
  }
})


test('landing estimate and its source appear in the briefing', async ({ page }, info) => {
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  const profile = testPohAircraft()
  profile.weighingReports[0]!.bem = 850
  profile.loadPoints = [{ name: 'Synthetic tank', kind: 'fuel', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 50, unit: 'kg', allowableCategories: null, fuelTank: { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } }]
  profile.performanceProfiles = profile.performanceProfiles!.filter(table => table.flightPhase !== 'LandingDistance50ft')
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
  await saveBriefingRunway(page)
  await page.getByRole('textbox', { name: 'Synthetic tank', exact: true }).fill('50')
  const fuel = page.getByRole('region', { name: 'Fuel & Endurance', exact: true })
  await fuel.getByLabel('Planning method').selectOption('direct')
  await fuel.getByLabel('Trip Fuel (kg)').fill('0')
  const perf = page.getByRole('region', { name: 'Takeoff & landing', exact: true })
  await perf.getByRole('radio', { name: 'Enter pressure altitude directly', exact: true }).check()
  await perf.getByLabel('Pressure altitude', { exact: true }).fill('1000')
  await perf.getByLabel('Temperature (°C)', { exact: true }).fill('10')
  const landing = perf.getByRole('group', { name: 'Landing raw distances' })
  await expect(landing).toContainText('701.4 mESTIMATED (CAA SSL 07)')
  await landing.scrollIntoViewIfNeeded()
  const path = info.outputPath(`landing-estimate-${info.project.name}.png`)
  await page.screenshot({ path, animations: 'disabled' })
  await info.attach('landing-estimate', { path, contentType: 'image/png' })
  await page.getByRole('button', { name: 'Briefing Pack', exact: true }).click()
  const preview = page.getByRole('dialog', { name: 'Briefing Pack preview' })
  const distance = preview.getByTestId('decision-block-runway').getByRole('row').filter({ hasText: 'Landing distance from 50 ft' })
  await expect(distance).toContainText('1,004 m')
  await expect(distance).toContainText('ESTIMATED (CAA SSL 07)')
  const briefingPath = info.outputPath(`landing-briefing-${info.project.name}.png`)
  await page.screenshot({ path: briefingPath, animations: 'disabled' })
  await info.attach('landing-briefing', { path: briefingPath, contentType: 'image/png' })
})
