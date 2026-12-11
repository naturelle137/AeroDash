import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { When, Then } = createBdd()

const station = (page: Page, label: string) => page.locator('.mass-station-input').getByLabel(label, { exact: true })

When('the pilot starts a new preparation', async ({ page }) => {
  await page.getByRole('button', { name: 'New preparation', exact: true }).click()
  await page.getByRole('button', { name: 'Clear and start new', exact: true }).click()
})

When('the pilot undoes the new preparation', async ({ page }) => {
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
})

Then('no payload is entered', async ({ page }) => {
  await expect(station(page, 'Front Seats')).toHaveValue('0')
  await expect(station(page, 'Baggage Area 1')).toHaveValue('0')
})

Then('the entered payload is back', async ({ page }) => {
  await expect(station(page, 'Front Seats')).toHaveValue('180')
  await expect(station(page, 'Baggage Area 1')).toHaveValue('54')
})
