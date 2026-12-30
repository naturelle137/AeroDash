import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { When, Then } = createBdd()

const fuel = (page: Page) => page.getByRole('region', { name: 'Fuel & Endurance', exact: true })
const fuelRow = (page: Page) => page.getByTestId('decision-view').getByTestId('decision-row-fuel-fuel')
const reserve = (page: Page) => fuel(page).locator('#fe-reserve')

async function reserveAs(page: Page, kind: 'fuel' | 'time', value: string): Promise<void> {
  await fuel(page).locator('#fe-reserve-kind').selectOption(kind)
  if (kind === 'fuel') await fuel(page).getByLabel('Reserve fuel unit').selectOption('kg')
  await reserve(page).fill(value)
}

When('the pilot enters a direct trip fuel of {string} kg', async ({ page }, kg: string) => {
  await fuel(page).getByLabel('Planning method').selectOption('direct')
  await fuel(page).getByLabel('Trip Fuel unit').selectOption('kg')
  await fuel(page).getByLabel('Trip Fuel (kg)', { exact: true }).fill(kg)
})

When('the pilot enters a reserve of {string} kg', async ({ page }, kg: string) => reserveAs(page, 'fuel', kg))

When('the pilot enters a reserve time of {string} minutes', async ({ page }, minutes: string) => reserveAs(page, 'time', minutes))

When('the pilot enters a consumption of {string} kg per hour', async ({ page }, rate: string) => {
  await fuel(page).getByLabel('Planned average consumption unit').selectOption('kg')
  await fuel(page).getByLabel('Planned average consumption (kg/h)', { exact: true }).fill(rate)
})

When('the pilot adds {string} kg extra fuel', async ({ page }, kg: string) => {
  const input = fuel(page).locator('#fe-extra')
  // The entry is folded until it holds a value.
  if (!(await input.isVisible())) await fuel(page).getByText('Taxi, extra, usual values (optional)').click()
  await fuel(page).getByLabel('Extra fuel unit').selectOption('kg')
  await input.fill(kg)
})

Then('the fuel answer names no surplus', async ({ page }) => {
  await expect(fuelRow(page)).toHaveAttribute('data-state', 'missing')
  await expect(page.getByTestId('decision-view').getByTestId('decision-block-fuel')).not.toContainText('spare')
})

Then('the missing reserve links to its input', async ({ page }) => {
  const link = fuelRow(page).getByRole('link', { name: 'missing: reserve' })
  await expect(link).toHaveAttribute('href', '#fe-reserve')
  await link.click()
  await expect(reserve(page)).toBeFocused()
})

Then('the Fuel step answers {string}', async ({ page }, text: string) => {
  await expect(page.getByTestId('answer-row-fuel-fuel')).toContainText(text)
})

Then('the briefing pack reads the fuel as {string}', async ({ page }, text: string) => {
  await page.getByRole('button', { name: 'Briefing Pack', exact: true }).click()
  await expect(page.getByTestId('decision-view-print').getByTestId('decision-block-fuel')).toContainText(text)
})

When('More tools is open', async ({ page }) => {
  await page.getByTestId('more-tools').evaluate((fold: HTMLDetailsElement) => { fold.open = true })
})
