import { expect, test } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'

test('Flight Prep folds ranges until an extrapolation or blocked lookup needs them', async ({ page }, info) => {
  const profile = testPohAircraft()
  profile.weighingReports[0]!.bem = 750
  profile.loadPoints = [
    { name: 'Synthetic payload', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 1000, defaultQuantity: 100, unit: 'kg', allowableCategories: null, fuelTank: null },
    { name: 'Synthetic tank', kind: 'fuel', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 50, unit: 'kg', allowableCategories: null, fuelTank: { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } },
  ]
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  const importProfile = async (value: typeof profile) => page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile: value })) })
  await importProfile(profile)
  await page.getByRole('button', { name: 'Verify D-TEST', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill('TS')
  await dialog.getByLabel('POH revision').fill('Synthetic wiring only')
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()
  const missing = { ...profile, id: '00000000-0000-4000-a000-000000000429', registration: 'D-NEXT', performanceProfiles: [] }
  await importProfile(missing)
  await page.goto('/mass-balance')
  const picker = page.getByLabel('Select aircraft', { exact: true })
  await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-TEST' }).first().getAttribute('value'))!)
  const performance = page.locator('#prep-card-performance')
  const fold = performance.locator('details').filter({ has: page.getByText('Supported table ranges', { exact: true }) }).first()
  await expect(fold.locator('summary')).toBeVisible()
  await expect(fold).not.toHaveAttribute('open')
  await expect(fold.locator('.bounds')).toBeHidden()
  await performance.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `../docs/pr-artifacts/agent-8133/performance-${info.project.name}.png`, animations: 'disabled' })
  await performance.getByRole('radio', { name: 'Enter pressure altitude directly', exact: true }).check()
  await performance.getByLabel('Pressure altitude', { exact: true }).fill('2100')
  await performance.getByText('Temperature override (optional)', { exact: true }).click()
  await performance.getByLabel('Temperature (°C)', { exact: true }).fill('10')
  await expect(performance.locator('[data-extrapolation]')).toContainText('EXTRAPOLATED DATA')
  await expect(fold).toHaveAttribute('open')
  await expect(fold.locator('.bounds')).toBeVisible()
  await fold.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `../docs/pr-artifacts/agent-8133/performance-open-${info.project.name}.png`, animations: 'disabled' })
  await performance.getByLabel('Pressure altitude', { exact: true }).fill('2300')
  await expect(fold).toHaveAttribute('open')
  // Without any distance the fold starts closed; the refusal reason is inside, the pointer to it outside.
  await expect(performance.getByText('No takeoff or landing distance is available; see each reason.')).toBeVisible()
  await performance.getByText('Uncorrected table distances', { exact: true }).click()
  await expect(performance.getByText('10 % extrapolation limit').first()).toBeVisible()
  await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-NEXT' }).first().getAttribute('value'))!)
  await page.getByRole('button', { name: 'Continue anyway', exact: true }).click()
  await expect(performance.getByRole('alert').filter({ hasText: 'require exactly one table' })).toBeVisible()
  await expect(fold).toHaveAttribute('open')
  await expect(fold.getByRole('link', { name: 'Open Fleet', exact: true })).toBeVisible()
})
