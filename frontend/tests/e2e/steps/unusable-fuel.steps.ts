import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { testPohAircraft } from '../../fixtures/poh-aircraft'

const { Given, When, Then } = createBdd()
const fuel = (page: Page) => page.getByRole('region', { name: 'Fuel & Endurance', exact: true })
const value = (scope: ReturnType<Page['locator']>, label: string) =>
  scope.locator('dt', { hasText: label }).locator('xpath=following-sibling::dd[1]')

Given('a synthetic aircraft with a tank holding {int} kg unusable fuel is prepared at {int} pixels wide', async ({ page }, unusable: number, width: number) => {
  await page.setViewportSize({ width, height: 900 })
  const profile = testPohAircraft()
  profile.weighingReports[0]!.bem = 750
  profile.loadPoints = [
    { name: 'Synthetic payload', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 1000, defaultQuantity: 100, unit: 'kg', allowableCategories: null, fuelTank: null },
    { name: 'Synthetic tank', kind: 'fuel', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 50, unit: 'kg', allowableCategories: null, fuelTank: { unusableFuel: unusable, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } },
  ]
  await page.goto('/fleet')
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
})

When('the pilot loads {int} kg in the tank and plans a consumption of {int} kg\\/h', async ({ page }, quantity: number, rate: number) => {
  for (const [name, text] of [['Synthetic payload', '100'], ['Synthetic tank', String(quantity)]]) {
    const input = page.getByRole('textbox', { name, exact: true })
    await input.fill(text!)
    await input.blur()
  }
  await fuel(page).getByLabel('Planning method').selectOption('duration')
  await fuel(page).getByLabel('Planned average consumption (kg/h)').fill(String(rate))
  await fuel(page).getByLabel('Planned flight duration (min)').fill('30')
  await fuel(page).getByLabel('Reserve duration (min)').fill('0')
})

Then('the usable fuel is {float} kg and the excluded unusable fuel is {float} kg', async ({ page }, usable: number, excluded: number) => {
  await expect(fuel(page).getByTestId('usable-fuel')).toContainText(`${usable.toFixed(1)} kg`)
  await expect(fuel(page).getByTestId('usable-fuel')).toContainText(`Excluded unusable fuel: ${excluded.toFixed(1)} kg`)
})

Then('the total endurance is {float} min', async ({ page }, minutes: number) => {
  await expect(value(fuel(page), 'Total endurance')).toHaveText(`${minutes.toFixed(1)} min`)
})

Then('the takeoff mass is {float} kg', async ({ page, $testInfo }, mass: number) => {
  const results = page.getByRole('region', { name: 'Calculation results' })
  await expect(value(results, 'Takeoff Mass')).toContainText(mass.toFixed(1))
  const path = $testInfo.outputPath(`unusable-fuel-${page.viewportSize()!.width}.png`)
  await fuel(page).scrollIntoViewIfNeeded()
  await page.screenshot({ path, animations: 'disabled' })
  await $testInfo.attach('unusable fuel', { path, contentType: 'image/png' })
})

When('the pilot plans {int} minutes with {int} minutes reserve at {int} kg\\/h', async ({ page }, trip: number, reserve: number, rate: number) => {
  await fuel(page).getByLabel('Planned average consumption (kg/h)', { exact: true }).fill(String(rate))
  await fuel(page).getByLabel('Planned flight duration (min)', { exact: true }).fill(String(trip))
  await fuel(page).getByLabel('Reserve duration (min)', { exact: true }).fill(String(reserve))
})

Then('the fuel shortfall warning is displayed', async ({ page, $testInfo }) => {
  await expect(fuel(page).getByText('WARN-FE-001 — Insufficient fuel for the entered trip plus reserve.').first()).toBeVisible()
  await fuel(page).getByText('WARN-FE-001 — Insufficient fuel for the entered trip plus reserve.').first().scrollIntoViewIfNeeded()
  await page.screenshot({ path: $testInfo.outputPath(`fuel-shortfall-${page.viewportSize()!.width}.png`), animations: 'disabled' })
})

Then('the fuel shortfall warning is cleared', async ({ page }) => {
  await expect(fuel(page).getByText('WARN-FE-001 — Insufficient fuel for the entered trip plus reserve.')).toHaveCount(0)
})
