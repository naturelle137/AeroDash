import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { When, Then } = createBdd()

When('the instructor starts a demo', async ({ page }) => {
  await page.getByTestId('demo-start').click()
  await expect(page.getByTestId('demo-banner')).toBeVisible()
})

When('the instructor discards the demo', async ({ page }) => {
  await page.getByTestId('demo-discard').click()
})

Then('the demo banner is not displayed', async ({ page }) => {
  await expect(page.getByTestId('demo-banner')).toHaveCount(0)
})

let recordedPlan: string | null = null
const readPlan = (page: import('@playwright/test').Page) =>
  page.evaluate(() => localStorage.getItem('aerodash:session:payload'))

When('the saved plan is recorded', async ({ page }) => {
  // Wait past the debounced autosave so the pre-demo edits are stored.
  await page.waitForTimeout(1000)
  recordedPlan = await readPlan(page)
  expect(recordedPlan).not.toBeNull()
})

Then('the saved plan is byte-for-byte unchanged', async ({ page }) => {
  await page.waitForTimeout(1000)
  expect(await readPlan(page)).toBe(recordedPlan)
})

Then('the saved plan still holds the reduced baggage', async ({ page }) => {
  // Autosave is debounced; wait past it so a leaked demo write would be stored.
  await page.waitForTimeout(1000)
  const stored = await page.evaluate(() => localStorage.getItem('aerodash:session:payload'))
  expect(stored).not.toBeNull()
  const weights = (JSON.parse(stored!) as { stations: { weight: number }[] }).stations.map(
    (s) => s.weight,
  )
  // Demo set 23 kg in the second baggage area; the saved plan holds 0.
  expect(weights).not.toContain(23)
})

Then('the Flight Prep temperature is {string} °C', async ({ page }, temperature: string) => {
  await expect(page.locator('#performance-temperature')).toHaveValue(temperature)
})

When('the instructor changes demo unit preferences', async ({ page }) => {
  const units = page.getByRole('group', { name: 'Unit preferences' })
  await units.getByLabel('Field elevation').selectOption('m')
  await units.getByLabel('Declared runway distances').selectOption('ft')
  await expect(units).toContainText('Demo unit choices are temporary')
})

Then('the saved unit preferences are unchanged', async ({ page }) => {
  expect(await page.evaluate(() => localStorage.getItem('aerodash.preferences.units.v1'))).toBeNull()
})

Then('the original unit preferences are restored', async ({ page }) => {
  const units = page.getByRole('group', { name: 'Unit preferences' })
  await expect(units.getByLabel('Field elevation')).toHaveValue('ft')
  await expect(units.getByLabel('Declared runway distances')).toHaveValue('m')
})

const outputControls = (page: import('@playwright/test').Page) => [
  page.getByRole('button', { name: 'Briefing Pack', exact: true }),
  page.getByText('Export and hand over', { exact: true }),
  page.getByRole('button', { name: 'Export preparation as JSON', exact: true }),
]

Then('the Briefing Pack and export are not offered', async ({ page }) => {
  for (const control of outputControls(page)) await expect(control).toHaveCount(0)
  await expect(page.getByRole('dialog', { name: 'Briefing Pack preview' })).toHaveCount(0)
})

Then('the Briefing Pack and export are offered', async ({ page }) => {
  for (const control of outputControls(page)) await expect(control).toBeVisible()
})
