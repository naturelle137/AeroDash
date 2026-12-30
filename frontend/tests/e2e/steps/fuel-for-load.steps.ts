import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { Then } = createBdd()

Then('the fuel for this load is needed {string} kg and possible up to {string} kg limited by {string}', async ({ page }, needed: string, max: string, limit: string) => {
  await expect(page.getByTestId('fuel-range')).toContainText(`Fuel for this load: needed ${needed} kg · possible up to ${max} kg (${limit})`)
})

Then('the fuel for this load is needed {string} kg and fits no amount because of {string}', async ({ page }, needed: string, limit: string) => {
  await expect(page.getByTestId('fuel-range')).toContainText(`Fuel for this load: needed ${needed} kg · no fuel amount fits (${limit})`)
})

Then('the load answer is within every limit', async ({ page }) => {
  const load = page.getByTestId('answer-load')
  await expect(load.getByTestId('answer-row-load-tom')).toContainText('at the limit')
  await expect(load).not.toContainText('exceeds')
})

Then('the load answer exceeds MTOM by {string} kg', async ({ page }, kg: string) => {
  await expect(page.getByTestId('answer-row-load-tom')).toContainText(new RegExp(`exceeds by ${kg}(\\.0)? kg`))
})

const RUNWAY_NOTE = 'Runway length is not part of the maximum.'

Then('the fuel for this load does not mention runways', async ({ page }) => {
  await expect(page.getByTestId('fuel-range')).toContainText('possible up to')
  await expect(page.getByTestId('fuel-range')).not.toContainText(RUNWAY_NOTE)
})

Then('the fuel for this load says that runway length is not part of the maximum', async ({ page }) => {
  await expect(page.getByTestId('fuel-range')).toContainText(RUNWAY_NOTE)
})
