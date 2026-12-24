import { expect, test } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'
import { openAdvancedSections } from '../fixtures/advanced-open'
import { saveBriefingRunway } from '../fixtures/briefing-runway'
import { startAsLocalFlight } from '../fixtures/local-flight'

test.beforeEach(({ page }) => startAsLocalFlight(page))

test.beforeEach(({ page }) => openAdvancedSections(page))

// Synthetic arithmetic only: 750 kg BEM + 100 kg payload, no fuel. Linear table
// formula: 100 + phaseIndex*100 + mass-800 + PA/100 + temperature (metres).
test('electric landing distances use the unchanged takeoff mass and invalidate on loading changes', async ({ page }, info) => {
  await page.addInitScript(() => localStorage.removeItem('aerodash:flightprep:draft'))
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  const profile = testPohAircraft()
  profile.powertrain = 'electric'
  profile.batteryPack = { usableEnergyKwh: 30, reserveFloorKwh: 5 }
  profile.weighingReports[0]!.bem = 750
  profile.loadPoints = [
    { name: 'Synthetic payload', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 1000, defaultQuantity: 100, unit: 'kg', allowableCategories: null, fuelTank: null },
  ]
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic-electric-landing.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
  await page.getByRole('button', { name: `Verify ${profile.registration}`, exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill('TS')
  await dialog.getByLabel('POH revision').fill('Synthetic wiring only')
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()
  await page.goto('/mass-balance')
  const picker = page.getByLabel('Select aircraft', { exact: true })
  await picker.selectOption((await picker.locator('option').filter({ hasText: profile.registration }).first().getAttribute('value'))!)
  await saveBriefingRunway(page)
  const performance = page.getByRole('region', { name: 'Takeoff & landing', exact: true })
  const landing = performance.getByRole('group', { name: 'Landing raw distances' })
  const payload = page.getByRole('textbox', { name: 'Synthetic payload', exact: true })
  await payload.fill('100'); await payload.blur()
  await performance.getByRole('radio', { name: 'Enter pressure altitude directly', exact: true }).check()
  await performance.getByLabel('Pressure altitude', { exact: true }).fill('1000')
  await performance.getByLabel('Temperature (°C)', { exact: true }).fill('10')
  await expect(landing.locator('dd')).toHaveText(['370.0 m', '470.0 m'])
  await expect(performance.getByRole('list', { name: 'Masses used' }).or(performance.getByLabel('Masses used'))).toContainText('electric energy use does not reduce mass')
  const energy = page.getByRole('region', { name: 'Energy & Endurance' })
  await energy.getByLabel('Current available energy (kWh)').fill('31')
  await expect(energy).toContainText('Energy budget unavailable')
  await expect(landing.locator('dd')).toHaveText(['370.0 m', '470.0 m'])
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await page.getByRole('button', { name: 'Briefing Pack', exact: true }).click()
    const preview = page.getByRole('dialog', { name: 'Briefing Pack preview' })
    await expect(preview).toContainText('850.0 kg')
    await expect(preview).toContainText('electric energy use does not reduce mass')
    await expect(preview.getByTestId('decision-block-runway').getByRole('row').filter({ hasText: 'Landing roll (LR)' })).toContainText('530 m')
    const path = info.outputPath(`electric-landing-briefing-${width}.png`)
    await page.screenshot({ path, animations: 'disabled' })
    await info.attach(`electric-landing-briefing-${width}`, { path, contentType: 'image/png' })
    await page.keyboard.press('Escape')
  }
  await payload.fill('150'); await payload.blur()
  await expect(landing.locator('dd')).toHaveText(['420.0 m', '520.0 m'])
  await payload.fill('5000'); await payload.blur()
  await expect(landing.locator('dd')).toHaveCount(0)
  await expect(landing).toContainText('valid takeoff mass')
})
