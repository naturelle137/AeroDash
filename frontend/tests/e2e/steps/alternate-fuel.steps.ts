import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { When, Then } = createBdd()

const fuel = (page: Page) => page.getByRole('region', { name: 'Fuel & Endurance', exact: true })
const fuelRow = (page: Page) => page.getByTestId('decision-view').getByTestId('decision-row-fuel-fuel')

When('the pilot selects the saved runway {string} {string} as alternate', async ({ page }, aerodrome: string, designator: string) => {
  const select = page.locator('#flight-alternate')
  const value = await select.locator('option').evaluateAll(
    (options, wanted) => (options as HTMLOptionElement[]).find(o => o.textContent?.includes(wanted))?.value ?? '', `${aerodrome} runway ${designator}`)
  expect(value).not.toBe('')
  await select.selectOption(value)
})

When('the pilot loads {string} kg payload and {string} kg fuel', async ({ page }, payload: string, fuelKg: string) => {
  for (const [name, value] of [['Synthetic payload', payload], ['Synthetic tank', fuelKg]]) {
    const input = page.getByRole('textbox', { name, exact: true })
    await input.fill(value!)
    await input.blur()
  }
})

When('the pilot plans a duration fuel plan of {int} minutes trip and {int} minutes reserve at {int} kg\\/h', async ({ page }, trip: number, reserve: number, rate: number) => {
  await fuel(page).getByLabel('Planning method').selectOption('duration')
  await fuel(page).getByLabel('Planned average consumption unit').selectOption('kg')
  await fuel(page).getByLabel('Planned average consumption (kg/h)', { exact: true }).fill(String(rate))
  await fuel(page).getByLabel('Planned flight duration (min)', { exact: true }).fill(String(trip))
  await fuel(page).getByLabel('Reserve duration (min)', { exact: true }).fill(String(reserve))
})

When('the pilot plans a duration fuel plan of {int} minutes trip and {int} minutes reserve at {int} kg\\/h and {int} minutes to the alternate',
  async ({ page }, trip: number, reserve: number, rate: number, alternate: number) => {
    await fuel(page).getByLabel('Planning method').selectOption('duration')
    await fuel(page).getByLabel('Planned average consumption unit').selectOption('kg')
    await fuel(page).getByLabel('Planned average consumption (kg/h)', { exact: true }).fill(String(rate))
    await fuel(page).getByLabel('Planned flight duration (min)', { exact: true }).fill(String(trip))
    await fuel(page).getByLabel('Reserve duration (min)', { exact: true }).fill(String(reserve))
    await fuel(page).getByLabel('Time to alternate (min)', { exact: true }).fill(String(alternate))
  })

When('the pilot plans a duration fuel plan of {int} minutes trip and {int} minutes reserve at {int} kg\\/h and no time to the alternate',
  async ({ page }, trip: number, reserve: number, rate: number) => {
    await fuel(page).getByLabel('Planning method').selectOption('duration')
    await fuel(page).getByLabel('Planned average consumption unit').selectOption('kg')
    await fuel(page).getByLabel('Planned average consumption (kg/h)', { exact: true }).fill(String(rate))
    await fuel(page).getByLabel('Planned flight duration (min)', { exact: true }).fill(String(trip))
    await fuel(page).getByLabel('Reserve duration (min)', { exact: true }).fill(String(reserve))
    await expect(fuel(page).getByLabel('Time to alternate (min)', { exact: true })).toHaveValue('')
  })

Then('the decision view reads the fuel as {string}', async ({ page }, text: string) => {
  await expect(fuelRow(page)).toContainText(text)
})

Then('the fuel row is {string}', async ({ page }, state: string) => {
  await expect(fuelRow(page)).toHaveAttribute('data-state', state)
})

Then('the missing time to alternate links to its input', async ({ page }) => {
  await expect(fuelRow(page)).toHaveAttribute('data-state', 'missing')
  const link = fuelRow(page).getByRole('link', { name: 'missing: time to alternate' })
  await expect(link).toHaveAttribute('href', '#fe-alternate-time')
  await link.click()
  await expect(fuel(page).getByLabel('Time to alternate (min)', { exact: true })).toBeFocused()
})

Then('the fuel plan has no alternate input', async ({ page }) => {
  await expect(fuel(page).getByLabel(/alternate/i)).toHaveCount(0)
  await expect(page.getByTestId('conditions-alternate')).toHaveCount(0)
})

Then('the briefing pack shows the same alternate fuel answer', async ({ page }) => {
  await page.getByRole('button', { name: 'Briefing Pack', exact: true }).click()
  const fuel = page.getByTestId('decision-view-print').getByTestId('decision-block-fuel')
  await expect(fuel).toContainText('trip 20.0 kg + alternate 10.0 kg + reserve 10.0 kg = 40.0 kg')
  await expect(fuel).toContainText('20.0 kg to spare')
})

When('the pilot enters direct trip fuel {string} and alternate fuel {string}', async ({ page }, trip: string, alternate: string) => {
  await fuel(page).getByLabel('Planning method').selectOption('direct')
  await fuel(page).getByLabel('Trip Fuel unit').selectOption('kg')
  await fuel(page).getByLabel('Trip Fuel (kg)', { exact: true }).fill(trip)
  await fuel(page).getByLabel('Alternate fuel (kg)', { exact: true }).fill(alternate)
})

Then('changing the direct fuel unit requires the alternate fuel to be entered again', async ({ page }) => {
  await fuel(page).getByLabel('Trip Fuel unit').selectOption('lb')
  await expect(fuel(page).getByLabel('Alternate fuel (lb)', { exact: true })).toHaveValue('')
  await expect(fuelRow(page)).toContainText('missing: alternate fuel')
})
