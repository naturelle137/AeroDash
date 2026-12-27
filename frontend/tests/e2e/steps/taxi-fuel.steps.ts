import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { When, Then } = createBdd()

const value = (page: Page, row: 'tom' | 'landing-mass') => page.getByTestId('decision-view').getByTestId(`decision-row-load-${row}`)
const kilograms = async (page: Page, row: 'tom' | 'landing-mass') => Number(/(\d+(?:\.\d+)?) kg/.exec(await value(page, row).innerText())![1])
const noted = new WeakMap<Page, { tom: number; landing: number }>()

When('the pilot enters {string} kg of taxi fuel', async ({ page }, kg: string) => {
  const fuel = page.getByRole('region', { name: 'Fuel & Endurance', exact: true })
  // The entry is folded until it holds a value.
  if (!(await fuel.locator('#fe-taxi').isVisible())) await fuel.getByText('Taxi, extra, usual values (optional)').click()
  await fuel.getByLabel('Taxi fuel unit').selectOption('kg')
  await fuel.getByLabel('Taxi and run-up fuel (kg)', { exact: true }).fill(kg)
})

When('the pilot notes the takeoff and landing mass', async ({ page }) => {
  await expect(value(page, 'landing-mass')).toContainText('kg')
  noted.set(page, { tom: await kilograms(page, 'tom'), landing: await kilograms(page, 'landing-mass') })
})

Then('takeoff and landing mass are each {string} kg lower', async ({ page }, kg: string) => {
  const before = noted.get(page)!
  await expect.poll(() => kilograms(page, 'tom')).toBeCloseTo(before.tom - Number(kg), 5)
  await expect.poll(() => kilograms(page, 'landing-mass')).toBeCloseTo(before.landing - Number(kg), 5)
})

Then('the load answer compares the mass before taxi with MTOM', async ({ page }) => {
  const row = page.getByTestId('decision-view').getByTestId('decision-row-load-ramp-mass')
  await expect(row).toContainText('Mass before taxi')
  await expect(row).toContainText('MTOM')
})

Then('the load answer fails the mass before taxi against MTOM by {string} kg', async ({ page }, kg: string) => {
  const view = page.getByTestId('decision-view')
  const row = view.getByTestId('decision-row-load-ramp-mass')
  await expect(row).toContainText('MTOM')
  await expect(row).toContainText(new RegExp(`exceeds by ${kg}(\\.0)? kg`))
  await expect(view.getByTestId('decision-row-load-tom')).toContainText('taxi fuel')
  await expect(page.getByText('MTOM exceeded before taxi').first()).toBeVisible()
})
