import { execFileSync } from 'node:child_process'
import { expect, test } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'
import { openAdvancedSections } from '../fixtures/advanced-open'

test.beforeEach(({ page }) => openAdvancedSections(page))

// Synthetic 750 kg BEM + 100 kg payload + 50 kg fuel, 20 kg trip fuel. PA 1000 ft and 10 °C give 641.2 ft (195.4 m) density altitude.
test('selected temperature, altitude and mass units reach Performance and the Briefing Pack', async ({ page }, info) => {
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  const profile = testPohAircraft()
  profile.weighingReports[0]!.bem = 750
  profile.loadPoints = [
    { name: 'Synthetic payload', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 1000, defaultQuantity: 100, unit: 'kg', allowableCategories: null, fuelTank: null },
    { name: 'Synthetic tank', kind: 'fuel', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 50, unit: 'kg', allowableCategories: null, fuelTank: { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } },
  ]
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
  await page.getByRole('button', { name: 'Verify D-TEST', exact: true }).click()
  const verify = page.getByRole('dialog')
  await verify.getByLabel('Verifier initials').fill('QA')
  await verify.getByLabel('POH revision').fill('Synthetic wiring only')
  await verify.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(verify).toBeHidden()
  await page.goto('/mass-balance')
  const picker = page.getByLabel('Select aircraft', { exact: true })
  await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-TEST' }).first().getAttribute('value'))!)
  const payload = page.getByRole('textbox', { name: 'Synthetic payload', exact: true })
  const tank = page.getByRole('textbox', { name: 'Synthetic tank', exact: true })
  await payload.fill('100'); await payload.blur()
  await tank.fill('50'); await tank.blur()
  const fuel = page.getByRole('region', { name: 'Fuel & Endurance', exact: true })
  await fuel.getByLabel('Planning method').selectOption('direct')
  await fuel.getByLabel('Trip Fuel (kg)').fill('20')
  const performance = page.getByRole('region', { name: 'Performance', exact: true })
  await performance.getByRole('radio', { name: 'Enter pressure altitude directly', exact: true }).check()
  await performance.getByLabel('Pressure altitude', { exact: true }).fill('1000')
  await performance.getByLabel('Temperature (°C)', { exact: true }).fill('10')
  const takeoff = performance.getByRole('group', { name: 'Takeoff raw distances' })
  await expect(takeoff.locator('dd')).toHaveText(['220.0 m', '320.0 m'])
  await expect(performance).toContainText('Density altitude: 642 ft')

  const preview = page.getByRole('dialog', { name: 'Briefing Pack preview' })
  const pack = page.getByRole('button', { name: 'Briefing Pack', exact: true })
  const preferences = performance.getByRole('group', { name: 'Unit preferences' })
  await preferences.getByLabel('Temperature unit', { exact: true }).selectOption('°F')
  await preferences.getByLabel('Pressure alt. unit', { exact: true }).selectOption('m')
  await page.getByLabel('Result mass unit', { exact: true }).selectOption('lb')

  // The entries keep their own units; only the calculation basis follows the preferences.
  await expect(takeoff.locator('dd')).toHaveText(['220.0 m', '320.0 m'])
  const basis = performance.getByText(/Temperature: 50\.0 °F/)
  await expect(basis).toBeVisible()
  await expect(performance.getByText('Density altitude: 196 m (approximation, not a POH value)', { exact: true })).toBeVisible()
  async function shot(name: string) {
    const path = info.outputPath(`${name}-${info.project.name}.png`)
    await page.screenshot({ path, animations: 'disabled' })
    await info.attach(name, { path, contentType: 'image/png' })
  }
  await basis.evaluate(node => node.scrollIntoView({ block: 'center' }))
  await shot('performance')

  await pack.click()
  const expected = ['50.0 °F [UNVERIFIED] · Density altitude 196 m (approximation, not a POH value)', '900.0 kg (1,984.2 lb) — ', '880.0 kg (1,940.1 lb) — ']
  for (const text of expected) await expect(preview).toContainText(text)
  await preview.getByText(/Calculation basis:/).evaluate(node => node.scrollIntoView({ block: 'start' }))
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  expect(await preview.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(0)
  await shot('briefing')

  const download = page.waitForEvent('download')
  await preview.getByRole('button', { name: 'Download PDF' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Acknowledge unverified data and download PDF' }).click()
  const file = info.outputPath('units.pdf')
  await (await download).saveAs(file)
  const pdf = execFileSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8' }).replace(/\s+/g, ' ')
  expect(pdf).toContain('50.0 °F')
  expect(pdf).toContain('196 m (approximation')
  expect(pdf).toContain('1,984.2 lb')
})
