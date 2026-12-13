import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { readStoredProfile } from '../fixtures/fleet-seed'

const { When, Then } = createBdd()
const id = '00000000-0000-4000-a000-000000000232'

type CostProfile = { costPerHour?: number; fuelCostIncluded?: boolean }

async function openCost(page: import('@playwright/test').Page, width: number): Promise<void> {
  await page.setViewportSize({ width, height: 900 })
  await page.goto(`/fleet/${id}/edit`)
  await page.getByRole('button', { name: 'Operating Cost' }).click()
}

When(
  'the pilot enters an operating cost of {string} with fuel included at width {int}',
  async ({ page }, amount: string, width: number) => {
    await openCost(page, width)
    const field = page.getByLabel('Operating cost per flight hour', { exact: true })
    await field.fill('-5')
    await expect(page.getByRole('alert').filter({ hasText: 'cannot be negative' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save Draft' })).toBeDisabled()
    await field.fill(amount)
    await page.getByLabel('Fuel included', { exact: true }).check()
    await page.screenshot({ path: `${process.env.TMPDIR}/operating-cost-${width}.png`, fullPage: true })
    await page.getByRole('button', { name: 'Save Draft' }).click()
    await expect(page).toHaveURL(/\/fleet$/)
  },
)

Then(
  'the operating cost {string} with fuel included survives reload',
  async ({ page }, amount: string) => {
    await page.reload()
    const stored = (await readStoredProfile(page, 'D-EBPN')) as CostProfile
    expect(stored.costPerHour).toBe(Number(amount))
    expect(stored.fuelCostIncluded).toBe(true)
    await page.goto(`/fleet/${id}/edit`)
    await page.getByRole('button', { name: 'Operating Cost' }).click()
    await expect(page.getByLabel('Operating cost per flight hour', { exact: true })).toHaveValue(amount)
    await expect(page.getByLabel('Fuel included', { exact: true })).toBeChecked()
  },
)

When('the pilot clears the operating cost at width {int}', async ({ page }, width: number) => {
  await openCost(page, width)
  await page.getByLabel('Operating cost per flight hour', { exact: true }).fill('')
  await page.getByRole('button', { name: 'Save Draft' }).click()
  await expect(page).toHaveURL(/\/fleet$/)
})

Then('no operating cost is stored', async ({ page }) => {
  await page.reload()
  const stored = (await readStoredProfile(page, 'D-EBPN')) as CostProfile
  expect(stored.costPerHour).toBeUndefined()
  expect(stored.fuelCostIncluded).toBeUndefined()
})

When('the pilot enters an ambiguous operating cost at width {int}', async ({ page }, width: number) => {
  await openCost(page, width)
  await page.getByLabel('Operating cost per flight hour', { exact: true }).fill('1,200')
  await expect(page.getByRole('alert')).toContainText('could mean 1.200 or 1200')
  await expect(page.getByRole('button', { name: 'Save Draft' })).toBeDisabled()
  await page.screenshot({ path: `${process.env.TMPDIR}/operating-cost-ambiguous-${width}.png`, fullPage: true })
  // The unsaved entry triggers the browser's own leave prompt on a full load.
  page.once('dialog', (dialog) => void dialog.accept())
  await page.goto('/fleet')
})
