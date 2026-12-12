import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { When, Then } = createBdd()

const fuel = (page: Page) => page.getByRole('region', { name: 'Fuel & Endurance', exact: true })
const helper = (page: Page) => fuel(page).getByRole('group', { name: 'Trip time from distance and ground speed' })

When('the pilot enters a trip of {int} nm at {int} kt for duration-based fuel planning', async ({ page }, distance: number, speed: number) => {
  await fuel(page).getByLabel('Planning method').selectOption('duration')
  await expect(helper(page)).toBeHidden()
  await fuel(page).getByText('Trip time from distance (optional)').click()
  await helper(page).getByLabel('Trip distance (nm)', { exact: true }).fill(String(distance))
  await helper(page).getByLabel('Planned ground speed (kt)', { exact: true }).fill(String(speed))
})

Then('the trip time of {int} minutes is offered and the flight duration is still empty', async ({ page }, minutes: number) => {
  await expect(helper(page).getByRole('status')).toContainText(`Trip time: ${minutes} min`)
  await expect(fuel(page).getByLabel('Planned flight duration (min)', { exact: true })).toHaveValue('')
})

When('the pilot applies the trip time', async ({ page }) => {
  await helper(page).getByRole('button', { name: /^Apply trip time to/ }).click()
})

Then('the flight duration is {int} minutes', async ({ page }, minutes: number) => {
  await expect(fuel(page).getByLabel('Planned flight duration (min)', { exact: true })).toHaveValue(String(minutes))
})

When('the pilot edits the flight duration to {int} minutes', async ({ page }, minutes: number) => {
  await fuel(page).getByLabel('Planned flight duration (min)', { exact: true }).fill(String(minutes))
})

Then('the distance and ground speed entries are unchanged', async ({ page }) => {
  await expect(helper(page).getByLabel('Trip distance (nm)', { exact: true })).toHaveValue('101')
  await expect(helper(page).getByLabel('Planned ground speed (kt)', { exact: true })).toHaveValue('120')
})

Then('the trip time helper is still open with the entered distance after a reload', async ({ page }) => {
  await page.reload()
  await expect(helper(page).getByLabel('Trip distance (nm)', { exact: true })).toBeVisible()
  await expect(helper(page).getByLabel('Trip distance (nm)', { exact: true })).toHaveValue('101')
})

Then('trip time evidence is captured at {int} pixels', async ({ page, $testInfo }, width: number) => {
  await $testInfo.attach(`trip-time-${width}`, { body: await fuel(page).screenshot(), contentType: 'image/png' })
})
