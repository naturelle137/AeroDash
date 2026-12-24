import { answerValue, briefingText } from '../../fixtures/answers'
import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { testPohAircraft } from '../../fixtures/poh-aircraft'

const { Given, When, Then } = createBdd()

const fuel = (page: Page) => page.getByRole('region', { name: 'Fuel & Endurance', exact: true })
const UNIT_VALUES: Readonly<Record<string, string>> = { L: 'L', 'US gal': 'USG' }

// Per scenario: the first entry's results, kept to compare against the second.
const firstResults = new WeakMap<Page, string[]>()

/** Fuel on board, trip + reserve and margin from the answer, and the fuel left at arrival. */
const readFuel = async (page: Page) => [
  ...await page.getByTestId('answer-row-fuel-fuel').locator('.decision-row__value, .decision-row__limit, .decision-row__difference').allInnerTexts(),
  (await fuel(page).getByTestId('arrival-fuel').locator(':scope > span:first-child > strong').innerText()).replace(/\s*\(.*?\)\s*/, '').trim(),
]

When('the pilot plans {int} minutes with {int} minutes reserve and a consumption of {string} per hour', async ({ page }, trip: number, reserve: number, entry: string) => {
  const [value, unit] = [entry.split(' ')[0]!, entry.split(' ').slice(1).join(' ')]
  await fuel(page).getByLabel('Planning method').selectOption('duration')
  await fuel(page).getByLabel('Planned average consumption unit').selectOption(UNIT_VALUES[unit]!)
  await fuel(page).getByLabel(`Planned average consumption (${UNIT_VALUES[unit] === 'USG' ? 'US gal' : unit}/h)`, { exact: true }).fill(value)
  await fuel(page).getByLabel('Planned flight duration (min)', { exact: true }).fill(String(trip))
  await fuel(page).getByLabel('Reserve duration (min)', { exact: true }).fill(String(reserve))
})

Then('the fuel plan shows the fuel mass and endurance', async ({ page }) => {
  await expect(page.getByTestId('answer-row-fuel-fuel')).toHaveAttribute('data-state', 'ok')
  const answer = await readFuel(page)
  expect(answer.every(Boolean)).toBe(true)
  const endurance = /Endurance ([\d.]+ min)/.exec(await briefingText(page))?.[1]
  expect(endurance).toBeDefined()
  firstResults.set(page, [...answer, endurance!])
})

Then('the fuel plan shows the same fuel mass and endurance', async ({ page }) => {
  await expect(page.getByTestId('answer-row-fuel-fuel')).toHaveAttribute('data-state', 'ok')
  expect([...await readFuel(page), /Endurance ([\d.]+ min)/.exec(await briefingText(page))?.[1]]).toEqual(firstResults.get(page))
})

Then('fuel unit evidence is captured at {int} pixels', async ({ page, $testInfo }, width: number) => {
  await $testInfo.attach(`fuel-units-${width}`, { body: await fuel(page).screenshot(), contentType: 'image/png' })
})

async function prepareTankAircraft(page: Page, width: number, unit: string, permissibleFuelTypes: string[], identity: { id?: string; registration?: string } = {}) {
  await page.setViewportSize({ width, height: 900 })
  const profile = { ...testPohAircraft(), ...identity }
  profile.weighingReports[0]!.bem = 750
  profile.loadPoints = [
    { name: 'Synthetic payload', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 1000, defaultQuantity: 100, unit: 'kg', allowableCategories: null, fuelTank: null },
    { name: 'Synthetic tank', kind: 'fuel', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 50, unit, allowableCategories: null, fuelTank: { unusableFuel: 0, permissibleFuelTypes, burnSequences: [] } },
  ]
  await page.goto('/fleet')
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
  await page.getByRole('button', { name: `Verify ${profile.registration}`, exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill('TS')
  await dialog.getByLabel('POH revision').fill('Synthetic wiring only')
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()
  await page.goto('/mass-balance')
  const picker = page.getByLabel('Select aircraft', { exact: true })
  await picker.selectOption((await picker.locator('option').filter({ hasText: profile.registration }).first().getAttribute('value'))!)
}

Given('a synthetic aircraft with a tank permitting fuels of different density is prepared at {int} pixels wide', async ({ page }, width: number) => {
  await prepareTankAircraft(page, width, 'L', ['AvGas 100LL', 'Jet A-1'])
})

Given('a synthetic aircraft with a single-fuel tank measured in {string} is prepared at {int} pixels wide', async ({ page }, unit: string, width: number) => {
  await prepareTankAircraft(page, width, unit, ['AvGas 100LL'])
})

async function loadPayloadAndTank(page: Page, quantity: number) {
  for (const [name, text] of [['Synthetic payload', '100'], ['Synthetic tank', String(quantity)]]) {
    const input = page.getByRole('textbox', { name, exact: true })
    await input.fill(text!)
    await input.blur()
  }
}

When('the pilot loads a tank quantity of {float} and plans a consumption of {int} kg\\/h', async ({ page }, quantity: number, rate: number) => {
  await loadPayloadAndTank(page, quantity)
  await fuel(page).getByLabel('Planning method').selectOption('duration')
  await fuel(page).getByLabel('Planned average consumption (kg/h)', { exact: true }).fill(String(rate))
  await fuel(page).getByLabel('Planned flight duration (min)', { exact: true }).fill('30')
  await fuel(page).getByLabel('Reserve duration (min)', { exact: true }).fill('0')
})

const DIESEL = { id: '00000000-0000-4000-a000-000000001461', registration: 'D-TDSL' }

Given('a synthetic gasoline aircraft permitting MoGas and AvGas is prepared at {int} pixels wide', async ({ page }, width: number) => {
  await prepareTankAircraft(page, width, 'L', ['MoGas', 'AvGas 100LL'])
})

When('the pilot switches to a synthetic diesel aircraft permitting Jet A-1 and Diesel', async ({ page }) => {
  await prepareTankAircraft(page, page.viewportSize()!.width, 'L', ['Jet A-1', 'Diesel'], DIESEL)
})

Then('{float} litres give {float} kg of fuel at {float} kg\\/L for {string}', async ({ page }, litres: number, mass: number, density: number, fuelType: string) => {
  await expect(page.getByRole('textbox', { name: 'Synthetic tank', exact: true })).toHaveValue(String(litres))
  await fuel(page).getByLabel('Planning method').selectOption('duration')
  await fuel(page).getByLabel('Planned average consumption unit').selectOption('L')
  await fuel(page).getByLabel('Planned average consumption (L/h)', { exact: true }).fill('10')
  await fuel(page).getByLabel('Planned flight duration (min)', { exact: true }).fill('30')
  await fuel(page).getByLabel('Reserve duration (min)', { exact: true }).fill('0')
  const text = await briefingText(page)
  expect(text).toContain(`density ${density} kg/L (${fuelType})`)
  // The appendix words fuel in the entered unit; the mass follows from the stated density.
  expect(text).toContain(`Usable on board ${litres.toFixed(1)} L`)
  expect(Number((litres * density).toFixed(1))).toBe(mass)
})

Then('the envelope chart shows a takeoff mass of {float} kg', async ({ page, $testInfo }, mass: number) => {
  const chart = page.getByRole('img', { name: `TOM ${mass.toFixed(1)} kg` })
  await expect(chart).toBeVisible()
  const width = page.viewportSize()!.width
  const takeoffMass = answerValue(page, 'load', 'tom')
  await expect(takeoffMass).toContainText(mass.toFixed(1))
  for (const [name, target] of [['fuel', fuel(page)], ['mass', takeoffMass]] as const) {
    await target.evaluate(element => element.scrollIntoView({ block: 'center' }))
    const path = $testInfo.outputPath(`fuel-density-${name}-${mass}-${width}.png`)
    await page.screenshot({ path, animations: 'disabled' })
    await $testInfo.attach(`fuel-density-${name}-${mass}-${width}`, { path, contentType: 'image/png' })
  }
})

When('the pilot loads {int} L in the tank', async ({ page }, quantity: number) => {
  await loadPayloadAndTank(page, quantity)
})

Then('volume conversion is unavailable for the tank with the Fleet editor reason', async ({ page }) => {
  await expect(fuel(page).getByRole('status').filter({ hasText: 'Synthetic tank: permissible fuel types differ in density, so a volume quantity cannot be converted to mass. Set a single fuel type or a mass unit (kg/lb) for this tank in the Fleet editor.' })).toHaveCount(1)
  await expect(page.getByTestId('trip-path')).toHaveCount(0)
})

Then('mixed density evidence is captured at {int} pixels', async ({ page, $testInfo }, width: number) => {
  await $testInfo.attach(`mixed-density-${width}`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' })
})
